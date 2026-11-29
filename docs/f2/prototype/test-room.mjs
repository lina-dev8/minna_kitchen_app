import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
const ctx=createContext({URLSearchParams,Date,Intl});
for(const f of ['model.js','enrollment-model.js','room-model.js'])runInContext(readFileSync(new URL(f,import.meta.url),'utf8'),ctx);
const R=ctx.MinnaRoomModel,M=ctx.MinnaPrototypeModel;let n=0;
const ok=x=>{assert.ok(x);n++};
const f=R.facts();ok(R.summary(f).selected===2);ok(R.summary(f).remaining===2);ok(R.summary(f).bought===1);ok(R.summary(R.facts(true)).remaining===0);
for(const host of [true,false]){const reminders=R.reminders(f,host);ok(new Set(reminders.map(x=>x.code)).size===reminders.length);ok(reminders.every(x=>R.tabs[x.tab]));ok(R.reminders(f,host,true).length===0);}
ok(!R.reminders(f,false).some(x=>x.code==='tasks'));ok(R.reminders(f,true).some(x=>x.code==='tasks'));ok(R.reminders(R.facts(true),false)[0].code==='menu');
const store=ctx.MinnaEnrollmentModel.createStore(M.events);const host={role:'host'},self={role:'participant',id:'self'};ok(store.summary('sample-01',self)===null);ok(store.summary('sample-01',host).approved===2);
store.submit('sample-01',{sampleName:'匿名の参加者',allergy:'no',sampleConsent:'on',privacyConsent:'on'});ok(store.summary('sample-01',host).approved===2);store.decision('sample-01','self','approved',host,1);ok(store.summary('sample-01',self).approved===3);ok(Object.keys(store.summary('sample-01',self)).length===1);
for(const tab of Object.keys(R.tabs)){const s=M.parse('?page=room&activity=sample-01&viewer=host&roomTab='+tab+'&roomState=ended&roomView=participant');ok((M.parse(M.serialize(s)).roomTab||'overview')===tab);ok(M.parse(M.serialize(s)).roomState==='ended');ok(M.parse(M.serialize(s)).roomView==='participant');}
console.log(`PASS: ${n} F2-9 room-model assertions. Anonymous fixtures; not real API or browser verification.`);
