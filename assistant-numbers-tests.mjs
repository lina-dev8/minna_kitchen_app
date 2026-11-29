import assert from 'node:assert/strict';
import {newEvent,applyAction} from './logic.js';
import {assistantContext,validateAssistantResponse,assistantView,assistantOutputContract} from './assistant-context.js';
import {numericFactsForRule,validateNarrativeNumbers} from './assistant-numbers.js';
import {createTranslationService} from './translation.js';
const ev=newEvent({budget:100,capacity:2});applyAction(ev,ev.hostId,'addDish',{name:'Synthetic dish',servings:2,ingredients:[{name:'Synthetic material',qty:500,unit:'g',manualBudget:500}]});applyAction(ev,ev.hostId,'selectDish',{id:ev.dishes[0].id,selected:true});const context=assistantContext(ev),facts=context.facts,before=JSON.stringify(ev);
const output=text=>({explanations:[{ruleCode:'servings',text}],suggestions:[]});
for(const text of ['参加人数は1人です。','1人ですが2人分のレシピです。','参加者は１人ですが、料理は２人分です。','参加人数は一人、レシピは二人分です。','総予算は100円です。','総予算は百円です。','実支出は0円、待購入見積もりは500円です。','M1の不足量は500gです。','M1の不足量は0.5kgです。']){assert.doesNotThrow(()=>validateAssistantResponse(output(text),facts),text);assert.equal(validateAssistantResponse(output(text),facts).explanations[0].text,text);}
for(const text of ['総予算は999円です。','参加人数は2人です。','参加費は100円です。','豚肉は100円です。','M1の不足量は600gです。','M1の不足量は500mlです。','There are five people.'])assert.throws(()=>validateAssistantResponse(output(text),facts),e=>e.validationReason==='explanation_numeric_literal',text);
for(const text of ['円形の配置を一緒に確認してください。','一人ひとりの希望を確認してください。','調理を円滑に進めましょう。','一旦、相談してください。'])assert.doesNotThrow(()=>validateAssistantResponse(output(text),facts));
for(const text of ['1. 担当を確認\n2. 材料を確認','１．担当を確認\n２．材料を確認','2. 担当を確認','一、担当を確認\n二、材料を確認'])assert.doesNotThrow(()=>validateAssistantResponse(output(text),facts));
assert.equal(validateNarrativeNumbers('3. 担当を確認',facts,{ruleCode:'servings',itemIndex:2}).ok,true);
assert.equal(validateNarrativeNumbers('9. 担当を確認',facts,{ruleCode:'servings',itemIndex:2}).reason,'invalid_step_index');assert.equal(validateNarrativeNumbers('1. 担当を確認\n3. 材料を確認',facts,{ruleCode:'servings'}).reason,'invalid_step_index');
const ambiguous=structuredClone(facts);ambiguous.menu.push({...ambiguous.menu[0],alias:'D2',servings:4});ambiguous.rules.push({code:'servings',targetAlias:'D2',from:4,to:1});
assert.equal(validateNarrativeNumbers('レシピは2人分です。',ambiguous,{ruleCode:'servings'}).reason,'ambiguous_fact');assert.equal(validateNarrativeNumbers('D1のレシピは2人分です。',ambiguous,{ruleCode:'servings'}).ok,true);assert.equal(validateNarrativeNumbers('D2のレシピは2人分です。',ambiguous,{ruleCode:'servings'}).reason,'fact_mismatch');
const missing=structuredClone(facts);missing.remainingForecast=null;assert.equal(validateNarrativeNumbers('待購入見積もりは0円です。',missing,{ruleCode:'servings'}).reason,'unavailable_fact');
for(const language of ['ja','zh','en']){const contract=assistantOutputContract(facts,language);for(const [code,refs]of Object.entries(contract.numericReferencesByRule))for(const r of refs)assert.equal(validateNarrativeNumbers(r.citation,facts,{ruleCode:code}).ok,true,language+': '+r.citation);}
const checked=validateAssistantResponse(output('参加人数は1人、料理は2人分です。'),facts),view=assistantView({...checked,targetLanguage:'ja'},context);assert.equal(view.explanations[0].text,checked.explanations[0].text);assert.ok(view.explanations[0].factBasis.some(f=>f.role==='participants'&&f.value===1));assert.ok(view.explanations[0].factBasis.some(f=>f.role==='recipeServings'&&f.value===2));assert.equal(JSON.stringify(ev),before);
const env={CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'fixture-not-real'};let writes=[],calls=0;
const make=value=>createTranslationService({env,storage:{read:()=>null,write:x=>writes.push(structuredClone(x))},fetcher:async()=>{calls++;return {ok:true,status:200,text:async()=>JSON.stringify({result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify(value)}}]}})}}});
assert.equal((await make(output('参加人数は1人、料理は2人分です。')).analyze({eventId:ev.id,facts,target:'ja',userKey:'fixture'})).status,'analyzed');
const mixed={explanations:[{ruleCode:'servings',text:'参加人数は1人です。'},{ruleCode:'servings',text:'参加人数は99人です。'}],suggestions:[]};const prior=calls;await assert.rejects(make(mixed).analyze({eventId:ev.id,facts,target:'ja',userKey:'fixture'}),e=>e.diagnostics.explanationIndex===1&&e.diagnostics.numericReason==='fact_mismatch');assert.equal(calls,prior+1);assert.equal(writes.at(-1).successes,0);assert.equal(Object.keys(writes.at(-1).cache).length,0);
const suggestion={kind:'assignDish',targetAlias:'D1',ownerAlias:'P1',ruleCode:'unassigned',reason:'担当者を確認してください。',uncertainty:'本人の意向を確認してください。'};
assert.throws(()=>validateAssistantResponse({explanations:[],suggestions:[suggestion,{...suggestion,targetAlias:'D999'}]},facts),/ASSISTANT_INVALID_OUTPUT/);
assert.throws(()=>validateAssistantResponse({explanations:[{ruleCode:'servings',text:42}],suggestions:[]},facts),e=>e.validationReason==='explanation_text_type');
console.log('✅ E2 numeric evidence: role/unit/source-exact facts, illegal fee/price/count rejection, Japanese prose, ordered markers, ambiguous sources, unchanged AI text, no implicit retry and all-or-rule fallback passed with synthetic providers.');
