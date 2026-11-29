// Shared application logic. No cloud AI or supermarket pricing is claimed.
// Fail closed if secure randomness is unavailable; never fall back to Math.random.
function secureHex(size){const bytes=new Uint8Array(size);globalThis.crypto.getRandomValues(bytes);return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');}
export const uid = () => secureHex(16);
export const accessToken = prefix => prefix+'_'+secureHex(32);
export const EVENT_VISIBILITIES=['public','community','invite'];
export function eventPolicy(ev){return {visibility:ev.visibility??'invite',venueType:ev.venueType??(ev.address?'privateHome':'unspecified'),reviewRequired:ev.venueType==='privateHome'||!!ev.address||ev.inviteMode!=='open'};}
export function assertGuestEnrollment(ev){const p=eventPolicy(ev);assert(EVENT_VISIBILITIES.includes(p.visibility),'Invalid event visibility');if(p.visibility!=='invite'){const e=new Error('Verified accounts and contact verification are not configured for public/community events.');e.status=501;e.code='ACCOUNT_VERIFICATION_NOT_CONFIGURED';throw e;}}

export const PUBLICATION_STATES=['draft','published','cancelled'];
export function recruitmentFields(previous={},input={}){
 const base=previous||{};let languages=input.languages??base.languages??['ja'];if(typeof languages==='string')languages=languages.split(/[,、]/);assert(Array.isArray(languages),'Invalid languages');languages=[...new Set(languages.map(x=>({日本語:'ja',中文:'zh',English:'en'}[String(x).trim()]||String(x).trim())).filter(Boolean))];assert(languages.length>0&&languages.length<=3&&languages.every(x=>['ja','zh','en'].includes(x)),'Invalid languages');
 const publicationStatus=input.publicationStatus??base.publicationStatus??'draft';assert(PUBLICATION_STATES.includes(publicationStatus),'Invalid publication status');const sharedCooking=input.sharedCooking??base.sharedCooking??false;assert(typeof sharedCooking==='boolean','Shared cooking must be explicitly confirmed');
 return {description:String(input.description??base.description??'').trim().slice(0,1200),station:String(input.station??base.station??'').trim().slice(0,120),cuisineTheme:String(input.cuisineTheme??base.cuisineTheme??'').trim().slice(0,100),languages,sharedCooking,publicationStatus};
}
export function recruitmentTime(ev){const text=String(ev.datetime||'');return Date.parse(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(text)?text+'+09:00':text);}
export function validateRecruitment(ev){
 assert(['privateHome','publicVenue','unspecified'].includes(ev.venueType),'Invalid venue type');assert(EVENT_VISIBILITIES.includes(ev.visibility),'Invalid event visibility');
 if(ev.visibility!=='public'||ev.publicationStatus!=='published')return;
 assert(ev.sharedCooking===true,'Public recruitment requires a shared cooking activity');assert(ev.title?.trim()&&ev.description?.trim()&&ev.cuisineTheme?.trim(),'Title, introduction and cooking theme are required');assert(ev.area?.trim()||ev.station?.trim(),'Area or nearby station is required');assert(ev.venueType!=='unspecified','Choose the venue type');assert(ev.capacity>=2,'Public cooking activities need at least two seats including the organizer');
 const text=String(ev.datetime||''),day=text.slice(0,10);assert(/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/.test(text)&&Number.isFinite(recruitmentTime(ev))&&new Date(day+'T00:00:00Z').toISOString().slice(0,10)===day,'Invalid activity date/time');assert(recruitmentTime(ev)>Date.now(),'Only future activities can be published');
 const privateAddress=String(ev.address||'').trim();if(privateAddress.length>=5)for(const value of [ev.title,ev.description,ev.area,ev.station])assert(!String(value).includes(privateAddress),'Do not put the detailed address in public fields');
}
export function isPublicRecruiting(ev,now=Date.now()){return ev.visibility==='public'&&ev.publicationStatus==='published'&&ev.sharedCooking===true&&recruitmentTime(ev)>now;}
export function recruitmentStatus(ev,now=Date.now()){
 if(ev.publicationStatus==='cancelled')return 'cancelled';if(ev.publicationStatus!=='published')return 'draft';
 if(!Number.isFinite(recruitmentTime(ev))||recruitmentTime(ev)<=now)return 'ended';
 if(ev.visibility!=='public'||!ev.sharedCooking)return 'closed';return occupiedSeats(ev)>=ev.capacity?'full':'open';
}
export function publicRecruitmentView(ev,account=null){
 const occupied=occupiedSeats(ev),remaining=Math.max(0,ev.capacity-occupied),own=account&&(ev.people||[]).find(p=>p.accountId===account.id),host=(ev.people||[]).find(p=>p.id===ev.hostId);let applicationStatus=own?(own.status==='approved'?(own.id===ev.hostId?'host':'approved'):own.status):remaining?'open':'full';if(!isPublicRecruiting(ev)&&!own)applicationStatus='closed';
 const safe=value=>{let text=typeof value==='string'?value:'';const address=String(ev.address||'').trim();return address.length>=5?text.replaceAll(address,'[非公開]'):text;};
 return {id:ev.id,title:safe(ev.title),description:safe(ev.description),datetime:ev.datetime,area:safe(ev.area),station:safe(ev.station),recruitmentStatus:recruitmentStatus(ev),venueType:ev.venueType,capacity:ev.capacity,occupied,remaining,cuisineTheme:safe(ev.cuisineTheme),budget:Number.isFinite(ev.budget)?ev.budget:0,languages:Array.isArray(ev.languages)?ev.languages.filter(v=>['ja','zh','en'].includes(v)):[],sharedCooking:!!ev.sharedCooking,inviteMode:eventPolicy(ev).reviewRequired?'review':'open',host:{name:host?.name||'',avatar:normalizeAvatar(host?.avatar,host?.id||'')},applicationStatus,canApply:!!account&&!own&&remaining>0&&isPublicRecruiting(ev),canEnter:own?.status==='approved'};
}

export const nowISO = () => new Date().toISOString();
export const safeText = v => String(v??'').slice(0,700);
export const MONEY = n => Math.max(0, Math.round(Number(n)||0));
export const SCHEMA_VERSION = 2;
export const AVATAR_PRESETS = [
 {id:'rat',names:['鼠','ねずみ','Rat']},{id:'ox',names:['牛','うし','Ox']},
 {id:'tiger',names:['虎','とら','Tiger']},{id:'rabbit',names:['兔','うさぎ','Rabbit']},
 {id:'dragon',names:['龙','たつ','Dragon']},{id:'snake',names:['蛇','へび','Snake']},
 {id:'horse',names:['马','うま','Horse']},{id:'sheep',names:['羊','ひつじ','Sheep']},
 {id:'monkey',names:['猴','さる','Monkey']},{id:'rooster',names:['鸡','とり','Rooster']},
 {id:'dog',names:['狗','いぬ','Dog']},{id:'pig',names:['猪','いのしし','Pig']}
];
export const AVATAR_MAX_BYTES=12288,AVATAR_MAX_EDGE=128,AVATAR_INPUT_MAX_BYTES=5*1024*1024;
export function defaultAvatar(seed=''){
 let hash=0;for(const ch of String(seed))hash=(hash*31+ch.codePointAt(0))>>>0;
 return {type:'preset',presetId:AVATAR_PRESETS[hash%AVATAR_PRESETS.length].id};
}
function avatarError(){const e=new Error('Invalid avatar. Choose a JPEG/WebP image up to 128px and 12 KiB.');e.code='INVALID_AVATAR';return e;}
// Inspect container/headers without adding a server image library. The browser also
// decodes before compression; any later display/decode error reveals the SVG fallback.
export function avatarDimensions(bytes,mime){
 const n=bytes.length,u16=i=>(bytes[i]<<8)|bytes[i+1];
 if(mime==='jpeg'){
  if(n<4||u16(0)!==0xffd8||u16(n-2)!==0xffd9)throw avatarError();
  let i=2,width=0,height=0,scan=false,data=false;
  while(i<n){
   if(bytes[i++]!==255)throw avatarError();while(bytes[i]===255)i++;
   const marker=bytes[i++];
   if(marker===0xd9){if(i!==n||!scan||!data||!width||!height)throw avatarError();return {width,height};}
   if(marker===0xd8||marker===0||marker===undefined)throw avatarError();
   const length=u16(i);if(length<2||i+length>n)throw avatarError();
   if([0xc0,0xc1,0xc2].includes(marker)){if(length<8)throw avatarError();height=u16(i+3);width=u16(i+5);}
   i+=length;
   if(marker===0xda){scan=true;while(i<n){if(bytes[i]!==255){data=true;i++;continue;}const next=bytes[i+1];if(next===0||next>=0xd0&&next<=0xd7){data=true;i+=2;continue;}break;}}
  }
 }else if(mime==='webp'){
  const text=(i,len)=>String.fromCharCode(...bytes.slice(i,i+len));
  const le32=i=>(bytes[i]|bytes[i+1]<<8|bytes[i+2]<<16|bytes[i+3]<<24)>>>0;
  if(n<26||text(0,4)!=='RIFF'||text(8,4)!=='WEBP'||le32(4)+8!==n)throw avatarError();
  let dimensions=null,canvasDimensions=null,image=false;
  for(let i=12;i<n;){
   if(i+8>n)throw avatarError();const type=text(i,4),size=le32(i+4),start=i+8,end=start+size;
   if(end+(size%2)>n||type==='ANIM'||type==='ANMF')throw avatarError();
   if(type==='VP8 '){if(size<11||bytes[start]&1||text(start+3,3)!=='\x9d\x01\x2a')throw avatarError();dimensions={width:(bytes[start+6]|bytes[start+7]<<8)&0x3fff,height:(bytes[start+8]|bytes[start+9]<<8)&0x3fff};image=true;}
   if(type==='VP8L'){if(size<6||bytes[start]!==0x2f)throw avatarError();const bits=le32(start+1);dimensions={width:(bits&0x3fff)+1,height:((bits>>>14)&0x3fff)+1};image=true;}
   if(type==='VP8X'){if(size!==10||bytes[start]&2)throw avatarError();canvasDimensions={width:1+bytes[start+4]+(bytes[start+5]<<8)+(bytes[start+6]<<16),height:1+bytes[start+7]+(bytes[start+8]<<8)+(bytes[start+9]<<16)};}
   i=end+(size%2);
  }
  if(image&&dimensions){if(canvasDimensions&&(canvasDimensions.width!==dimensions.width||canvasDimensions.height!==dimensions.height))throw avatarError();return dimensions;}
 }
 throw avatarError();
}
export function validateAvatar(value,seed=''){
 if(value==null)return defaultAvatar(seed);
 if(value.type==='preset'&&AVATAR_PRESETS.some(p=>p.id===value.presetId))return {type:'preset',presetId:value.presetId};
 if(value.type!=='upload'||typeof value.dataUrl!=='string'||value.dataUrl.length>16420)throw avatarError();
 const match=value.dataUrl.match(/^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
 if(!match||match[2].length%4)throw avatarError();
 let raw;try{raw=atob(match[2]);}catch{throw avatarError();}
 if(raw.length>AVATAR_MAX_BYTES)throw avatarError();
 const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),{width,height}=avatarDimensions(bytes,match[1]);
 if(width<1||height<1||width>AVATAR_MAX_EDGE||height>AVATAR_MAX_EDGE)throw avatarError();
 return {type:'upload',dataUrl:value.dataUrl,presetId:AVATAR_PRESETS.some(p=>p.id===value.presetId)?value.presetId:defaultAvatar(seed).presetId};
}
export function normalizeAvatar(value,seed=''){try{return validateAvatar(value,seed);}catch{return defaultAvatar(seed);}}
export const occupiedSeats=ev=>(ev.people||[]).filter(p=>p.id===ev.hostId||p.status==='approved'||p.status==='pending').length;
export function validateCapacity(value,occupied=1){
 const capacity=Number(value);
 if(!['number','string'].includes(typeof value)||!Number.isInteger(capacity)||capacity<1||capacity>Math.max(70,occupied)||capacity<occupied){const e=new Error('Capacity must be a whole number, at least the occupied seats, and at most 70.');e.code='INVALID_CAPACITY';throw e;}
 return capacity;
}
export function assertJoinAvailable(ev){if(occupiedSeats(ev)>=ev.capacity){const e=new Error('当前活动人数已满，请联系主办人。');e.code='EVENT_FULL';e.status=409;throw e;}}
export const ORDER_TYPES=['dish','drink','food','other'];
export const orderLocked=(ev,d)=>!!(d.selected||d.pendingRecipe||d.shoppingStarted||d.orderCommitted);
function orderError(code,message){const e=new Error(message);e.code=code;throw e;}
function quantity(value,label,max=10000,integer=false){const n=Number(value);if(!['number','string'].includes(typeof value)||!Number.isFinite(n)||n<=0||n>max||(integer&&!Number.isInteger(n)))orderError('INVALID_ORDER',label+' must be a positive number');return n;}
function budgetValue(value){if(value==null||(typeof value==='string'&&!value.trim()))return null;const n=Number(value);if(!['number','string'].includes(typeof value)||!Number.isFinite(n)||n<0||n>100000000)orderError('INVALID_ORDER','Invalid manual budget');return Math.round(n);}
const MATERIAL_SOURCES=['template','manual','ai'];
// Exact, curated aliases only. This dictionary is not machine translation.
export const INGREDIENT_DICTIONARY=Object.freeze([
 ['pork','猪肉','豚肉','pork'],['beef','牛肉','牛肉','beef'],['chicken','鸡肉','鶏肉','chicken'],
 ['egg','鸡蛋','卵','egg','eggs','たまご'],['tofu','豆腐','豆腐','tofu'],['rice','米饭','ご飯','cooked rice'],
 ['uncooked-rice','大米','米','uncooked rice'],['flour','面粉','小麦粉','flour'],['cabbage','白菜','白菜','napa cabbage'],
 ['carrot','胡萝卜','にんじん','carrot','carrots'],['onion','洋葱','玉ねぎ','onion','onions'],
 ['potato','土豆','じゃがいも','potato','potatoes'],['milk','牛奶','牛乳','milk'],['water','水','水','water']
].map(([id,zh,ja,en,...aliases])=>Object.freeze({id,names:Object.freeze({zh,ja,en}),aliases:Object.freeze([...new Set([zh,ja,en,...aliases])])})));
export function standardIngredient(name){const original=String(name||'').trim(),match=INGREDIENT_DICTIONARY.find(x=>x.aliases.some(alias=>alias.toLowerCase()===original.toLowerCase()));return match?{key:'preset:'+match.id,id:match.id,names:match.names,original,matched:true}:{key:'literal:'+original,names:null,original,matched:false};}
const materialKey=(name,unit)=>JSON.stringify([standardIngredient(name).key,String(unit||'').trim()]);
const amountQty=value=>Math.round(Math.max(0,Number.isFinite(Number(value))?Number(value):0)*1000000)/1000000;
const budgetOrNull=value=>{try{return budgetValue(value);}catch{return null;}};
function normalizedIngredients(items,prefix,previous=[]){
 const used=new Set();return items.map((x,i)=>{const old=x.id?previous.find(p=>p.id===x.id&&!used.has(p.id)):previous.find(p=>!used.has(p.id)&&materialKey(p.name,p.unit)===materialKey(x.name,x.unit));const id=x.id||old?.id||prefix+'-'+i;used.add(id);return {name:'',qty:0,unit:'g',...x,id,purchaseLocation:String(x.purchaseLocation??old?.purchaseLocation??'').trim().slice(0,90),aiBudget:budgetOrNull(x.aiBudget===undefined?old?.aiBudget:x.aiBudget),manualBudget:budgetOrNull(x.manualBudget===undefined?old?.manualBudget:x.manualBudget),source:MATERIAL_SOURCES.includes(x.source)?x.source:'manual'};});
}
function orderIngredients(value,previous=[]){
 if(!Array.isArray(value))orderError('INVALID_ORDER','Ingredients must be a list');
 const used=new Set();return value.slice(0,45).filter(i=>i&&String(i.name||'').trim()).map(i=>{
  const old=i.id?previous.find(p=>p.id===i.id):previous.find(p=>!used.has(p.id)&&materialKey(p.name,p.unit)===materialKey(i.name,i.unit||'g'));
  const id=String(i.id||old?.id||uid());assert(id.length<=120&&!used.has(id),'Ingredient IDs must be unique');used.add(id);
  const result={id,name:safeText(i.name).trim().slice(0,80),qty:Number(i.qty)===0?0:quantity(i.qty,'Ingredient quantity',1000000),unit:safeText(i.unit||'g').trim().slice(0,16),purchaseLocation:safeText(i.purchaseLocation??old?.purchaseLocation??'').trim().slice(0,90),aiBudget:budgetValue(i.aiBudget===undefined?old?.aiBudget:i.aiBudget),manualBudget:budgetValue(i.manualBudget===undefined?old?.manualBudget:i.manualBudget)};
  const unchanged=old&&['name','qty','unit','purchaseLocation','aiBudget','manualBudget'].every(k=>result[k]===old[k]);
  result.source=MATERIAL_SOURCES.includes(i.source)?i.source:unchanged?old.source:'manual';return result;
 });
}
export const effectiveBudget=item=>item.manualBudget!=null?item.manualBudget:item.aiBudget!=null?item.aiBudget:null;
export function ingredientRequirements(ev){
 const result=[];for(const d of ev.dishes.filter(d=>d.selected)){
  const items=d.dishType==='dish'?d.ingredients:[{id:'direct-'+d.id,name:d.name,qty:d.qty,unit:d.unit,purchaseLocation:d.purchaseLocation,aiBudget:d.aiBudget,manualBudget:d.manualBudget,source:'manual'}];
  for(const i of items)if(amountQty(i.qty)>0)result.push({dishId:d.id,ingredientId:i.id,dishName:d.name,name:i.name,qty:amountQty(i.qty),unit:i.unit,purchaseLocation:i.purchaseLocation||'',aiBudget:i.aiBudget??null,manualBudget:i.manualBudget??null,source:i.source||'manual'});
 }return result;
}
function requirementsSignature(ev){return JSON.stringify({requirements:ingredientRequirements(ev),empty:ev.dishes.filter(d=>d.selected&&d.dishType==='dish'&&!d.ingredients.length).map(d=>d.id),pantry:ev.pantry.map(p=>[p.id,p.name,p.unit,amountQty(p.qty)])});}
export const shoppingNeedsUpdate=ev=>(ev.shoppingSourceRev??0)!==(ev.requirementsRev??1);
export function quantityBase(unit){return ({g:{unit:'g',factor:1},kg:{unit:'g',factor:1000},ml:{unit:'ml',factor:1},L:{unit:'ml',factor:1000},l:{unit:'ml',factor:1000}})[unit]||{unit:String(unit||''),factor:1};}
export function materialPlan(input){
 const ev=normalizeEvent(input),requirements=ingredientRequirements(ev),unitSets=new Map();
 for(const x of [...requirements,...ev.pantry,...ev.shopping]){const base=quantityBase(x.unit),key=standardIngredient(x.name).key+'|'+base.unit;if(!unitSets.has(key))unitSets.set(key,new Set());unitSets.get(key).add(x.unit);}
 const converted=x=>{const b=quantityBase(x.unit),mixed=unitSets.get(standardIngredient(x.name).key+'|'+b.unit)?.size>1;return mixed?{...x,qty:amountQty(Number(x.qty)*b.factor),unit:b.unit,sources:(x.sources||[]).map(a=>({...a,quantity:amountQty(a.quantity*b.factor)}))}:x;};
 ev.pantry=ev.pantry.map(converted);ev.shopping=ev.shopping.map(converted);
 const rows=requirements.map(converted).map(r=>({...r,required:r.qty,stock:0,bought:0,remaining:r.qty,inventorySources:[],purchaseSources:[]}));
 const same=(a,b)=>materialKey(a.name,a.unit)===materialKey(b.name,b.unit);
 const move=(row,count,kind,id)=>{const n=amountQty(Math.min(row.remaining,count));if(!n)return 0;row[kind]=amountQty(row[kind]+n);row.remaining=amountQty(row.remaining-n);row[kind==='stock'?'inventorySources':'purchaseSources'].push({[kind==='stock'?'pantryId':'shoppingId']:id,quantity:n});return n;};
 // Bought goods are physical supplies. Honor recorded links first, then reuse any
 // remaining matching goods once; store changes do not make a bought food disappear.
 for(const s of ev.shopping.filter(x=>x.status==='bought')){
  let available=amountQty(s.qty);
  for(const source of s.sources){const row=rows.find(r=>r.dishId===source.dishId&&r.ingredientId===source.ingredientId&&same(r,s));if(row)available=amountQty(available-move(row,Math.min(available,amountQty(source.quantity)),'bought',s.id));}
  for(const row of rows)if(available&&same(row,s))available=amountQty(available-move(row,available,'bought',s.id));
 }
 for(const p of ev.pantry){let available=amountQty(p.qty);for(const row of rows)if(available&&same(row,p))available=amountQty(available-move(row,available,'stock',p.id));}
 let knownTotal=0,missingCount=0;
 for(const row of rows){const budget=effectiveBudget(row);row.effectiveBudget=budget;row.remainingBudget=row.remaining===0?0:budget==null?null:Math.round(budget*row.remaining/row.required);if(row.remainingBudget==null)missingCount++;else knownTotal+=row.remainingBudget;row.status=row.remaining>0?(row.bought+row.stock>0?'partial':'todo'):row.bought>0?(row.stock>0?'ready':'bought'):'stock';}
 const missingRequirements=ev.dishes.filter(d=>d.selected&&d.dishType==='dish'&&!d.ingredients.length).length;
 return {rows,knownTotal,missingCount,missingRequirements,total:missingCount||missingRequirements?null:knownTotal,
  inventoryAllocations:rows.flatMap(r=>r.inventorySources.map(x=>({dishId:r.dishId,ingredientId:r.ingredientId,...x}))),
  purchaseAllocations:rows.flatMap(r=>r.purchaseSources.map(x=>({dishId:r.dishId,ingredientId:r.ingredientId,...x})))};
}
function generateShopping(ev){
 const plan=materialPlan(ev),groups=new Map(),old=ev.shopping,used=new Set();
 const fresh=old.filter(s=>s.status==='bought');
 for(const row of plan.rows.filter(r=>r.remaining>0)){
  const key=JSON.stringify([materialKey(row.name,row.unit),row.purchaseLocation]);
  if(!groups.has(key))groups.set(key,{key,name:row.name,unit:row.unit,purchaseLocation:row.purchaseLocation,qty:0,sources:[],parts:[]});
  const group=groups.get(key);group.qty=amountQty(group.qty+row.remaining);group.sources.push({dishId:row.dishId,ingredientId:row.ingredientId,quantity:row.remaining});group.parts.push(row);
 }
 for(const group of groups.values()){
  const candidates=old.filter(s=>s.status!=='bought'&&!used.has(s.id)&&materialKey(s.name,s.unit)===materialKey(group.name,group.unit));
  const previous=candidates.find(s=>s.requirementKey===group.key)||candidates.find(s=>s.sources.some(a=>group.sources.some(b=>a.dishId===b.dishId&&a.ingredientId===b.ingredientId)))||candidates.find(s=>!s.requirementKey&&!s.sources.length);
  if(previous)used.add(previous.id);
  const sum=key=>group.parts.every(r=>r[key]!=null)?group.parts.reduce((n,r)=>n+Math.round(r[key]*r.remaining/r.required),0):null;
  const missing=group.parts.filter(r=>r.remainingBudget==null).length;
  const forecast=missing?null:group.parts.reduce((n,r)=>n+r.remainingBudget,0);
  fresh.push({...previous,id:previous?.id||uid(),name:group.name,qty:group.qty,unit:group.unit,status:'todo',actual:0,payerId:null,
   originalNames:[...new Set(group.parts.map(r=>r.name))],ingredientKey:standardIngredient(group.name).key,requirementKey:group.key,purchaseLocation:group.purchaseLocation,store:previous?.storeManual?previous.store:group.purchaseLocation,
   storeManual:previous?.storeManual??false,estimate:previous?.estimateEdited?previous.estimate:forecast??0,estimateEdited:previous?.estimateEdited??false,
   assigneeId:previous?.assigneeId||null,sources:group.sources,aiBudget:sum('aiBudget'),manualBudget:sum('manualBudget'),budgetEstimate:forecast,budgetMissingCount:missing,obsolete:false});
 }
 // Keep unmatched human edits for explicit review, rather than silently dropping
 // their price or shopper. Bought records above are never rewritten or discarded.
 for(const s of old)if(s.status!=='bought'&&!used.has(s.id))fresh.push({...s,obsolete:true});
 ev.shopping=fresh;ev.shoppingSourceRev=ev.requirementsRev;
 for(const d of ev.dishes.filter(d=>d.selected))d.shoppingStarted=true;
}
export function aiRequestContext(input,dishId,kind){
 const ev=normalizeEvent(input),d=ev.dishes.find(x=>x.id===dishId);assert(d,'Order not found');assert(['ingredients','budget','steps'].includes(kind),'Invalid AI request');assert(kind==='budget'||d.dishType==='dish','This item does not need a recipe');
 return {dishId:d.id,baseVersion:d.version,kind,name:d.name,dishType:d.dishType,qty:d.qty,unit:d.unit,servings:d.servings,preference:d.preference,avoidIngredients:d.avoidIngredients};
}
function orderFields(ev,actorId,v,base=null){
 const type=v.dishType??base?.dishType??'dish';assert(ORDER_TYPES.includes(type),'Invalid order type');
 const name=safeText(v.name??base?.name).trim();assert(name.length>0&&name.length<=100,'Please enter a name (up to 100 characters)');
 const unit=safeText(v.unit??base?.unit??(type==='dish'?'份':type==='drink'?'瓶':'个')).trim();assert(unit.length>0&&unit.length<=16,'Unit required (up to 16 characters)');
 const ownerId=v.ownerId===undefined?(base?.ownerId||null):(v.ownerId||null);
 assert(!ownerId||pFind(ev,ownerId)?.status==='approved','Invalid assignee');
 if(base?.ownerAssignedByHost&&ownerId!==base.ownerId)assert(actorId===ev.hostId,'The organizer controls this assignment');
 const ownerChanged=ownerId!==(base?.ownerId||null),oldAbility=ownerChanged?'unknown':(base?.cookingAbility||'unknown');
 let cookingAbility=type==='dish'?(v.cookingAbility??oldAbility):'unknown';
 assert(['unknown','can','cannot'].includes(cookingAbility),'Invalid cooking ability');
 if(type==='dish'&&cookingAbility!==oldAbility)assert(ownerId===actorId,'Only the nominated person can confirm cooking ability');
 const sameType=base?.dishType===type,r=sameType?base:(type==='dish'?recipeFor(name):{emoji:type==='drink'?'🥤':type==='food'?'🍰':'🧺',ingredients:[],prep:0,cook:0});
 return {name,dishType:type,qty:quantity(v.qty??base?.qty??1,'Quantity'),unit,
  servings:type==='dish'?quantity(v.servings??base?.servings??Math.max(1,ev.people.filter(p=>p.status==='approved').length),'Servings',1000,true):null,
  preference:safeText(v.preference??base?.preference),avoidIngredients:safeText(v.avoidIngredients??base?.avoidIngredients),ownerId,cookingAbility,
  taskStatus:ownerChanged?(ownerId?'pending':'open'):(base?.taskStatus||(ownerId?'pending':'open')),
  ingredients:type==='dish'?(v.ingredients===undefined?r.ingredients:orderIngredients(v.ingredients,base?.ingredients||[])):[],
  prep:type==='dish'?Math.max(0,Math.min(600,Number(v.prep??r.prep)||0)):0,
  cook:type==='dish'?Math.max(0,Math.min(600,Number(v.cook??r.cook)||0)):0,
  steps:type==='dish'?String(v.steps??(sameType?base?.steps:'')??'').slice(0,4000):'',
  manualBudget:budgetValue(v.manualBudget===undefined?base?.manualBudget:v.manualBudget),aiBudget:budgetValue(v.aiBudget===undefined?base?.aiBudget:v.aiBudget),purchaseLocation:safeText(v.purchaseLocation??base?.purchaseLocation??'').trim().slice(0,90),
  emoji:r.emoji,desc:safeText(v.desc??base?.desc)};
}
function recipeFields(d,v){
 const dish=d.dishType==='dish';
 return {ingredients:dish?(v.ingredients===undefined?d.ingredients:orderIngredients(v.ingredients,d.ingredients)):[],
  prep:dish?Math.max(0,Math.min(600,Number(v.prep??d.prep)||0)):0,cook:dish?Math.max(0,Math.min(600,Number(v.cook??d.cook)||0)):0,
  desc:safeText(v.desc??d.desc),steps:dish?String(v.steps??d.steps??'').slice(0,4000):'',
  manualBudget:budgetValue(v.manualBudget===undefined?d.manualBudget:v.manualBudget),aiBudget:budgetValue(v.aiBudget===undefined?d.aiBudget:v.aiBudget),purchaseLocation:safeText(v.purchaseLocation??d.purchaseLocation??'').trim().slice(0,90)};
}
// Read compatibility is pure: it neither writes storage nor rotates IDs/tokens.
export function normalizeEvent(input){
 const ev=structuredClone(input);
 if(!ev||typeof ev!=='object'||Array.isArray(ev))throw new Error('Invalid event data');
 if((ev.schemaVersion??1)>SCHEMA_VERSION)throw new Error('Unsupported event schema version');
 const defaults={title:'',datetime:'',area:'',address:'',addressVisible:false,inviteMode:'review',visibility:'invite',venueType:ev.address?'privateHome':'unspecified',description:'',station:'',cuisineTheme:'',languages:['ja'],sharedCooking:false,publicationStatus:'draft',budget:0,settlementMode:'aa',customShares:{},rev:1,detailsVersion:1,settlementVersion:1,requirementsRev:1,shoppingSourceRev:0};
 for(const [key,value]of Object.entries(defaults))if(ev[key]==null)ev[key]=value;
 for(const key of ['people','dishes','pantry','shopping','expenses','notes','activity']){
  if(ev[key]==null)ev[key]=[];
  if(!Array.isArray(ev[key]))throw new Error('Invalid event field: '+key);
 }
 for(const p of ev.people){p.avatar=normalizeAvatar(p.avatar,p.id);for(const [k,v]of Object.entries({name:'',lang:'zh',allergies:'',avoid:'',likes:'',status:p.id===ev.hostId?'approved':'pending'}))if(p[k]==null)p[k]=v;}
 const occupied=occupiedSeats(ev);if(!Number.isInteger(ev.capacity)||ev.capacity<1)ev.capacity=Math.max(70,occupied);
 for(const d of ev.dishes){for(const [k,v]of Object.entries({name:'',emoji:'🍽️',desc:'',ownerId:null,taskStatus:'open',votes:[],selected:false,prep:20,cook:25,ingredients:[],pendingRecipe:null,version:1,dishType:'dish',qty:1,unit:'份',servings:d.dishType&&d.dishType!=='dish'?null:1,preference:'',avoidIngredients:'',cookingAbility:'unknown',steps:'',aiBudget:null,manualBudget:null,purchaseLocation:'',aiSuggestions:{ingredients:null,budget:null,steps:null},shoppingStarted:ev.shopping.length>0,orderCommitted:!!(d.selected||d.pendingRecipe),ownerAssignedByHost:!!d.ownerId,volunteerRequests:[]}))if(d[k]==null)d[k]=v;}
 for(const d of ev.dishes)d.aiSuggestions={ingredients:null,budget:null,steps:null,...d.aiSuggestions};
 for(const x of ev.shopping){for(const [k,v]of Object.entries({store:'',estimate:0,actual:0,assigneeId:null,payerId:null,status:'todo',version:1,sources:[],storeManual:Object.hasOwn(x,'store')&&!!x.store,estimateEdited:Object.hasOwn(x,'estimate'),obsolete:false}))if(x[k]==null)x[k]=v;}
 const ingredients=normalizedIngredients;
 for(const d of ev.dishes){
  d.ingredients=ingredients(d.ingredients,d.id+'-ingredient');
  if(d.pendingRecipe)d.pendingRecipe={ingredients:d.ingredients,prep:d.prep,cook:d.cook,desc:d.desc,steps:d.steps,manualBudget:d.manualBudget,aiBudget:d.aiBudget,purchaseLocation:d.purchaseLocation,...d.pendingRecipe};
  if(d.pendingRecipe)d.pendingRecipe.ingredients=ingredients(d.pendingRecipe.ingredients??[],d.id+'-pending',d.ingredients);
 }
 for(const x of ev.pantry)for(const [key,value]of Object.entries({name:'',qty:0,unit:'g',charged:false,price:0}))if(x[key]==null)x[key]=value;
 for(const x of ev.shopping)for(const [key,value]of Object.entries({name:'',qty:0,unit:'g'}))if(x[key]==null)x[key]=value;
 ev.schemaVersion=SCHEMA_VERSION;return ev;
}
const dishEdits=new Set(['editOrder','setCookingAbility','editRecipe','approveRecipe','selectDish','claimDish','assignDish','dishTask','volunteerDish','withdrawDishVolunteer','reviewDishVolunteer']);
const shoppingEdits=new Set(['editShopping','buyItem','undoBuy','removeShopping']);
export function actionVersion(ev,type,v={}){
 if(dishEdits.has(type))return ev.dishes?.find(d=>d.id===v.id)?.version??1;
 if(shoppingEdits.has(type))return ev.shopping?.find(x=>x.id===v.id)?.version??1;
 if(['setEvent','setSchedule'].includes(type))return ev.detailsVersion??1;
 if(['setSettlement','setCustomShares'].includes(type))return ev.settlementVersion??1;
 if(['setPantry','removePantry','makeShopping','assignStore'].includes(type))return ev.rev??1;
 return null;
}
function conflict(message='This item changed. Reopen the editor to load the latest version.'){
 const e=new Error(message);e.status=409;e.code='VERSION_CONFLICT';throw e;
}
// Preserve the existing mutating-on-success API and references used by callers.
// All validation happens on a detached draft before this commit is reached.
function commitState(target,source){
 for(const key of Object.keys(target))if(!Object.hasOwn(source,key))delete target[key];
 for(const [key,value]of Object.entries(source)){
  if(Array.isArray(value)){
   const previous=Array.isArray(target[key])?target[key]:[];
   const next=value.map((item,i)=>{const old=item?.id?previous.find(x=>x?.id===item.id):previous[i];if(item&&typeof item==='object'&&old&&typeof old==='object'&&!Array.isArray(item)){commitState(old,item);return old;}return item;});
   if(Array.isArray(target[key]))target[key].splice(0,target[key].length,...next);else target[key]=next;
  }else if(value&&typeof value==='object'&&target[key]&&typeof target[key]==='object'&&!Array.isArray(target[key]))commitState(target[key],value);
  else Object.defineProperty(target,key,{value,writable:true,enumerable:true,configurable:true});
 }
 return target;
}
export function applyAction(ev,actorId,type,v={}){
 const before=normalizeEvent(ev),draft=structuredClone(before);
 const expected=actionVersion(before,type,v);
 if(v.expectedVersion!==undefined&&expected!==null&&Number(v.expectedVersion)!==expected)conflict();
 applyActionDraft(draft,actorId,type,v);
 if(requirementsSignature(before)!==requirementsSignature(draft))draft.requirementsRev=before.requirementsRev+1;
 if(type==='makeShopping')draft.shoppingSourceRev=draft.requirementsRev;
 if(type==='undoBuy')draft.shoppingSourceRev=0;
 for(const key of ['dishes','shopping'])for(const item of draft[key]){
  const previous=before[key].find(x=>x.id===item.id);
  const comparable=x=>key==='dishes'?{...x,votes:[]}:x;
  item.version=previous?previous.version+(JSON.stringify(comparable(previous))!==JSON.stringify(comparable(item))?1:0):1;
 }
 if(['setEvent','setSchedule'].includes(type))draft.detailsVersion++;
 if(['setSettlement','setCustomShares','buyItem','undoBuy','setPantry','removePantry','addExpense','deleteExpense','rejectMember','approveMember'].includes(type))draft.settlementVersion++;
 return commitState(ev,draft);
}
export const templateRecipes = [
 {names:['麻婆豆腐','マーボー豆腐','mapo tofu'],emoji:'🥘',prep:10,cook:15,ingredients:[['豆腐',3,'盒'],['猪肉末',250,'g'],['葱',2,'根'],['豆瓣酱',50,'g']]},
 {names:['可乐鸡翅','手羽先のコーラ煮','cola chicken wings'],emoji:'🍗',prep:10,cook:30,ingredients:[['鸡翅',700,'g'],['可乐',330,'ml'],['姜',25,'g'],['酱油',40,'ml']]},
 {names:['番茄炒蛋','トマトと卵の炒め物','tomato eggs'],emoji:'🍅',prep:8,cook:10,ingredients:[['西红柿',3,'个'],['鸡蛋',4,'个'],['葱',1,'根']]},
 {names:['咖喱饭','カレーライス','curry rice'],emoji:'🍛',prep:18,cook:35,ingredients:[['土豆',3,'个'],['胡萝卜',2,'根'],['洋葱',2,'个'],['咖喱块',100,'g'],['米',450,'g']]},
 {names:['火锅','火鍋','hot pot'],emoji:'🍲',prep:25,cook:30,ingredients:[['火锅底料',1,'袋'],['白菜',1,'颗'],['豆腐',3,'盒'],['牛肉',600,'g'],['蘑菇',300,'g']]},
 {names:['寿司','寿司','sushi'],emoji:'🍣',prep:35,cook:20,ingredients:[['米',500,'g'],['寿司醋',100,'ml'],['黄瓜',2,'根'],['海苔',5,'张']]},
 {names:['沙拉','サラダ','salad'],emoji:'🥗',prep:15,cook:0,ingredients:[['生菜',1,'颗'],['西红柿',2,'个'],['黄瓜',1,'根']]}
];
export function recipeFor(name){const lowered=String(name).toLowerCase();const match=templateRecipes.find(t=>t.names.some(n=>lowered.includes(n.toLowerCase())||n.toLowerCase().includes(lowered)));return match?{emoji:match.emoji,prep:match.prep,cook:match.cook,ingredients:match.ingredients.map(([name,qty,unit])=>({id:uid(),name,qty,unit,purchaseLocation:'',aiBudget:null,manualBudget:null,source:'template'}))}:{emoji:'🍽️',prep:20,cook:25,ingredients:[]};}
export function newEvent(p={}){const visibility=p.visibility??'invite';assert(EVENT_VISIBILITIES.includes(visibility),'Invalid event visibility');const venueType=p.venueType??(p.address?'privateHome':'unspecified');assert(['privateHome','publicVenue','unspecified'].includes(venueType),'Invalid venue type');const id=uid(),hostId=uid(),hostToken=accessToken('host'),date=new Date(Date.now()+4*86400000);date.setHours(18,0,0,0);const dt=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0')+'T18:00';const ev={schemaVersion:SCHEMA_VERSION,detailsVersion:1,settlementVersion:1,requirementsRev:1,shoppingSourceRev:0,capacity:validateCapacity(p.capacity??70),id,title:safeText(p.title||'周末一起做饭'),datetime:p.datetime||dt,area:safeText(p.area||''),address:safeText(p.address||''),addressVisible:false,visibility,venueType,inviteMode:venueType==='privateHome'||p.address?'review':p.inviteMode==='open'?'open':'review',budget:MONEY(p.budget),hostId,hostToken,people:[{id:hostId,token:hostToken,avatar:validateAvatar(p.avatar,hostId),name:safeText(p.hostName||'主办人'),lang:p.lang||'zh',allergies:'',avoid:'',likes:'',status:'approved',joined:nowISO()}],dishes:[],pantry:[],shopping:[],expenses:[],settlementMode:'aa',customShares:{},notes:[],activity:[],created:nowISO(),rev:1};Object.assign(ev,recruitmentFields(null,p));validateRecruitment(ev);return ev;}
export function memberFromToken(ev,token){return typeof token==='string'&&token.length>0?(ev.people||[]).find(p=>p.token===token):undefined}
export function publicView(ev,actor){ev=normalizeEvent(ev);const actorId=actor?.id;actor=actorId?ev.people.find(p=>p.id===actorId):undefined;const copy=structuredClone(ev);delete copy.hostToken;delete copy.inviteHash;delete copy.legacyInviteAllowed;for(const p of copy.people){delete p.legacyCredentialHash;delete p.accountId;}if(actor?.status!=='approved'){return {schemaVersion:ev.schemaVersion,id:ev.id,title:ev.title,datetime:ev.datetime,area:ev.area,address:'',visibility:ev.visibility,publicationStatus:ev.publicationStatus,inviteVersion:ev.inviteVersion,inviteExpiresAt:ev.inviteExpiresAt,capacity:ev.capacity,occupied:occupiedSeats(ev),hostId:ev.hostId,people:actor?[{id:actor.id,name:actor.name,status:actor.status,avatar:actor.avatar}]:[],dishes:[],shopping:[],pantry:[],expenses:[],activity:[],budget:0,inviteMode:ev.inviteMode,rev:ev.rev};}copy.people.forEach(p=>delete p.token);if(actor?.id!==ev.hostId&&!(ev.addressVisible&&actor?.status==='approved')){copy.address='';}if(actor?.id!==ev.hostId){
  copy.people.forEach(p=>{if(p.id!==actor?.id){p.allergies='';p.avoid='';p.likes='';}});
  // Applications are private to the organizer and the applicant.
  for(const d of copy.dishes)d.volunteerRequests=(d.volunteerRequests||[]).filter(r=>r.memberId===actor?.id);
}return copy;}
export function logAction(ev,actor,msg){ev.activity.unshift({id:uid(),at:nowISO(),name:actor?.name||'System',text:msg});ev.activity=ev.activity.slice(0,80);ev.rev=(ev.rev||0)+1;}
const hostOnly=new Set(['approveMember','rejectMember','setEvent','setAddressVisible','setInviteMode','selectDish','approveRecipe','setPantry','removePantry','makeShopping','setSettlement','setCustomShares','assignDish','reviewDishVolunteer','setSchedule','removeShopping']);
function assert(ok,msg){if(!ok)throw new Error(msg)}
function pFind(ev,id){return ev.people.find(p=>p.id===id)}
function dFind(ev,id){return ev.dishes.find(d=>d.id===id)}
function applyActionDraft(ev, actorId, type, v={}) {
 const actor=pFind(ev,actorId);assert(actor,'Member not found');assert(actor.status==='approved','Participation is not yet approved');
 const host=actorId===ev.hostId;assert(!hostOnly.has(type)||host,'Only the organizer can do this');
 if(type==='approveMember'){assert(ev.publicationStatus!=='cancelled','Activity is cancelled');const p=pFind(ev,v.id);assert(p&&p.status==='pending','Not pending');assert(occupiedSeats(ev)<=ev.capacity,'Event capacity reached');p.status='approved';logAction(ev,actor,`Approved ${p.name}`);}
 else if(type==='rejectMember'){const p=pFind(ev,v.id);assert(p&&p.id!==ev.hostId,'Invalid participant');p.status='rejected';for(const d of ev.dishes){for(const r of d.volunteerRequests||[])if(r.memberId===p.id&&r.status==='pending')r.status='withdrawn';if(d.ownerId===p.id&&d.taskStatus!=='done'){d.ownerId=null;d.taskStatus='open';d.cookingAbility='unknown';for(const r of d.volunteerRequests||[])if(r.memberId===p.id&&r.status==='approved')r.status='withdrawn';}}for(const item of ev.shopping)if(item.assigneeId===p.id&&item.status!=='bought')item.assigneeId=null;logAction(ev,actor,`Removed ${p.name}`);}
 else if(type==='setEvent'){if(v.visibility!==undefined){assert(EVENT_VISIBILITIES.includes(v.visibility),'Invalid event visibility');ev.visibility=v.visibility;}if(v.venueType!==undefined)ev.venueType=v.venueType;Object.assign(ev,recruitmentFields(ev,v));if(v.capacity!==undefined)ev.capacity=validateCapacity(v.capacity,occupiedSeats(ev));ev.title=safeText(v.title||ev.title);ev.datetime=v.datetime||ev.datetime;if(v.area!==undefined)ev.area=safeText(v.area);if(v.address!==undefined)ev.address=safeText(v.address);if(ev.address||ev.venueType==='privateHome'){ev.venueType='privateHome';ev.inviteMode='review';}if(v.budget!==undefined)ev.budget=MONEY(v.budget);validateRecruitment(ev);logAction(ev,actor,'Updated event details');}
 else if(type==='setAddressVisible'){ev.addressVisible=!!v.visible;logAction(ev,actor,ev.addressVisible?'Shared event address':'Hid event address');}
 else if(type==='setInviteMode'){assert(['open','review'].includes(v.mode),'Invalid mode');assert(v.mode!=='open'||!(ev.venueType==='privateHome'||ev.address),'Private home events require organizer review');ev.inviteMode=v.mode;logAction(ev,actor,'Changed invitation mode');}
 else if(type==='addDish'){
  const fields=orderFields(ev,actorId,v);const photo=typeof v.photo==='string'&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v.photo)&&v.photo.length<100000?v.photo:'';
  ev.dishes.push({id:uid(),...fields,photo,proposedBy:actorId,votes:[],selected:false,pendingRecipe:null,aiBudget:null,aiSuggestions:{ingredients:null,budget:null,steps:null},version:1,shoppingStarted:false,orderCommitted:false,ownerAssignedByHost:false});logAction(ev,actor,`Ordered ${fields.name}`);
 }
 else if(type==='editOrder'){
  const d=dFind(ev,v.id);assert(d,'Order not found');assert(host||d.proposedBy===actorId,'Only the requester or organizer can edit this order');
  if(orderLocked(ev,d))orderError('ORDER_LOCKED','This order is already confirmed, in shopping or awaiting approval. Use an approved change request.');
  Object.assign(d,orderFields(ev,actorId,v,d));logAction(ev,actor,`Updated order: ${d.name}`);
 }
 else if(type==='setCookingAbility'){
  const d=dFind(ev,v.id);assert(d&&d.dishType==='dish','Only dishes have cooking ability');assert(d.ownerId===actorId,'Only the nominated person can confirm cooking ability');
  assert(['can','cannot','unknown'].includes(v.ability),'Invalid cooking ability');d.cookingAbility=v.ability;logAction(ev,actor,`Confirmed cooking ability: ${d.name}`);
 }
 else if(type==='vote'){const d=dFind(ev,v.id);assert(d,'Dish not found');d.votes=d.votes||[];if(d.votes.includes(actorId))d.votes=d.votes.filter(a=>a!==actorId);else d.votes.push(actorId);logAction(ev,actor,`Voted on ${d.name}`);}
  else if(type==='volunteerDish'){
   const d=dFind(ev,v.id);assert(d&&d.dishType==='dish','Only cooking dishes accept volunteers');
   assert(!host,'The organizer can assign tasks directly');
   assert(!d.ownerId,'A person is already assigned');
   const prior=(d.volunteerRequests||[]).find(r=>r.memberId===actorId);
   assert(!prior||prior.status==='withdrawn','Application already submitted or reviewed');
   const note=safeText(v.note||'').trim().slice(0,240);
   assert(note.length>0,'Please include a short application note');
   if(prior){prior.status='pending';prior.note=note;prior.at=nowISO();}
   else d.volunteerRequests.push({memberId:actorId,note,at:nowISO(),status:'pending'});
   logAction(ev,actor,`Applied to cook ${d.name}`);
  }
  else if(type==='withdrawDishVolunteer'){
   const d=dFind(ev,v.id);assert(d,'Dish not found');
   const req=(d.volunteerRequests||[]).find(r=>r.memberId===actorId&&r.status==='pending');
   assert(req,'No pending application to withdraw');
   req.status='withdrawn';logAction(ev,actor,`Withdrew cooking application for ${d.name}`);
  }
  else if(type==='reviewDishVolunteer'){
   const d=dFind(ev,v.id);assert(d&&d.dishType==='dish','Dish not found');
   assert(['approve','reject'].includes(v.decision),'Invalid decision');
   const req=(d.volunteerRequests||[]).find(r=>r.memberId===v.memberId&&r.status==='pending');
   assert(req&&pFind(ev,req.memberId)?.status==='approved','Pending application not found');
   if(v.decision==='approve'){
    assert(!d.ownerId,'Dish already assigned');
    d.ownerId=req.memberId;d.ownerAssignedByHost=true;d.taskStatus='accepted';d.cookingAbility='can';
    for(const r of d.volunteerRequests){if(r.status==='pending')r.status=r.memberId===req.memberId?'approved':'rejected';}
   }else req.status='rejected';
   logAction(ev,actor,`${v.decision==='approve'?'Approved':'Rejected'} cooking application for ${d.name}`);
  }
 else if(type==='selectDish'){const d=dFind(ev,v.id);assert(d,'Dish not found');d.selected=!!v.selected;if(d.selected)d.orderCommitted=true;logAction(ev,actor,`Updated menu: ${d.name}`);}
 else if(type==='claimDish'){const d=dFind(ev,v.id);assert(d&&d.selected,'Dish unavailable');assert(!d.ownerId||d.ownerId===actorId,'Already assigned');if(d.ownerId!==actorId)d.cookingAbility='unknown';d.ownerId=actorId;d.taskStatus='accepted';logAction(ev,actor,`Claimed ${d.name}`);}
 else if(type==='assignDish'){const d=dFind(ev,v.id);assert(d,'Dish unavailable');assert(!v.ownerId||pFind(ev,v.ownerId)?.status==='approved','Invalid assignee');if(d.ownerId!==(v.ownerId||null))d.cookingAbility='unknown';d.ownerAssignedByHost=true;d.ownerId=v.ownerId||null;d.taskStatus=d.ownerId?'pending':'open';for(const r of d.volunteerRequests||[])if(r.status==='pending'||r.status==='approved')r.status=d.ownerId&&r.memberId===d.ownerId?'approved':'rejected';logAction(ev,actor,`Assigned ${d.name}`);}
 else if(type==='dishTask'){const d=dFind(ev,v.id);assert(d&&d.ownerId===actorId,'Not your task');assert(['accepted','declined','done'].includes(v.status),'Invalid state');d.taskStatus=v.status;if(v.status==='declined'){d.ownerId=null;d.cookingAbility='unknown';for(const r of d.volunteerRequests||[])if(r.memberId===actorId&&r.status==='approved')r.status='withdrawn';}logAction(ev,actor,`Updated task ${d.name}`);}
 else if(type==='editRecipe'){const d=dFind(ev,v.id);assert(d,'Dish missing');assert(host||d.ownerId===actorId,'Not allowed to edit this item');d.pendingRecipe=recipeFields(d,v);d.orderCommitted=true;logAction(ev,actor,`Proposed recipe change: ${d.name}`);}
 else if(type==='approveRecipe'){const d=dFind(ev,v.id);assert(d&&d.pendingRecipe,'No recipe change');Object.assign(d,recipeFields(d,d.pendingRecipe));d.pendingRecipe=null;logAction(ev,actor,`Approved recipe: ${d.name}`);}
 else if(type==='setPantry'){const name=safeText(v.name).trim();assert(name,'Ingredient required');const item={id:v.id||uid(),name,qty:Math.max(0,Number(v.qty)||0),unit:safeText(v.unit)||'g',charged:!!v.charged,price:MONEY(v.price)};ev.pantry=ev.pantry.filter(a=>a.id!==item.id);ev.pantry.push(item);logAction(ev,actor,`Added host-provided ${name}`);}
 else if(type==='removePantry'){ev.pantry=ev.pantry.filter(p=>p.id!==v.id);logAction(ev,actor,'Removed supplied ingredient');}
 else if(type==='makeShopping'){generateShopping(ev);logAction(ev,actor,'Updated grouped shopping list');}
 else if(type==='removeShopping'){const s=ev.shopping.find(x=>x.id===v.id);assert(s&&s.status!=='bought'&&s.obsolete,'Only obsolete unpurchased items can be removed');ev.shopping=ev.shopping.filter(x=>x.id!==v.id);logAction(ev,actor,'Removed reviewed obsolete shopping item');}
 else if(type==='editShopping'){const s=ev.shopping.find(x=>x.id===v.id);assert(s,'Shopping item missing');assert(host||!s.assigneeId||s.assigneeId===actorId,'Not allowed');if(v.note!==undefined)s.note=safeText(v.note);if(v.store!==undefined){s.store=safeText(v.store).trim().slice(0,90);s.storeManual=true;}if(v.estimate!==undefined){s.estimate=MONEY(v.estimate);s.estimateEdited=true;}if(v.assigneeId!==undefined){assert(host||v.assigneeId===actorId,'Only host can reassign');assert(!v.assigneeId||pFind(ev,v.assigneeId)?.status==='approved','Invalid assignee');s.assigneeId=v.assigneeId||null;}logAction(ev,actor,`Updated shopping: ${s.name}`);}
 else if(type==='assignStore'){const store=safeText(v.store);assert(host,'Only the organizer can assign stores');assert(!v.assigneeId||pFind(ev,v.assigneeId)?.status==='approved','Invalid assignee');ev.shopping.filter(x=>(x.store||'')===store&&x.status!=='bought'&&!x.obsolete).forEach(x=>x.assigneeId=v.assigneeId||null);logAction(ev,actor,`Assigned store ${store||'Unassigned'}`);}
 else if(type==='buyItem'){const s=ev.shopping.find(x=>x.id===v.id);assert(s,'Shopping item missing');assert(!s.obsolete,'Review changed shopping requirements before buying this item');assert(host||!s.assigneeId||s.assigneeId===actorId,'Not your shopping item');s.status='bought';s.actual=MONEY(v.actual);s.payerId=v.payerId||actorId;s.assigneeId=s.assigneeId||actorId;assert(pFind(ev,s.payerId)?.status==='approved','Invalid payer');logAction(ev,actor,`Bought ${s.name}`);}
 else if(type==='undoBuy'){const s=ev.shopping.find(x=>x.id===v.id);assert(s&&(host||s.assigneeId===actorId),'Not permitted');s.status='todo';s.actual=0;s.payerId=null;logAction(ev,actor,`Reopened ${s.name}`);}
 else if(type==='addExpense'){assert(host,'Only host can add miscellaneous expenses');assert(pFind(ev,v.payerId)?.status==='approved','Select an approved payer');ev.expenses.push({id:uid(),title:safeText(v.title),amount:MONEY(v.amount),payerId:v.payerId});logAction(ev,actor,'Added shared expense');}
 else if(type==='deleteExpense'){assert(host,'Only host');ev.expenses=ev.expenses.filter(x=>x.id!==v.id);logAction(ev,actor,'Removed expense');}
 else if(type==='setSettlement'){assert(['aa','host','custom'].includes(v.mode),'Invalid settlement');ev.settlementMode=v.mode;logAction(ev,actor,'Changed settlement rule');}
 else if(type==='setCustomShares'){ev.customShares={};for(const [k,val]of Object.entries(v.shares||{}))if(pFind(ev,k))ev.customShares[k]=MONEY(val);logAction(ev,actor,'Adjusted custom shares');}
 else if(type==='setSchedule'){ev.datetime=safeText(v.datetime);logAction(ev,actor,'Updated meal time');}
 else throw new Error('Unknown action '+type);
 return ev;
}
export function expenseLedger(ev){ev=normalizeEvent(ev);const arr=[...ev.shopping.filter(s=>s.status==='bought').map(s=>({id:s.id,title:s.name,payerId:s.payerId,amount:MONEY(s.actual)})),...ev.pantry.filter(x=>x.charged).map(x=>({id:x.id,title:'🏠 '+x.name,payerId:ev.hostId,amount:MONEY(x.price)})),...ev.expenses.map(x=>({...x}))];return arr.filter(x=>x.amount>0);}
export function settlement(ev){
 ev=normalizeEvent(ev);
 const active=ev.people.filter(x=>x.status==='approved'),costs=expenseLedger(ev);
 const total=costs.reduce((sum,x)=>sum+MONEY(x.amount),0);
 // A removed member keeps historical payments, but no longer joins AA splitting.
 const ids=new Set(active.map(x=>x.id));
 for(const cost of costs)ids.add(cost.payerId);
 if(ev.settlementMode==='custom')for(const [id,value]of Object.entries(ev.customShares))if(MONEY(value)>0)ids.add(id);
 const members=[...ids].map(id=>ev.people.find(p=>p.id===id)||{id,name:'Former participant ('+String(id)+')',status:'rejected'});
 const paid=Object.fromEntries(members.map(m=>[m.id,0]));
 for(const c of costs)paid[c.payerId]+=MONEY(c.amount);
 const share=Object.fromEntries(members.map(m=>[m.id,0]));
 if(ev.settlementMode==='host')share[ev.hostId]=total;
 else if(ev.settlementMode==='custom')for(const m of members)share[m.id]=MONEY(ev.customShares[m.id]);
 else {let left=total;active.forEach((m,i)=>{const amount=i===active.length-1?left:Math.floor(total/active.length);share[m.id]=amount;left-=amount;});}
 const creditors=members.map(m=>({id:m.id,name:m.name,amount:paid[m.id]-share[m.id]})).filter(m=>m.amount>0);
 const debtors=members.map(m=>({id:m.id,name:m.name,amount:share[m.id]-paid[m.id]})).filter(m=>m.amount>0);
 const transfers=[];for(const d of debtors)for(const c of creditors){const n=Math.min(c.amount,d.amount);if(n>0){transfers.push({from:d.name,to:c.name,amount:n});d.amount-=n;c.amount-=n;}}
 return {members,costs,total,paid,share,transfers,unallocated:total-Object.values(share).reduce((a,b)=>a+b,0)};
}
export function createDemo(){const e=newEvent({title:'周六的多国料理聚餐',hostName:'小李',area:'東京・下北沢',address:'東京都世田谷区（演示地址，不是真实住址）',budget:7000,inviteMode:'open',capacity:4});e.people.push({id:'friend1',token:'demo1',name:'田中',lang:'ja',allergies:'えび',avoid:'',likes:'和食',status:'approved'},{id:'friend2',token:'demo2',name:'Alex',lang:'en',allergies:'',avoid:'pork',likes:'spicy',status:'approved'},{id:'friend3',token:'demo3',name:'小王',lang:'zh',allergies:'',avoid:'',likes:'麻婆豆腐',status:'approved'});const names=['麻婆豆腐','番茄炒蛋','咖喱饭'];for(const name of names){const r=recipeFor(name);e.dishes.push({id:uid(),name,emoji:r.emoji,desc:'',ownerId:name==='麻婆豆腐'?'friend3':null,taskStatus:name==='麻婆豆腐'?'accepted':'open',proposedBy:e.hostId,votes:['friend1','friend2'],selected:true,prep:r.prep,cook:r.cook,ingredients:r.ingredients,pendingRecipe:null});}e.pantry.push({id:uid(),name:'鸡蛋',qty:4,unit:'个',charged:false,price:0});applyAction(e,e.hostId,'makeShopping',{});e.shopping.forEach((x,i)=>{x.store=i%2?'ライフ':'オーケー';x.estimate=120+i*70;x.assigneeId=i%2?'friend2':'friend1';});e.activity=[];return e;}

// Display-only translations. Reviewed text is tied to the exact original so edits
// cannot accidentally retain a stale translation. Never mutates business data.
export function localizedContent(record,field,language){
 const original=String(record?.[field]??'');
 const entry=record?.translations?.[field]?.[language];
 if(entry?.reviewed===true&&entry.original===original&&typeof entry.text==='string'&&entry.text.trim())return {text:entry.text,original,translated:true};
 return {text:original,original,translated:false};
}
export function localizedUnit(unit,language){
 const units={g:['g','g','g'],kg:['kg','kg','kg'],ml:['ml','ml','ml'],L:['L','L','L'],'份':['份','人前','servings'],'个':['个','個','pieces'],'盒':['盒','パック','packs'],'瓶':['瓶','本','bottles'],'袋':['袋','袋','bags']};
 return units[unit]?.[{zh:0,ja:1,en:2}[language]??0]??String(unit||'');
}


// Replaceable, deterministic provider: no model request and no hidden writes.
export const RULE_ASSISTANT_PROVIDER='rules-v1';
export function collaborationAdvice(input){
 const ev=normalizeEvent(input),plan=materialPlan(ev),selected=ev.dishes.filter(d=>d.selected),people=ev.people.filter(p=>p.status==='approved'),warnings=[];
 const add=(code,data={})=>warnings.push({code,...data});
 const spent=expenseLedger(ev).reduce((n,s)=>n+MONEY(s.amount),0);
 if(ev.budget>0&&spent+plan.knownTotal>ev.budget)add('overBudget',{amount:spent+plan.knownTotal,budget:ev.budget});
 if(plan.total==null)add('missingBudget');
 const loads=new Map(people.map(p=>[p.id,selected.filter(d=>d.ownerId===p.id&&d.taskStatus!=='done').length]));
 const proposals=[];
 for(const d of selected){
  if(!d.ownerId||d.taskStatus==='declined'){
   add('unassigned',{dishId:d.id});const candidate=[...loads].sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0]))[0];
   if(candidate){proposals.push({dishId:d.id,ownerId:candidate[0],expectedVersion:d.version});loads.set(candidate[0],candidate[1]+1);}
  }
  if(d.dishType==='dish')add('equipment',{dishId:d.id}); // equipment is not tracked: never invent confirmation
  if(d.dishType==='dish'&&Number(d.servings)>0&&Number(d.servings)!==people.length)add('servings',{dishId:d.id,from:Number(d.servings),to:people.length});
 }
 for(const p of people){const jobs=selected.filter(d=>d.ownerId===p.id&&d.taskStatus!=='done');if(jobs.length>2)add('overloaded',{personId:p.id,count:jobs.length});if(jobs.length>1)add('timeConflict',{personId:p.id,count:jobs.length});}
 for(const row of plan.rows.filter(r=>r.remaining>0)){
  const shoppers=ev.shopping.filter(s=>!s.obsolete&&s.status!=='bought'&&s.sources.some(a=>a.dishId===row.dishId&&a.ingredientId===row.ingredientId));
  if(!shoppers.length||shoppers.some(s=>!s.assigneeId))add('unclaimed',{dishId:row.dishId,ingredientId:row.ingredientId});
 }
 // Exact keyword hints only. Missing matches are NOT a safety determination.
 const food=selected.flatMap(d=>[d.name,...d.ingredients.map(i=>i.name)]).join(' ').toLowerCase();
 const aliases=[['花生','ピーナッツ','peanut'],['鸡蛋','卵','egg'],['牛奶','乳','milk'],['小麦','面粉','wheat'],['虾','えび','shrimp'],['猪肉','豚肉','pork']];
 for(const p of people){const limits=(String(p.allergies||'')+' '+String(p.avoid||'')).toLowerCase();if(limits.trim()){add('dietReview');if(aliases.some(group=>group.some(w=>limits.includes(w))&&group.some(w=>food.includes(w))))add('dietConflict');}}
 if(shoppingNeedsUpdate(ev))add('stale');
 return {provider:RULE_ASSISTANT_PROVIDER,modelConnected:false,baseRevision:ev.rev,participantCount:people.length,warnings,proposals,materials:plan.rows.map(r=>({dishId:r.dishId,ingredientId:r.ingredientId,name:r.name,quantity:r.remaining,unit:r.unit})),safetyGuaranteed:false};
}

// Provider contract: generate(event) returns advisory data only. A future model
// adapter belongs on the server and must preserve review-before-write semantics.
export const ruleAssistantProvider=Object.freeze({id:RULE_ASSISTANT_PROVIDER,generate:collaborationAdvice});

// Eligibility for text translation, never a language detector or business-field converter.
export function isTranslationCandidate(value){
 const text=typeof value==='string'?value.trim():'';
 if(!text||!/[\p{L}]/u.test(text))return false;
 const tokens=text.toLowerCase().split(/[\s,、/|]+/).filter(Boolean);
 if(tokens.every(x=>['ja','zh','en','日本語','中文','english','g','kg','ml','l'].includes(x)))return false;
 return !/^[\d\s.,¥￥$€%:+/-]+(?:kg|g|ml|l|円|人|份)?$/i.test(text);
}
