import assert from 'node:assert/strict';
import {newEvent,applyAction} from './logic.js';
import {assistantContext,assistantOutputContract,validateAssistantResponse} from './assistant-context.js';
import {createTranslationService,safeAiFailure} from './translation.js';
const event=newEvent({capacity:2,budget:100});
applyAction(event,event.hostId,'addDish',{name:'Synthetic check',dishType:'dish',servings:2,ingredients:[{name:'Synthetic ingredient',qty:500,unit:'g',manualBudget:500}]});applyAction(event,event.hostId,'selectDish',{id:event.dishes[0].id,selected:true});
const facts=assistantContext(event).facts,before=JSON.stringify(facts),contract=assistantOutputContract(facts);
assert.equal(facts.shopping.length,0);assert.equal(facts.requirements[0].alias,'M1');assert.equal(facts.requirements[0].dishAlias,'D1');
assert.ok(contract.allowedSuggestions.length);assert.ok(contract.allowedSuggestions.every(s=>s.targetAlias==='D1'&&!s.kind.includes('Shopping')));
const suggestion={kind:'reviewIngredients',targetAlias:'D1',ownerAlias:'',ruleCode:'unclaimed',reason:'食材の確認が必要です。',uncertainty:'買い物リストを確認してください。'};
const result=s=>({explanations:[],suggestions:[s]});
for(const tuple of contract.allowedSuggestions)assert.doesNotThrow(()=>validateAssistantResponse(result({...tuple,reason:suggestion.reason,uncertainty:suggestion.uncertainty}),facts));
assert.equal(JSON.stringify(facts),before);
// Reconstructed class of the reported failure, NOT the unseen actual model response.
for(const [kind,targetAlias,expectedType]of [['reviewIngredients','M1','dish'],['reviewShopping','D1','shopping'],['assignShopping','S1','shopping']]){
 assert.throws(()=>validateAssistantResponse(result({...suggestion,kind,targetAlias}),facts),e=>{assert.equal(e.validationReason,'target_not_found');assert.equal(e.validationField,'targetAlias');assert.equal(e.targetAlias,targetAlias);assert.equal(e.expectedTargetType,expectedType);assert.equal(e.suggestionIndex,0);return true;});
}
const other=structuredClone(facts);other.menu.push({...other.menu[0],alias:'D2'});
assert.throws(()=>validateAssistantResponse(result({...suggestion,kind:'assignDish',targetAlias:'D2',ownerAlias:'P1',ruleCode:'unassigned'}),other),e=>e.validationReason==='basis_not_applicable'&&e.validationField==='ruleCode');
const completed=structuredClone(facts);completed.menu[0].status='done';assert.throws(()=>validateAssistantResponse(result(suggestion),completed),e=>e.validationReason==='target_completed');
const missing={...suggestion};delete missing.ownerAlias;assert.throws(()=>validateAssistantResponse(result(missing),facts),/INVALID_OUTPUT/);
assert.throws(()=>validateAssistantResponse(result({...suggestion,basis:'unclaimed'}),facts),/INVALID_OUTPUT/);
assert.equal(contract.outputSchema.additionalProperties,false);assert.deepEqual([...contract.outputSchema.properties.suggestions.items.required].sort(),['kind','ownerAlias','reason','ruleCode','targetAlias','uncertainty'].sort());
const env={CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'private-fixture'},storage=()=>({read:()=>null,write(){}});
const args={eventId:'synthetic',facts,target:'ja',userKey:'fixture'};let requestBody;
const modelObject={explanations:[{ruleCode:'unclaimed',text:'食材の確認が必要です。'}],suggestions:[suggestion]};
const provider=(body)=>createTranslationService({env,storage:storage(),fetcher:async(_u,o)=>{requestBody=JSON.parse(o.body);return {ok:true,status:200,text:async()=>JSON.stringify(body)}}});
// Both documented response transport shapes still pass the same schema validator.
assert.equal((await provider({success:true,result:{response:modelObject}}).analyze(args)).status,'analyzed');
assert.deepEqual(requestBody.response_format,{type:'json_object'});assert.equal(requestBody.max_completion_tokens,2200);
const sent=JSON.parse(requestBody.messages[1].content);assert.deepEqual(sent.allowedSuggestions,contract.allowedSuggestions);assert.deepEqual(sent.outputSchema,contract.outputSchema);assert.ok(requestBody.messages[0].content.includes('NEVER an ingredient M'));
assert.equal((await provider({result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify(modelObject)}}]}}).analyze(args)).status,'analyzed');
await assert.rejects(provider({result:{response:result({...suggestion,targetAlias:'M1'})}}).analyze(args),e=>{assert.equal(e.diagnostics.stage,'model_schema');const d=safeAiFailure(e,e.diagnostics).diagnostics;assert.equal(d.validationReason,'target_not_found');assert.equal(d.targetAlias,'M1');assert.equal(d.validationField,'targetAlias');assert.equal(d.expectedTargetType,'dish');return true;});
await assert.rejects(provider({result:{choices:[{finish_reason:'length',message:{content:JSON.stringify(modelObject)}}],usage:{completion_tokens:2200,completion_tokens_details:{reasoning_tokens:1400}}}}).analyze(args),e=>e.code==='ASSISTANT_OUTPUT_TRUNCATED'&&e.diagnostics.finishReason==='length'&&e.diagnostics.completionTokens===2200&&e.diagnostics.reasoningTokens===1400);
await assert.rejects(provider({result:{response:'{"explanations":'}}).analyze(args),e=>e.code==='ASSISTANT_NON_JSON_OUTPUT'&&e.diagnostics.stage==='model_json');
await assert.rejects(provider({result:{response:result(missing)}}).analyze(args),e=>e.code==='ASSISTANT_INVALID_OUTPUT');
console.log('✅ E2 contract: reconstructed target/basis failures, field diagnostics, real-source candidate tuples, required schema, JSON mode/object+text envelopes and truncation remain strictly validated (mocks, not live response evidence).');
