import assert from 'node:assert/strict';
import {createTranslationService,safeAiFailure} from './translation.js';
const env={CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'fixture-private-token'};
const facts={revision:1,participantCount:1,rules:[{code:'unassigned',targetAlias:'D1'}],menu:[{alias:'D1',ownerAlias:null,status:'open'}],participants:[{alias:'P1'}],shopping:[],requirements:[]};
const output={explanations:[{ruleCode:'unassigned',text:'担当者を確認してください。'}],suggestions:[]};
const request={eventId:'isolated',facts,target:'ja',userKey:'fixture'};
const memory=()=>({read:()=>null,write(){}});
const make=fetcher=>createTranslationService({env,storage:memory(),fetcher});
const response=(content,finish='stop')=>({ok:true,status:200,text:async()=>JSON.stringify({success:true,result:{choices:[{finish_reason:finish,message:{content}}]}})});
async function expectFailure(fetcher,code,stage,httpStatus){const service=make(fetcher);await assert.rejects(service.analyze(request),e=>{assert.equal(e.code,code);assert.equal(e.diagnostics.stage,stage);assert.equal(e.diagnostics.httpStatus,httpStatus);assert.ok(!JSON.stringify(e.diagnostics).includes('PRIVATE_DETAILS'));return true;});assert.equal(service.stats().failures,1);}
// Real DOMException numeric codes reproduce the original FAILED bug, unlike plain Error fixtures.
for(const name of ['TimeoutError','AbortError']){const error=new DOMException('PRIVATE_DETAILS',name);assert.equal(typeof error.code,'number');await expectFailure(async()=>{throw error},'TRANSLATION_TIMEOUT','request',null);}
await expectFailure(async()=>{throw Object.assign(Error('PRIVATE_DETAILS'),{code:23})},'TRANSLATION_NETWORK_FAILED','request',null);
const network=Object.assign(new TypeError('PRIVATE_DETAILS'),{cause:{code:'ENOTFOUND',hostname:'PRIVATE_DETAILS'}});const networkService=make(async()=>{throw network});await assert.rejects(networkService.analyze(request),e=>e.diagnostics.networkCode==='ENOTFOUND'&&!JSON.stringify(e.diagnostics).includes('PRIVATE_DETAILS'));
await expectFailure(async()=>({ok:false,status:401,text(){throw Error('must not read private body')}}),'TRANSLATION_PROVIDER_FAILED','http_response',401);
await expectFailure(async()=>({ok:false,status:429}),'TRANSLATION_PROVIDER_LIMIT','http_response',429);
await expectFailure(async()=>({ok:true,status:200,text:async()=>{throw new DOMException('PRIVATE_DETAILS','TimeoutError')}}),'TRANSLATION_TIMEOUT','response_body',200);
await expectFailure(async()=>({ok:true,status:200,text:async()=>'PRIVATE_DETAILS invalid json'}),'ASSISTANT_RESPONSE_JSON','response_json',200);
await expectFailure(async()=>({ok:true,status:200,text:async()=>JSON.stringify({success:false,errors:[{message:'PRIVATE_DETAILS'}]})}),'ASSISTANT_PROVIDER_ERROR','response_json',200);
await expectFailure(async()=>response(null),'ASSISTANT_RESPONSE_FORMAT','model_envelope',200);
await expectFailure(async()=>response('{"explanations":','length'),'ASSISTANT_OUTPUT_TRUNCATED','model_envelope',200);
await expectFailure(async()=>response('普通の文章だけです。PRIVATE_DETAILS'),'ASSISTANT_NON_JSON_OUTPUT','model_json',200);
await expectFailure(async()=>response(JSON.stringify({...output,execute:'PRIVATE_DETAILS'})),'ASSISTANT_INVALID_OUTPUT','model_schema',200);
const schema=make(async()=>response(JSON.stringify({...output,execute:'PRIVATE_DETAILS'})));await assert.rejects(schema.analyze(request),e=>e.diagnostics.validationReason==='root_shape');
// Accept only a complete fence, then apply all original schema validation.
assert.equal((await make(async()=>response('```json\n'+JSON.stringify(output)+'\n```')).analyze(request)).status,'analyzed');
await expectFailure(async()=>response('前置き\n```json\n'+JSON.stringify(output)+'\n```'),'ASSISTANT_NON_JSON_OUTPUT','model_json',200);
await expectFailure(async()=>response('```json\n'+JSON.stringify({...output,suggestions:[{kind:'deleteMember'}]})+'\n```'),'ASSISTANT_INVALID_OUTPUT','model_schema',200);
const cyclic={};cyclic.self=cyclic;await assert.rejects(make(async()=>{throw Error('never called')}).analyze({...request,facts:cyclic}),e=>e.code==='ASSISTANT_REQUEST_BUILD_FAILED'&&e.diagnostics.stage==='preflight');
const noConfig=createTranslationService({storage:memory(),fetcher:async()=>{throw Error('never')}});await assert.rejects(noConfig.analyze(request),e=>e.code==='TRANSLATION_NOT_CONFIGURED'&&e.diagnostics.stage==='preflight'&&e.diagnostics.httpStatus===null);
let writes=0;const diskFail=createTranslationService({env,storage:{read:()=>null,write(){if(++writes===3)throw Error('PRIVATE_DETAILS')}},fetcher:async()=>response(JSON.stringify(output))});await assert.rejects(diskFail.analyze(request),e=>e.code==='TRANSLATION_STORAGE_FAILED'&&e.diagnostics.stage==='cache_write'&&e.diagnostics.httpStatus===200);
const safe=safeAiFailure({name:'PRIVATE_DETAILS',code:'PRIVATE_DETAILS',message:'PRIVATE_DETAILS',cause:{code:'PRIVATE_DETAILS'}},{stage:'PRIVATE_DETAILS',httpStatus:12345,elapsedMs:Infinity,validationReason:'PRIVATE_DETAILS'});assert.ok(!JSON.stringify(safe).includes('PRIVATE_DETAILS'));assert.equal(safe.diagnostics.stage,'preflight');
console.log('✅ E2 diagnostics: real numeric-code DOMException timeouts/aborts, preflight/network/HTTP/body/JSON/schema/cache stages, strict fenced JSON and redacted errors passed.');
const timeoutRoundtrip=make(async()=>{throw new DOMException('PRIVATE_DETAILS','TimeoutError')});await assert.rejects(timeoutRoundtrip.analyze(request),e=>{const again=safeAiFailure(e,e.diagnostics);assert.equal(again.code,'TRANSLATION_TIMEOUT');assert.equal(again.diagnostics.errorName,'TimeoutError');return true;});
