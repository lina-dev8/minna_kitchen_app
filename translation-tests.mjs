import assert from 'node:assert/strict';
import {createTranslationService,translationTarget,textHash} from './translation.js';
const env={CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'fixture-not-real',AI_MODEL:'@cf/qwen/qwen3.8-27b'};
const storage=()=>{let value;return {read:()=>value,write:x=>{value=structuredClone(x)}}};
let calls=0,payloads=[];
const fetcher=async(url,o)=>{calls++;payloads.push(JSON.parse(o.body));const target=JSON.parse(payloads.at(-1).messages[1].content).targetLanguage;return {ok:true,text:async()=>JSON.stringify({success:true,result:{choices:[{message:{content:JSON.stringify({sourceLanguage:'zh',translation:target==='ja'?'今夜、一緒に餃子を作りましょう！':"Let’s make dumplings tonight!"})}}]}})}};
const disk=storage(),service=createTranslationService({env,file:'unused',storage:disk,fetcher});
const req={eventId:'private-a',text:'今晚一起包饺子吧！',target:'ja',userKey:'account-a'};
const ja=await service.translate(req);assert.equal(ja.sourceLanguage,'zh');assert.match(ja.text,/餃子/);assert.equal(ja.sourceHash,textHash(req.text));assert.equal(ja.status,'translated');assert.equal(ja.model,env.AI_MODEL);
assert.equal((await service.translate({...req,userKey:'account-b'})).cached,true);assert.equal(calls,1);
assert.match((await service.translate({...req,target:'en'})).text,/dumplings/);assert.equal(calls,2);
await service.translate({...req,text:'新的料理名称'});assert.equal(calls,3);
const restarted=createTranslationService({env,storage:disk,fetcher});assert.equal((await restarted.translate(req)).cached,true);assert.equal(calls,3);
const dedup=createTranslationService({env,storage:storage(),fetcher});await Promise.all([dedup.translate(req),dedup.translate({...req,userKey:'b'})]);assert.equal(calls,4);
assert.equal(payloads[0].messages[0].role,'system');assert.equal(JSON.parse(payloads[0].messages[1].content).text,req.text);
for(const output of [{response:'not-json'},{response:'```json\n{}\n```'},{response:JSON.stringify({sourceLanguage:'zh',translation:'<script>alert(1)</script>'})},{response:JSON.stringify({sourceLanguage:'zh',translation:'hi',ownerId:'evil'})},{choices:[{message:{content:null}}]}]){
 const bad=createTranslationService({env,storage:storage(),fetcher:async()=>({ok:true,text:async()=>JSON.stringify({success:true,result:output})})});await assert.rejects(bad.translate(req),/TRANSLATION_INVALID_OUTPUT/);
}
for(const status of [429,402,500]){const bad=createTranslationService({env,storage:storage(),fetcher:async()=>({ok:false,status})});await assert.rejects(bad.translate(req),e=>e.status===(status===500?503:429));assert.equal(bad.stats().calls,1);assert.equal(bad.stats().failures,1);}
const timeout=createTranslationService({env,storage:storage(),fetcher:async()=>{throw Object.assign(Error('private-provider-error'),{name:'TimeoutError'})}});await assert.rejects(timeout.translate(req),/TRANSLATION_TIMEOUT/);
const capped=createTranslationService({env:{...env,AI_TRANSLATION_DAILY_LIMIT:'1'},storage:storage(),fetcher});await capped.translate(req);await assert.rejects(capped.translate({...req,text:'different'}),/TRANSLATION_DAILY_LIMIT/);assert.equal((await capped.translate(req)).cached,true);
const rate=createTranslationService({env,storage:storage(),fetcher});for(let i=0;i<20;i++)await rate.translate({...req,text:'内容'+i});await assert.rejects(rate.translate({...req,text:'内容21'}),/TRANSLATION_RATE_LIMIT/);
await assert.rejects(service.translate({...req,text:'a'.repeat(1201)}),/INVALID_TRANSLATION/);
const privateEvent={id:'e',title:'活动',description:'hello',address:'PRIVATE_HOME_ADDRESS',dishes:[{id:'d',name:'菜名',steps:'做法'}],shopping:[{id:'s',note:'请买两袋'}]};
assert.equal(translationTarget(privateEvent,'shopping','s','note'),'请买两袋');assert.equal(translationTarget(privateEvent,'task','d','steps'),'做法');
for(const field of ['address','budget','hostToken','ownerId'])assert.throws(()=>translationTarget(privateEvent,'event',null,field),/INVALID_TRANSLATION_FIELD/);
for(const sensitive of ['hello PRIVATE_HOME_ADDRESS','mail me at test@example.invalid','Bearer secret'])assert.throws(()=>translationTarget({...privateEvent,title:sensitive},'event',null,'title'),/SENSITIVE/);
assert.equal(privateEvent.dishes[0].name,'菜名');assert.equal(privateEvent.shopping[0].note,'请买两袋');
console.log('✅ E1 mocked Provider: zh→ja/en, source hashes, persistent cache/dedup, invalid output, quotas/rate/timeout, sensitive-field rejection and no business mutations passed. NOT real Cloudflare proof.');
const e1Cooldown=createTranslationService({env,storage:storage(),fetcher:async()=>({ok:false,status:429})});await assert.rejects(e1Cooldown.translate(req),/PROVIDER_LIMIT/);await assert.rejects(e1Cooldown.translate({...req,text:'retry'}),/COOLDOWN/);assert.equal(e1Cooldown.stats().calls,1);
const e1StorageFailure=createTranslationService({env,storage:{read:()=>null,write(){throw Error('disk error')}},fetcher});await assert.rejects(e1StorageFailure.translate(req),/STORAGE_FAILED/);
// Audit stage 3: don't spend inference quota on numbers, units or language codes.
const a3Skipped=createTranslationService({env:{},storage:storage(),fetcher:async()=>{throw Error('must not call')}});
for(const text of ['1','123.45','ja','zh / en','ja,zh,en','kg','500 g','🍲']){const result=await a3Skipped.translate({...req,text});assert.equal(result.status,'original');assert.equal(result.text,text);assert.equal(result.model,null);assert.equal(a3Skipped.stats().calls,0);}
assert.throws(()=>translationTarget(privateEvent,'constructor','x','name'),/INVALID_TRANSLATION_FIELD/);
const a3Disk=storage(),a3CacheService=createTranslationService({env,storage:a3Disk,fetcher});await a3CacheService.translate(req);const a3Data=a3Disk.read();a3Data.cache[Object.keys(a3Data.cache)[0]].sourceHash='invalid';a3Disk.write(a3Data);const a3PriorCalls=calls;const a3CacheRestart=createTranslationService({env,storage:a3Disk,fetcher});assert.equal((await a3CacheRestart.translate(req)).cached,false);assert.equal(calls,a3PriorCalls+1);
console.log('✅ Audit stage 3 Provider: numeric/unit/language-code skips consume no calls; invalid cached hashes and prototype field requests are rejected.');
