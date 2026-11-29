// Explicit live check: synthetic anonymous facts only; no raw provider failures.
import './load-env.mjs';
import {mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {newEvent,applyAction} from './logic.js';
import {assistantContext} from './assistant-context.js';
import * as adapter from './translation.js';
const language=process.argv[2]||'ja';
let provider,httpStatus=null,stage='runtime';const started=Date.now();
try{
 if(!['ja','zh','en'].includes(language))throw Object.assign(Error(),{code:'ASSISTANT_INVALID_LANGUAGE'});
 stage='synthetic_context';
 const ev=newEvent({hostName:'Local synthetic check',capacity:2,budget:100});
 applyAction(ev,ev.hostId,'addDish',{name:'Local sample',dishType:'dish',servings:2,ingredients:[{name:'猪肉',qty:500,unit:'g',manualBudget:500}]});
 applyAction(ev,ev.hostId,'selectDish',{id:ev.dishes[0].id,selected:true});const context=assistantContext(ev);
 stage='provider_setup';
 provider=adapter.createTranslationService({env:process.env,file:join(mkdtempSync(join(tmpdir(),'minna-e2-check-')),'cache.json'),fetcher:async(...args)=>{const r=await fetch(...args);httpStatus=r.status;return r;}});
 console.log(JSON.stringify({adapter:adapter.AI_ADAPTER_VERSION||'legacy',node:process.versions.node,model:provider.model,configured:provider.ready,supportsAnalyze:typeof provider.analyze==='function',timeoutMs:60000,scope:'synthetic anonymous facts; not a browser acceptance'}));
 stage='provider_api';
 if(typeof provider.analyze!=='function'||typeof adapter.safeAiFailure!=='function')throw Object.assign(Error(),{code:'ASSISTANT_ADAPTER_MISMATCH'});
 const result=await provider.analyze({eventId:'isolated-live-assistant-check',facts:context.facts,target:language,userKey:'local-check'});
 console.log(JSON.stringify({httpStatus,stage:'analyzed',language,status:result.status,model:result.model,elapsedMs:Date.now()-started,sourceHash:result.sourceHash,explanations:result.explanations,suggestions:result.suggestions}));
}catch(e){
 const info=typeof adapter.safeAiFailure==='function'?adapter.safeAiFailure(e,{...(e.diagnostics||{}),stage:e.diagnostics?.stage||stage,httpStatus:e.diagnostics?.httpStatus??httpStatus,elapsedMs:Date.now()-started,errorName:e.diagnostics?.errorName,validationReason:e.diagnostics?.validationReason}):{code:'ASSISTANT_ADAPTER_MISMATCH',diagnostics:{stage:'provider_api',httpStatus,elapsedMs:Date.now()-started}};
 console.log(JSON.stringify({language:['ja','zh','en'].includes(language)?language:'invalid',status:'not-passed',code:info.code,...info.diagnostics}));process.exitCode=1;
}
if(provider?.stats)console.log(JSON.stringify({usage:provider.stats()}));
