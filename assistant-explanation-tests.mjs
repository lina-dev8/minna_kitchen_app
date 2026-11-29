import assert from 'node:assert/strict';
import {newEvent,applyAction} from './logic.js';
import {assistantContext,assistantOutputContract,validateAssistantResponse} from './assistant-context.js';
import {createTranslationService,safeAiFailure} from './translation.js';
const ev=newEvent();applyAction(ev,ev.hostId,'addDish',{name:'Local fixture'});applyAction(ev,ev.hostId,'selectDish',{id:ev.dishes[0].id,selected:true});const facts=assistantContext(ev).facts;
const good={ruleCode:'unassigned',text:'調理を円滑に進めるため、担当者を確認してください。'};
const value=e=>({explanations:[good,e],suggestions:[]});
function rejects(entry,reason,field,type){assert.throws(()=>validateAssistantResponse(value(entry),facts),e=>{assert.equal(e.validationReason,reason);assert.equal(e.explanationIndex,1);assert.equal(e.validationSection,'explanations');assert.equal(e.validationField,field);if(type)assert.equal(e.actualType,type);const safe=safeAiFailure(e);assert.equal(safe.diagnostics.explanationIndex,1);assert.equal(safe.diagnostics.validationSection,'explanations');assert.ok(!JSON.stringify(safe).includes('PRIVATE_DIAGNOSTIC_TEXT'));return true;});}
rejects(null,'explanation_item_type','explanations','null');rejects([],'explanation_item_type','explanations','array');rejects('PRIVATE_DIAGNOSTIC_TEXT','explanation_item_type','explanations','string');
rejects({ruleCode:'unassigned'},'explanation_missing_field','text');rejects({text:'説明'},'explanation_missing_field','ruleCode');
rejects({...good,PRIVATE_DIAGNOSTIC_TEXT:'PRIVATE_DIAGNOSTIC_TEXT'},'explanation_extra_field','explanations');
rejects({ruleCode:null,text:'説明'},'explanation_rule_type','ruleCode','null');rejects({ruleCode:'invented_rule',text:'説明'},'explanation_rule_not_found','ruleCode');
for(const [text,type]of [[null,'null'],[123,'number'],[false,'boolean'],[{},'object'],[[],'array']])rejects({ruleCode:'unassigned',text},'explanation_text_type','text',type);
for(const text of ['','  \n\t'])rejects({ruleCode:'unassigned',text},'explanation_empty_text','text','string');
rejects({ruleCode:'unassigned',text:'あ'.repeat(651)},'explanation_text_too_long','text','string');
rejects({ruleCode:'unassigned',text:'D999の担当を確認してください。'},'explanation_unknown_alias','text','string');
for(const text of ['費用は100円です。','料金は千円です。','料金は一万円です。','3人に分けます。'])rejects({ruleCode:'unassigned',text},'explanation_numeric_literal','text','string');
rejects({ruleCode:'unassigned',text:'This task is already completed.'},'explanation_unverified_claim','text','string');
rejects({ruleCode:'unassigned',text:'<script>PRIVATE_DIAGNOSTIC_TEXT</script>'},'explanation_unsafe_format','text','string');
for(const text of ['JPYで確認',good.text,'円満に進めるため担当を確認してください。','円卓の準備担当を確認してください。','担当者未定。要確認。','要','Confirm who will cook.'])assert.doesNotThrow(()=>validateAssistantResponse({explanations:[{ruleCode:'unassigned',text}],suggestions:[]},facts));
// No language classifier exists: English passing does NOT prove Japanese output.
const contract=assistantOutputContract(facts);assert.ok(contract.allowedExplanationRuleCodes.includes('unassigned'));assert.equal(contract.outputSchema.properties.explanations.items.additionalProperties,false);assert.deepEqual(contract.outputSchema.properties.explanations.items.required,['ruleCode','text']);assert.ok(new RegExp(contract.outputSchema.properties.explanations.items.properties.text.pattern).test(good.text));assert.ok(!new RegExp(contract.outputSchema.properties.explanations.items.properties.text.pattern).test('  '));
const env={CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'fixture-not-real'};
const service=output=>createTranslationService({env,storage:{read:()=>null,write(){}},fetcher:async()=>({ok:true,status:200,text:async()=>JSON.stringify({result:{choices:[{finish_reason:'stop',message:{content:JSON.stringify(output)}}],usage:{completion_tokens:870}}})})});
const accepted=await service({explanations:[good],suggestions:[]}).analyze({eventId:ev.id,facts,target:'ja',userKey:'fixture'});assert.equal(accepted.status,'analyzed');assert.equal(accepted.explanations[0].text,good.text);
await assert.rejects(service(value({...good,text:'  '})).analyze({eventId:ev.id,facts,target:'ja',userKey:'fixture'}),e=>{assert.equal(e.diagnostics.stage,'model_schema');assert.equal(e.diagnostics.validationReason,'explanation_empty_text');assert.equal(e.diagnostics.explanationIndex,1);assert.equal(e.diagnostics.textLength,2);assert.equal(e.diagnostics.textTrimmedLength,0);assert.equal(e.diagnostics.finishReason,'stop');assert.equal(e.diagnostics.completionTokens,870);const roundtrip=safeAiFailure(e,e.diagnostics);assert.equal(roundtrip.diagnostics.explanationIndex,1);assert.equal(roundtrip.diagnostics.textTrimmedLength,0);return true;});
console.log('✅ E2 explanations: precise field/type/empty/length/basis/alias/text diagnostics, benign Japanese 円 words, unchanged amount/fact rejection, privacy and provider roundtrip passed (synthetic fixtures, not the unseen real response).');
