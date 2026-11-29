// Explicit live check: uses only a non-sensitive sample and temporary cache.
// Never prints credentials, account IDs, raw responses, cookies or headers.
import './load-env.mjs';
import {createTranslationService} from './translation.js';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const folder=mkdtempSync(join(tmpdir(),'minna-translation-check-'));
let httpStatus=null;
const service=createTranslationService({env:process.env,file:join(folder,'translations.json'),fetcher:async(...args)=>{const r=await fetch(...args);httpStatus=r.status;return r;}});
console.log(JSON.stringify({model:service.model,configured:service.ready}));
for(const target of ['ja','en']){
 try{const r=await service.translate({eventId:'isolated-check',text:'今晚一起包饺子吧！',target,userKey:'local-check'});console.log(JSON.stringify({httpStatus,target,status:r.status,text:r.text,sourceLanguage:r.sourceLanguage,model:r.model,sourceHash:r.sourceHash}));}
 catch(e){console.log(JSON.stringify({httpStatus,target,status:'not-passed',code:e.code||'FAILED'}));process.exitCode=1;break;}
}
console.log(JSON.stringify({usage:service.stats()}));
