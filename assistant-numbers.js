// Typed, rule-scoped numeric evidence. Does not edit narrative or business data.
import {quantityBase} from './logic.js';
const finite=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
export function numericFactsForRule(facts,code){
 const out=[],add=(role,value,unit,reference=null)=>{if(finite(value))out.push({role,value,unit,...(reference?{reference}:{})});};
 add('participants',facts.participantCount,'people');add('budget',facts.budget,'JPY');add('actual',facts.actualSpending,'JPY');add('remaining',facts.remainingForecast,'JPY');
 const rules=facts.rules.filter(r=>r.code===code),targets=new Set(rules.map(r=>r.targetAlias).filter(Boolean)),persons=new Set(rules.map(r=>r.personAlias).filter(Boolean));
 if(code==='unassigned')for(const p of [...facts.participants].sort((a,b)=>a.activeTasks-b.activeTasks||a.alias.localeCompare(b.alias)).slice(0,3))persons.add(p.alias);
 for(const d of facts.menu.filter(d=>targets.has(d.alias)))add('recipeServings',d.servings,'servings',d.alias);
 for(const p of facts.participants.filter(p=>persons.has(p.alias)))add('tasks',p.activeTasks,'tasks',p.alias);
 for(const m of facts.requirements.filter(m=>targets.has(m.dishAlias)))add('material',m.quantity,m.unit,m.alias);
 return out;
}
const digit='(?:[0-9]+(?:,[0-9]{3})*(?:\\.[0-9]+)?|[〇零一二三四五六七八九十百千万億]+)';
function numberValue(text){
 if(/^[0-9]/.test(text)){if(!/^(?:[0-9]+|[1-9][0-9]{0,2}(?:,[0-9]{3})+)(?:\.[0-9]+)?$/.test(text))return NaN;return Number(text.replaceAll(',',''));}
 const ones={〇:0,零:0,一:1,二:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9},small={十:10,百:100,千:1000},large={万:10000,億:100000000};let total=0,section=0,current=0,digits=0,lastSmall=10000,lastLarge=Infinity;
 for(const ch of text){if(Object.hasOwn(ones,ch)){current=current*10+ones[ch];digits++;}else if(small[ch]){if(small[ch]>=lastSmall||digits>1||(digits&&current===0))return NaN;lastSmall=small[ch];section+=(current||1)*small[ch];current=0;digits=0;}else if(large[ch]){if(large[ch]>=lastLarge)return NaN;lastLarge=large[ch];total+=(section+current||1)*large[ch];section=0;current=0;digits=0;lastSmall=10000;}else return NaN;}return total+section+current;
}
export function validateNarrativeNumbers(original,facts,{ruleCode}={}){
 const text=original.normalize('NFKC'),evidence=numericFactsForRule(facts,ruleCode),ranges=[];
 const cover=(start,end)=>ranges.push([start,end]);
 for(const m of text.matchAll(/\b[DPMS]\d+\b/g))cover(m.index,m.index+m[0].length);
 // Distributive idioms mean each item/person, not an asserted event total.
 for(const m of text.matchAll(/一人(?:ひとり|一人)|一(?:つ|品|件)ずつ/gu))cover(m.index,m.index+m[0].length);
 let previous=null;
 for(const m of text.matchAll(new RegExp('^[\\t ]*\\(?('+digit+')(?:\\)|[.、])(?=\\s*[\\p{L}])','gmu'))){
  const n=numberValue(m[1]);if(!Number.isInteger(n)||n<1||n>8||(previous!==null&&n!==previous+1))return {ok:false,reason:'invalid_step_index'};
  previous=n;cover(m.index,m.index+m[0].length);
 }
 let issue=null;
 function check(role,alias,value,unit,range){
  if(issue)return;
  let source=evidence.filter(f=>f.role===role&&(!alias||f.reference===alias));
  if(!source.length){issue={ok:false,reason:'unavailable_fact',role};return;}
  // An unqualified phrase must identify one unique fact value, not merely match
  // a number found somewhere in the event.
  if(new Set(source.map(f=>JSON.stringify([f.value,f.unit]))).size!==1){issue={ok:false,reason:'ambiguous_fact',role};return;}
  const fact=source[0];let equal=fact.value===value&&fact.unit===unit;
  if(role==='material'){const a=quantityBase(fact.unit),b=quantityBase(unit);const left=Math.round(fact.value*a.factor*1e6),right=Math.round(value*b.factor*1e6);equal=a.unit===b.unit&&Number.isSafeInteger(left)&&Number.isSafeInteger(right)&&left===right;}
  if(!equal){issue={ok:false,reason:'fact_mismatch',role};return;}cover(range[0],range[1]);
 }
 const connect='\\s*(?:は|が|を|为|是|:|：|=|is|are)?\\s*';
 const definitions=[
  ['participants','参加人数|参加者数|承認済み人数|参加者|人数|参与人数|参与者|participants?|attendees','人|名|people|persons?|participants?','people'],
  ['budget','活動全体の予算|活動予算|総予算|总预算|预算|予算|total budget|event budget|budget','円|JPY|yen|日元','JPY'],
  ['actual','実際の支出|実支出|実費|实际支出|已支出|actual spending|actual expenses','円|JPY|yen|日元','JPY'],
  ['remaining','待購入の見積もり|待購入見積もり|未購入見積もり|待采购估算|remaining forecast|remaining estimate','円|JPY|yen|日元','JPY']
 ];
 for(const [role,label,unit,canonical]of definitions){const re=new RegExp('(?:'+label+')'+connect+'('+digit+')\\s*(?:'+unit+')','giu');for(const m of text.matchAll(re))check(role,null,numberValue(m[1]),canonical,[m.index,m.index+m[0].length]);}
 const recipes=new RegExp('(?:\\b(D\\d+)\\s*(?:の)?\\s*)?(?:レシピ|料理|分量|份数|份量|recipe|servings)'+connect+'('+digit+')\\s*(?:人分|份|servings?)','giu');
 for(const m of text.matchAll(recipes))check('recipeServings',m[1]||null,numberValue(m[2]),'servings',[m.index,m.index+m[0].length]);
 const portions=new RegExp('('+digit+')\\s*人分','gu');for(const m of text.matchAll(portions))if(!ranges.some(([a,b])=>m.index>=a&&m.index+m[0].length<=b))check('recipeServings',null,numberValue(m[1]),'servings',[m.index,m.index+m[0].length]);
 if(ruleCode==='servings'){const attendance=new RegExp('('+digit+')\\s*(?:人|名)(?!分)','gu');for(const m of text.matchAll(attendance))if(!ranges.some(([a,b])=>m.index>=a&&m.index+m[0].length<=b))check('participants',null,numberValue(m[1]),'people',[m.index,m.index+m[0].length]);}
 const tasks=new RegExp('(?:\\b(P\\d+)\\s*(?:の)?\\s*)?(?:担当数|未完了タスク|任务数|active tasks|task count)'+connect+'('+digit+')\\s*(?:件|项|tasks?)','giu');
 for(const m of text.matchAll(tasks))check('tasks',m[1]||null,numberValue(m[2]),'tasks',[m.index,m.index+m[0].length]);
 const materials=new RegExp('\\b(M\\d+)\\s*(?:の)?\\s*(?:必要量|不足量|残量|数量|待采购量|quantity|remaining)?'+connect+'('+digit+')\\s*(kg|ml|g|L|个|個|盒|袋|瓶|本)(?![a-z])','giu');
 for(const m of text.matchAll(materials))check('material',m[1],numberValue(m[2]),m[3].toLowerCase()==='l'?'L':m[3].toLowerCase(),[m.index,m.index+m[0].length]);
 if(issue)return issue;
 if(/参加費|报名费|报名费用|participation fee|entry fee|unit price|単価|单价/i.test(text)&&/[0-9]|[〇零一二三四五六七八九十百千万億]+(?=円|日元)/u.test(text.replace(/\b[DPMS]\d+\b/g,'')))return {ok:false,reason:'unsupported_fact_role'};
 const covered=m=>ranges.some(([a,b])=>m.index>=a&&m.index+m[0].length<=b);
 // Kanji numerals are quantitative only next to a supported counting/price unit;
 // ordinary Japanese 一緒/一旦/円滑/円満/円形 is not a numeric assertion.
 const englishQuantities=/\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|hundred|thousand)(?:[ -]+(?:one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|and))*\s+(?:people|persons?|participants?|cooks?|servings?|tasks?|yen|grams?|kilograms?)\b/giu;
 for(const m of text.matchAll(englishQuantities))if(!covered(m))return {ok:false,reason:'unsupported_numeric_reference'};
 const tokens=new RegExp('[0-9]+(?:,[0-9]+)*(?:\\.[0-9]+)?|[〇零一二三四五六七八九十百千万億]+(?=\\s*(?:円|日元|人|名|份|個|件|kg|ml|g|L))','gu');
 for(const m of text.matchAll(tokens))if(!covered(m))return {ok:false,reason:'unsupported_numeric_reference'};
 return {ok:true};
}

export function numericFactCitation(fact,language='ja'){
 const labels={participants:['参加人数','参与人数','participants'],budget:['総予算','总预算','budget'],actual:['実支出','实际支出','actual spending'],remaining:['待購入見積もり','待采购估算','remaining forecast'],recipeServings:['レシピ','份数','recipe'],tasks:['担当数','任务数','task count'],material:['不足量','数量','quantity']};
 const index={ja:0,zh:1,en:2}[language]??0,label=labels[fact.role]?.[index]||fact.role;
 const unit=fact.unit==='JPY'?['円','日元','JPY'][index]:fact.unit==='people'?index===2?(fact.value===1?'person':'people'):'人':fact.unit==='servings'?['人分','份','servings'][index]:fact.unit==='tasks'?['件','项','tasks'][index]:fact.unit;
 return (fact.reference?fact.reference+(index===0?'の':' '):'')+label+['は','为',': '][index]+fact.value+(index===2?' ':'')+unit;
}
