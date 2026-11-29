const b2PublishedFixture={description:'Cook together fixture',station:'志木',area:'埼玉',venueType:'publicVenue',cuisineTheme:'和食',languages:['ja','en'],sharedCooking:true,publicationStatus:'published',datetime:'2099-12-31T17:00'};
import * as googleAuthModule from './google-auth.js';
import * as sessionSecurity from './session-security.js';
import assert from 'node:assert/strict';
import {newEvent,applyAction,recipeFor,publicView,settlement} from './logic.js';
const ev=newEvent({hostName:'Host',title:'Test dinner',budget:5000});
const host=ev.hostId;
ev.people.push({id:'guest',token:'superlongtoken',name:'Guest',status:'approved',allergies:'peanuts',avoid:'pork',lang:'en'});
applyAction(ev,'guest','addDish',{name:'麻婆豆腐'});
const d=ev.dishes[0];
applyAction(ev,'guest','vote',{id:d.id});
assert.equal(d.votes.length,1);
applyAction(ev,host,'selectDish',{id:d.id,selected:true});
applyAction(ev,'guest','claimDish',{id:d.id});
assert.equal(d.ownerId,'guest');
applyAction(ev,'guest','editRecipe',{id:d.id,ingredients:[{name:'豆腐',qty:3,unit:'盒'}],prep:10,cook:15,desc:'Less spicy'});
assert.ok(d.pendingRecipe);assert.equal(d.ingredients.length,4);
applyAction(ev,host,'approveRecipe',{id:d.id});
assert.equal(d.ingredients.length,1);
applyAction(ev,host,'setPantry',{name:'豆腐',qty:1,unit:'盒',charged:true,price:200});
applyAction(ev,host,'makeShopping');
assert.equal(ev.shopping[0].qty,2);
applyAction(ev,host,'editShopping',{id:ev.shopping[0].id,store:'Life',estimate:800,assigneeId:'guest'});
applyAction(ev,'guest','buyItem',{id:ev.shopping[0].id,actual:800,payerId:'guest'});
assert.equal(settlement(ev).total,1000);
const p=publicView(ev,ev.people[1]);
assert.ok(!('token' in p.people[0]));assert.equal(p.people[0].allergies,'');assert.equal(p.people[1].allergies,'peanuts');
ev.people.push({id:'pending',token:'notapproved',name:'Pending',status:'pending'});
const pending=publicView(ev,ev.people[2]);assert.equal(pending.shopping.length,0);assert.equal(pending.people.length,1);
console.log('✅ Recipe changes, roles, stock offsets, purchases, settlement, privacy and pending invite checks passed.');

// Batch 1: run the real UI functions with a minimal DOM/storage adapter.
// No browser dependencies, project database or identity tokens are written.
const {readFileSync}=await import('node:fs');
const {createContext,runInContext}=await import('node:vm');
const logic=await import('./logic.js');
const translationModule=await import('./translation.js');
const assistantModule=await import('./assistant-context.js');
const assistantDiagnosticsModule=await import('./assistant-diagnostics.js');
const avatarArt=await import('./avatars.js');
const testCookieSet=new Set(),testBrowserCookies=new WeakMap();
const appSource=readFileSync(new URL('./app.js',import.meta.url),'utf8');
function uiHarness({url='http://localhost:3000/',storage=new Map(),storageError=()=>false,fetcher=async()=>({ok:true})}={}){
 const root={innerHTML:''},toast={textContent:'',classList:{add(){},remove(){}}};
 const alerts=[],copies=[],opens=[],requests=[];let cookie=testBrowserCookies.get(storage)||'';for(const [key,value]of storage)if(key.startsWith('mk_token_')&&testCookieSet.has(value)){cookie=value;storage.delete(key);}if(cookie)testBrowserCookies.set(storage,cookie);
 const context=createContext({...logic,...avatarArt,URL,URLSearchParams,AbortSignal,console,crypto:globalThis.crypto,
  location:new URL(url),history:{pushState(_a,_b,path){context.location=new URL(path,context.location);}},
  localStorage:{getItem:k=>storage.get(k)??null,removeItem:k=>storage.delete(k),setItem:(k,v)=>{if(storageError(k))throw new Error('Storage quota exceeded');storage.set(k,String(v));}},
  document:{documentElement:{},querySelector:q=>q==='#app'?root:toast,addEventListener(){}},
  navigator:{clipboard:{writeText:async value=>copies.push(value)}},
  window:{alert:s=>alerts.push(s),prompt(){},open:s=>opens.push(s),scrollTo(){},addEventListener(){}},
  confirm:()=>true,setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,
  fetch:async(path,options={})=>{requests.push(path);const result=await fetcher(path,{...options,headers:{...options.headers,...(cookie?{Cookie:'mk_session='+cookie}:{})}});const rawSet=result.testResponseHeaders?.['set-cookie'];const set=(Array.isArray(rawSet)?rawSet:[rawSet]).find(v=>v?.startsWith('mk_session='));if(set){cookie=set.match(/mk_session=([^;]*)/)?.[1]||'';testBrowserCookies.set(storage,cookie);}return result;}
 });
 runInContext(appSource.replace(/^import[^\n]+\n/gm,'').replace(/initialize\(\);\s*$/,''),context);
 return {context,root,toast,alerts,copies,opens,requests,storage,run:code=>runInContext(code,context),
  click:dataset=>context.handleClick({target:{closest:()=>({dataset})}})};
}
const ui=uiHarness();
ui.run('online=true;toLocalDemo()');
assert.match(ui.root.innerHTML,/演示模式/);
assert.doesNotMatch(ui.root.innerHTML,/服务器活动 · 轮询同步/);
assert.match(ui.run('homeScreen()'),/data-act="invite"/);
assert.doesNotMatch(ui.run('homeScreen()'),/data-nav="invite"/);
assert.match(ui.run('appRoot()').split('class="mobile-nav"')[1],/data-nav="schedule"/);
await ui.click({act:'invite'});
assert.match(ui.root.innerHTML,/本地演示仅在这台设备保存/);
await ui.click({act:'copyLink'});await ui.click({act:'lineShare'});
assert.equal(ui.copies.length,0);assert.equal(ui.opens.length,0);
const demoId=ui.run('event.id'),demoToken=ui.run('token');
const restored=uiHarness({url:`http://localhost:3000/?e=${demoId}`,storage:ui.storage});
await restored.run('initialize()');
assert.equal(restored.run('event.id'),demoId);assert.equal(restored.run('token'),demoToken);
assert.equal(restored.run('isDemo'),true);
assert.deepEqual(restored.requests,['/api/health']);
// Old demos without the newly added mode key also restore when a server exists.
ui.storage.delete('mk_mode_'+demoId);
const legacy=uiHarness({url:`http://localhost:3000/?e=${demoId}`,storage:ui.storage});
await legacy.run('initialize()');assert.equal(legacy.run('isDemo'),true);
const fileDemo=uiHarness({url:`file:///tmp/offline_demo.html?e=${demoId}`,storage:ui.storage});
await fileDemo.run('initialize()');assert.equal(fileDemo.run('event.id'),demoId);assert.equal(fileDemo.requests.length,0);
for(const hostname of ['localhost','127.0.0.1','[::1]']){
 const h=uiHarness({url:`http://${hostname}:3000/`});
 h.run('event=newEvent();actorId=event.hostId;online=true;isDemo=false;serverInvites[event.id]="invite_fixture"');
 await h.click({act:'invite'});assert.match(h.root.innerHTML,/其他设备无法访问/);
 await h.click({act:'copyLink'});assert.equal(h.alerts.length,1);assert.equal(h.copies.length,1);
 assert.ok(!h.copies[0].includes(h.run('event.hostToken')));
 await h.click({act:'lineShare'});assert.equal(h.opens.length,0);
}
const lan=uiHarness({url:'http://192.168.1.20:3000/'});
lan.run('event=newEvent();actorId=event.hostId;online=true;isDemo=false;serverInvites[event.id]="invite_fixture"');
await lan.click({act:'copyLink'});assert.equal(lan.alerts.length,0);
assert.match(lan.copies[0],/^http:\/\/192\.168\.1\.20:3000\/\?e=/);
lan.run("event.people.push({id:'pending1',name:'Pending',status:'pending'});");
assert.match(lan.run('teamScreen()'),/data-act="rejectMember" data-id="pending1"/);
ui.run("modal='';event.people.push({id:'pending1',name:'Pending',status:'pending'});storeLocal();");
await ui.click({act:'rejectMember',id:'pending1'});
assert.equal(ui.run("member('pending1').status"),'rejected');
ui.run("actorId='pending1'");assert.match(ui.run('pendingScreen()'),/申请已被拒绝/);
assert.doesNotMatch(ui.run('pendingScreen()'),/申请已收到/);
ui.run("lang='en'");assert.match(ui.run("fmtClock('2026-10-29T18:30:00')"),/6:30|06:30|18:30/);
assert.match(ui.run('scheduleScreen()'),/\d{1,2}:\d{2}/);
const serverEv=newEvent({address:'Private address'});
const snapshot=publicView(serverEv,serverEv.people[0]);
const serverStorage=new Map([['mk_event_'+serverEv.id,JSON.stringify(snapshot)],['mk_token_'+serverEv.id,serverEv.hostToken]]);
const serverUI=uiHarness({url:`http://localhost:3000/?e=${serverEv.id}`,storage:serverStorage,
 fetcher:async path=>({ok:true,json:async()=>({event:snapshot,actorId:serverEv.hostId})})});
await serverUI.run('initialize()');assert.equal(serverUI.run('isDemo'),false);
assert.equal(serverUI.run('actorId'),serverEv.hostId);assert.match(serverUI.root.innerHTML,/服务器活动 · 轮询同步/);
assert.ok(serverUI.requests.includes('/api/auth/migrate'));
const offline=uiHarness({url:`http://localhost:3000/?e=${serverEv.id}`,storage:serverStorage,fetcher:async()=>{throw Error('offline')}});
await offline.run('initialize()');assert.equal(offline.run('event'),null);assert.match(offline.toast.textContent,/不会自动转为本地演示/);
// Cache install must include the imported module; API requests must bypass it.
const cacheHandlers={};let assets=[];
const worker=createContext({self:{addEventListener:(name,fn)=>cacheHandlers[name]=fn,skipWaiting(){},clients:{claim:async()=>{}}},
 caches:{open:async()=>({addAll:async paths=>{assets=Array.from(paths)}})}});
runInContext(readFileSync(new URL('./sw.js',import.meta.url),'utf8'),worker);
let install;cacheHandlers.install({waitUntil:p=>install=p});await install;assert.ok(assets.includes('/logic.js'));
let intercepted=false;cacheHandlers.fetch({request:{method:'GET',url:'http://localhost/api/events/abc'},respondWith(){intercepted=true}});assert.equal(intercepted,false);
const standalone=readFileSync(new URL('./offline_demo.html',import.meta.url),'utf8');
assert.ok(standalone.includes(appSource.replace(/^import[^\n]+\n/gm,'')));
assert.ok(standalone.includes(readFileSync(new URL('./logic.js',import.meta.url),'utf8').replaceAll('export ','')));
assert.ok(standalone.includes(readFileSync(new URL('./styles.css',import.meta.url),'utf8')));
console.log('✅ Batch 1: invitation actions, loopback warnings, mobile navigation, rejection, local/server restoration, English time, cache and standalone parity passed.');

// Exercise the unchanged server request handler without opening a network port.
// The sandbox may disallow listen(); persistence here is an isolated memory filesystem.
let requestHandler;const files=new Map();let persistenceFailure=null,persistWrites=0;
const serverSource=readFileSync(new URL('./server.js',import.meta.url),'utf8');
const {dirname,join,extname,resolve}=await import('node:path');
const {realpathSync}=await import('node:fs');
const {fileURLToPath}=await import('node:url');
const serverContext=createContext({...logic,...sessionSecurity,...googleAuthModule,...translationModule,...assistantModule,...assistantDiagnosticsModule,structuredClone,URL,console,process:{env:{SECURE_DB_FILE:'/isolated/events.json',DB_FILE:'/isolated/legacy.json'}},
 dirname,join,extname,resolve,realpathSync,fileURLToPath,existsSync:()=>false,mkdirSync(){},
 readFileSync:(path,encoding)=>files.has(path)?files.get(path):readFileSync(path,encoding),
 writeFileSync:(path,data)=>{persistWrites++;if(persistenceFailure==='write')throw new Error('Disk full');files.set(path,data)},renameSync:(a,b)=>{if(persistenceFailure==='rename')throw new Error('Rename denied');files.set(b,files.get(a));files.delete(a)},unlinkSync:path=>files.delete(path),
 createServer:handler=>{requestHandler=handler;return {listen(){}}}
});
runInContext(serverSource.replace(/^import .*;\n/gm,'').replaceAll('import.meta.url',JSON.stringify(new URL('./server.js',import.meta.url).href)),serverContext);
// Test transport models HttpOnly cookies/CSRF. `token` in older test scenarios
// is an adapter alias for the cookie, never a field returned by the real server.
let requestCounter=0;const testInvites=new Map(),testCredentialAliases=new Map();
async function request(path,{body,token,beforeBody,ip,headers={},invite=true,raw=false}={}){
 const parsed=new URL(path,'http://localhost'),eventId=parsed.pathname.split('/')[3];
 if(invite&&eventId&&testInvites.has(eventId)&&!parsed.searchParams.has('invite'))parsed.searchParams.set('invite',testInvites.get(eventId));
 if(token&&!/^(host|guest|session)_[a-f0-9]{64}$/.test(token)&&parsed.pathname!=='/api/auth/migrate'){
  const key=eventId+':'+token;
  if(!testCredentialAliases.has(key)){const migrated=await request('/api/auth/migrate',{body:{eventId,token},invite:false});if(migrated.status>=400)return migrated;testCredentialAliases.set(key,migrated.token);}
  token=testCredentialAliases.get(key);
 }
 const req={url:parsed.pathname+parsed.search,method:body===undefined?'GET':'POST',socket:{remoteAddress:ip||'isolated-'+(++requestCounter)},headers:{host:'localhost',...(token?{cookie:'mk_session='+token,'x-csrf-token':sessionSecurity.csrfFor(token)}:{}),...(body===undefined?{}:{'content-type':'application/json'}),...headers},async *[Symbol.asyncIterator](){if(beforeBody)await beforeBody();if(body!==undefined)yield JSON.stringify(body)}};
 let status=200,result,responseHeaders={};await requestHandler(req,{setHeader(k,v){responseHeaders[k.toLowerCase()]=v},writeHead(s,h={}){status=s;Object.assign(responseHeaders,h)},end(data){result=data?JSON.parse(data):{}}});
 if(result?.inviteToken&&result.event)testInvites.set(result.event.id,result.inviteToken);
 const setCookie=responseHeaders['set-cookie'];const cookie=(Array.isArray(setCookie)?setCookie.find(x=>x.startsWith('mk_session=')):setCookie)?.match(/mk_session=([^;]*)/)?.[1];
 if(cookie)testCookieSet.add(cookie);
 if(raw)return {status,...result,responseHeaders};
 return {status,...result,...(cookie?{token:cookie}:token?{token}:{}),responseHeaders};
}

const hostResponse=await request('/api/events',{body:{title:'Batch 1 server',inviteMode:'review',address:'Private address'}});
assert.equal(hostResponse.status,201);
const eventPath='/api/events/'+hostResponse.event.id,hostToken=hostResponse.token;
assert.equal((await request(eventPath)).guestWelcome,true);
const guestResponse=await request(eventPath+'/join',{body:{name:'B'}});
assert.equal(guestResponse.event.people[0].status,'pending');assert.equal(guestResponse.event.address,'');
async function hostAction(type,payload){return request(eventPath+'/action',{token:hostToken,body:{type,payload}})}
await hostAction('approveMember',{id:guestResponse.actorId});
assert.equal((await request(eventPath,{token:guestResponse.token})).event.address,'');
await hostAction('setAddressVisible',{visible:true});
assert.equal((await request(eventPath,{token:guestResponse.token})).event.address,'Private address');
const declined=await request(eventPath+'/join',{body:{name:'C'}});
await hostAction('rejectMember',{id:declined.actorId});
const declinedView=(await request(eventPath,{token:declined.token})).event;
assert.equal(declinedView,undefined); // Removed credentials no longer read an event view.
assert.equal((await request(eventPath+'/action',{token:declined.token,body:{type:'addDish',payload:{name:'Blocked'}}})).status,401);
assert.equal((await request(eventPath,{token:hostToken})).actorId,hostResponse.actorId);
assert.ok(files.has('/isolated/events.json'));
console.log('✅ Batch 1 server handler: creation, joining, approval, rejection, address permissions, host token and JSON persistence passed (no network listener).');

// Batch 2: financial history survives member removal in every settlement mode.
const removed=structuredClone(ev);
applyAction(removed,removed.hostId,'rejectMember',{id:'guest'});
let bill=settlement(removed);
assert.equal(bill.total,1000);assert.equal(bill.paid.guest,800);assert.equal(bill.share.guest,0);
assert.equal(bill.share[removed.hostId],1000);
assert.deepEqual(bill.transfers,[{from:'Host',to:'Guest',amount:800}]);
applyAction(removed,removed.hostId,'setSettlement',{mode:'host'});
assert.deepEqual(settlement(removed).transfers,bill.transfers);
applyAction(removed,removed.hostId,'setSettlement',{mode:'custom'});
applyAction(removed,removed.hostId,'setCustomShares',{shares:{[removed.hostId]:600,guest:400}});
bill=settlement(removed);assert.equal(bill.share.guest,400);assert.equal(bill.unallocated,0);
assert.deepEqual(bill.transfers,[{from:'Host',to:'Guest',amount:400}]);
assert.equal(bill.total,Object.values(bill.paid).reduce((a,b)=>a+b,0));
// Even a legacy expense whose payer record is absent must not disappear.
const orphan=structuredClone(removed);orphan.expenses.push({id:'orphan',payerId:'old-payer',title:'Old expense',amount:50});
assert.equal(settlement(orphan).paid['old-payer'],50);

// Every validation error leaves the complete input unchanged, including rev/logs.
for(const [type,payload]of [
 ['buyItem',{id:removed.shopping[0].id,actual:999,payerId:'missing'}],
 ['buyItem',{id:removed.shopping[0].id,actual:999,payerId:'guest'}],
 ['editShopping',{id:removed.shopping[0].id,store:'must not leak',estimate:99,assigneeId:'missing'}],
 ['addExpense',{title:'invalid',amount:99,payerId:'guest'}],
 ['editRecipe',{id:removed.dishes[0].id,ingredients:'invalid'}],
 ['unknownAction',{}]
]){
 const before=JSON.stringify(removed);assert.throws(()=>applyAction(removed,removed.hostId,type,payload));assert.equal(JSON.stringify(removed),before);
}

// Sparse v0.1 data receives defaults on a copy, preserving IDs, tokens and costs.
const sparse={id:'legacy-event',hostId:'legacy-host',hostToken:'legacy-token',title:'Legacy',
 people:[{id:'legacy-host',name:'Legacy Host',token:'legacy-token'}],
 dishes:[{id:'legacy-dish',name:'麻婆豆腐'}],shopping:[{id:'legacy-shopping',name:'Rice',status:'bought',actual:250,payerId:'legacy-host'}]};
const sparseBefore=JSON.stringify(sparse),normalized=logic.normalizeEvent(sparse);
assert.equal(JSON.stringify(sparse),sparseBefore);assert.equal(normalized.schemaVersion,2);
assert.equal(normalized.people[0].token,'legacy-token');assert.equal(normalized.dishes[0].version,1);
assert.equal(normalized.dishes[0].votes.length,0);assert.equal(normalized.expenses.length,0);
assert.equal(settlement(sparse).total,250);assert.equal(JSON.stringify(sparse),sparseBefore);
assert.equal(publicView(sparse,normalized.people[0]).schemaVersion,2);
assert.ok(!publicView(sparse,normalized.people[0]).people[0].token);
const failedSparse=structuredClone(sparse);assert.throws(()=>applyAction(failedSparse,'legacy-host','buyItem',{id:'legacy-shopping',payerId:'missing'}));assert.deepEqual(failedSparse,sparse);
applyAction(sparse,'legacy-host','vote',{id:'legacy-dish'});assert.equal(sparse.schemaVersion,2);
assert.equal(sparse.shopping[0].actual,250);assert.equal(sparse.hostToken,'legacy-token');
assert.throws(()=>logic.normalizeEvent({...sparse,schemaVersion:999}),/Unsupported/);

// Per-item optimistic concurrency allows independent edits but rejects stale ones.
const concurrent=logic.createDemo(),dishA=concurrent.dishes[0],dishB=concurrent.dishes[1];
const versionA=logic.actionVersion(concurrent,'editRecipe',{id:dishA.id});
const versionB=logic.actionVersion(concurrent,'editRecipe',{id:dishB.id});
const recipePayload={id:dishA.id,ingredients:[{name:'豆腐',qty:2,unit:'盒'}],expectedVersion:versionA};
applyAction(concurrent,concurrent.hostId,'vote',{id:dishA.id});
assert.equal(logic.actionVersion(concurrent,'editRecipe',{id:dishA.id}),versionA);
applyAction(concurrent,concurrent.hostId,'editRecipe',recipePayload);
const conflictBefore=JSON.stringify(concurrent);
assert.throws(()=>applyAction(concurrent,concurrent.hostId,'editRecipe',recipePayload),e=>e.code==='VERSION_CONFLICT');
assert.equal(JSON.stringify(concurrent),conflictBefore);
applyAction(concurrent,concurrent.hostId,'editRecipe',{...recipePayload,id:dishB.id,expectedVersion:versionB});
assert.equal(concurrent.dishes[1].pendingRecipe.ingredients[0].qty,2);
const shop=concurrent.shopping[0],shopVersion=logic.actionVersion(concurrent,'editShopping',{id:shop.id});
applyAction(concurrent,concurrent.hostId,'editShopping',{id:shop.id,store:'New store',expectedVersion:shopVersion});
assert.throws(()=>applyAction(concurrent,concurrent.hostId,'buyItem',{id:shop.id,actual:100,expectedVersion:shopVersion}),e=>e.code==='VERSION_CONFLICT');

// Persistence failure: create, join and action must not change memory or DB file.
for(const stage of ['write','rename']){
 for(const operation of ['create','join','action']){
  const stateBefore=runInContext('JSON.stringify(db)',serverContext),diskBefore=files.get('/isolated/events.json');
  const current=(await request(eventPath,{token:hostToken})).event;
  persistenceFailure=stage;
  const response=operation==='create'?await request('/api/events',{body:{title:'Uncommitted'}})
   :operation==='join'?await request(eventPath+'/join',{body:{name:'Uncommitted'}})
   :await request(eventPath+'/action',{token:hostToken,body:{type:'setEvent',payload:{title:'Uncommitted',expectedVersion:logic.actionVersion(current,'setEvent')}}});
  persistenceFailure=null;
  assert.equal(response.status,500);assert.equal(response.code,'SAVE_FAILED');
  assert.equal(runInContext('JSON.stringify(db)',serverContext),stateBefore);assert.equal(files.get('/isolated/events.json'),diskBefore);
  assert.equal(files.has('/isolated/events.json.tmp'),false);
 }
}
// A subsequent successful save cannot accidentally include previously failed data.
const afterFailure=(await request(eventPath,{token:hostToken})).event;
const goodPayload={title:'Successfully saved',expectedVersion:logic.actionVersion(afterFailure,'setEvent')};
assert.equal((await request(eventPath+'/action',{token:hostToken,body:{type:'setEvent',payload:goodPayload}})).status,200);
assert.ok(!files.get('/isolated/events.json').includes('Uncommitted'));
const committedDisk=files.get('/isolated/events.json');
const stale=await request(eventPath+'/action',{token:hostToken,body:{type:'setEvent',payload:goodPayload}});
assert.equal(stale.status,409);assert.equal(files.get('/isolated/events.json'),committedDisk);
assert.equal((await request(eventPath+'/action',{token:hostToken,body:{type:'setEvent',payload:{title:'Old client'}}})).status,409);

// Re-read state after the awaited body, rather than applying onto a stale snapshot.
let releaseBody;const blockedBody=new Promise(resolve=>releaseBody=resolve);
const latest=(await request(eventPath,{token:hostToken})).event;
const slow=request(eventPath+'/action',{token:hostToken,body:{type:'setEvent',payload:{title:'Slow stale edit',expectedVersion:latest.detailsVersion}},beforeBody:()=>blockedBody});
await request(eventPath+'/action',{token:hostToken,body:{type:'setEvent',payload:{title:'Fast edit',expectedVersion:latest.detailsVersion}}});
releaseBody();assert.equal((await slow).status,409);
assert.equal((await request(eventPath,{token:hostToken})).event.title,'Fast edit');
// A member removed while their body is arriving cannot submit an old authorized edit.
let releaseGuest;const guestBody=new Promise(resolve=>releaseGuest=resolve);
const guestEdit=request(eventPath+'/action',{token:guestResponse.token,body:{type:'addDish',payload:{name:'Must not be added'}},beforeBody:()=>guestBody});
await hostAction('rejectMember',{id:guestResponse.actorId});releaseGuest();assert.equal((await guestEdit).status,401);
assert.ok(!(await request(eventPath,{token:hostToken})).event.dishes.some(d=>d.name==='Must not be added'));

// GET compatibility does not rewrite legacy objects or the persistence file.
const oldSeed=JSON.parse(sparseBefore);
runInContext(`db['legacy-event']=${JSON.stringify(oldSeed)}`,serverContext);
await request('/api/events/legacy-event',{token:'legacy-token'});
const dbBeforeRead=runInContext('JSON.stringify(db)',serverContext),writesBefore=persistWrites;
const oldView=await request('/api/events/legacy-event',{token:'legacy-token'});
assert.equal(oldView.event.schemaVersion,2);assert.equal(oldView.actorId,'legacy-host');
assert.equal(runInContext('JSON.stringify(db)',serverContext),dbBeforeRead);assert.equal(persistWrites,writesBefore);
const legacyEdit=await request('/api/events/legacy-event/action',{token:'legacy-token',body:{type:'editRecipe',payload:{id:'legacy-dish',ingredients:[],expectedVersion:1}}});
assert.equal(legacyEdit.status,200);assert.equal(JSON.parse(files.get('/isolated/events.json')).events['legacy-event'].schemaVersion,2);

// Local save failure and conflicts keep the event, storage and edit modal intact.
let failLocal=false;
const localUI=uiHarness({storageError:()=>failLocal});localUI.run('toLocalDemo()');
const localBefore=localUI.run('JSON.stringify(event)'),localDisk=new Map(localUI.storage);
localUI.run("modalFor('recipe',{id:event.dishes[0].id})");
assert.match(localUI.root.innerHTML,/name="expectedVersion"/);
const draftModal=localUI.run('modal');failLocal=true;
await localUI.run("perform('editRecipe',{id:event.dishes[0].id,ingredients:[]})");
assert.equal(localUI.run('JSON.stringify(event)'),localBefore);assert.deepEqual(localUI.storage,localDisk);assert.equal(localUI.run('modal'),draftModal);
failLocal=false;
localUI.run("{const changed=JSON.parse(localStorage.getItem('mk_event_'+event.id));applyAction(changed,changed.hostId,'editRecipe',{id:changed.dishes[0].id,ingredients:[]});localStorage.setItem('mk_event_'+event.id,JSON.stringify(changed));}");
const remoteDisk=new Map(localUI.storage);
await localUI.run("perform('editRecipe',{id:event.dishes[0].id,ingredients:[]})");
assert.equal(localUI.run('JSON.stringify(event)'),localBefore);assert.deepEqual(localUI.storage,remoteDisk);
assert.equal(localUI.run('modal'),draftModal);assert.match(localUI.toast.textContent,/草稿仍保留/);
console.log('✅ Batch 2: removed-member settlement, atomic actions, write/rename failure rollback, legacy reads, version conflicts, overlapping requests and local storage failures passed.');

// Additional Batch 2 UI/default compatibility checks.
assert.equal(logic.memberFromToken({people:[{id:'no-token'}]},undefined),undefined);
assert.equal(logic.memberFromToken({people:[{id:'no-token'}]},''),undefined);
const rawHost={id:'raw',hostId:'h',hostToken:'secret',people:[{id:'h',name:'Host',token:'secret'}]};
assert.equal(publicView(rawHost,rawHost.people[0]).people[0].status,'approved');
const restoredOld=uiHarness({url:'http://localhost:3000/?e=legacy-event',storage:new Map([['mk_event_legacy-event',sparseBefore]])});
await restoredOld.run('initialize()');assert.equal(restoredOld.run('event.schemaVersion'),2);
for(const page of ['homeScreen','menuScreen','shoppingScreen','teamScreen','settleScreen','scheduleScreen','settingsScreen'])assert.equal(typeof restoredOld.run(page+'()'),'string');
const noStorageDemo=uiHarness({storageError:k=>k.startsWith('mk_event_')});
noStorageDemo.run('toLocalDemo()');assert.equal(noStorageDemo.run('event'),null);assert.equal(noStorageDemo.storage.size,0);
// A failed server response must not replace client state or erase the open draft.
const failedUI=uiHarness({fetcher:async path=>path==='/api/health'?{ok:true}:{ok:false,status:500,json:async()=>({code:'SAVE_FAILED',error:'Unable to save event'})}});
failedUI.run("event=createDemo();actorId=event.hostId;online=true;isDemo=false;modalFor('recipe',{id:event.dishes[0].id})");
const failedClientState=failedUI.run('JSON.stringify(event)'),failedClientModal=failedUI.run('modal');
await failedUI.run("perform('editRecipe',{id:event.dishes[0].id,ingredients:[]})");
assert.equal(failedUI.run('JSON.stringify(event)'),failedClientState);assert.equal(failedUI.run('modal'),failedClientModal);
// Updating another field while a form is open cannot change its captured version.
const captureUI=uiHarness();captureUI.run("toLocalDemo();modalFor('recipe',{id:event.dishes[0].id})");
const captured=captureUI.root.innerHTML.match(/name="expectedVersion" value="(\d+)"/)[1];
captureUI.run("{const latest=JSON.parse(localStorage.getItem('mk_event_'+event.id));applyAction(latest,latest.hostId,'editRecipe',{id:latest.dishes[0].id,ingredients:[]});localStorage.setItem('mk_event_'+event.id,JSON.stringify(latest));event=latest;}");
await captureUI.run(`perform('editRecipe',{id:event.dishes[0].id,ingredients:[],expectedVersion:${captured}})`);
assert.match(captureUI.toast.textContent,/草稿仍保留/);
// A damaged database is not silently treated as an empty database on startup.
const damagedContext=createContext({...logic,URL,console,dirname,join,extname,resolve,realpathSync,fileURLToPath,
 process:{env:{DB_FILE:'/isolated/broken.json'}},mkdirSync(){},readFileSync:()=>'{broken'});
assert.throws(()=>runInContext(serverSource.replace(/^import .*;\n/gm,'').replaceAll('import.meta.url',JSON.stringify(new URL('./server.js',import.meta.url).href)),damagedContext));
console.log('✅ Batch 2 UI/legacy: sparse pages, storage rollback, failed-response drafts, captured form versions and damaged-database startup protection passed.');

// Batch 3 fixture: original 2x2 JPEG, no third-party image decoder needed by tests.
const avatarJPEG="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAAqADAAQAAAABAAAAAgAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgAAgACAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMAAgICAgICAwICAwUDAwMFBgUFBQUGCAYGBgYGCAoICAgICAgKCgoKCgoKCgwMDAwMDA4ODg4ODw8PDw8PDw8PD//bAEMBAgICBAQEBwQEBxALCQsQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEP/dAAQAAf/aAAwDAQACEQMRAD8A+qKKKKAP/9k=";
const presetAvatar={type:'preset',presetId:'tiger'};
assert.equal(logic.AVATAR_PRESETS.length,12);
for(const p of logic.AVATAR_PRESETS){const art=avatarArt.avatarSvg(p.id);assert.ok(art.includes(`data-zodiac="${p.id}"`));assert.match(art,/<svg/);assert.doesNotMatch(art,/<script|<image|<foreignObject|onload=/);}
assert.equal(new Set(logic.AVATAR_PRESETS.map(p=>avatarArt.avatarSvg(p.id))).size,12);
assert.deepEqual(logic.validateAvatar(presetAvatar),presetAvatar);
assert.equal(logic.validateAvatar({type:'upload',dataUrl:avatarJPEG}).type,'upload');
const invalidAvatars=[
 {type:'preset',presetId:'unknown'},
 {type:'upload',dataUrl:'javascript:alert(1)'},
 {type:'upload',dataUrl:'data:image/svg+xml;base64,PHN2Zy8+'},
 {type:'upload',dataUrl:'data:image/png;base64,iVBORw0KGgo='},
 {type:'upload',dataUrl:'data:image/jpeg;base64,ZmFrZQ=='},
 {type:'upload',dataUrl:'data:image/jpeg;base64,%%%='},
 {type:'upload',dataUrl:'data:image/jpeg;base64,'+'A'.repeat(20000)}
];
const oversizePixels=Buffer.from(avatarJPEG.split(',')[1],'base64');
const sof=oversizePixels.indexOf(Buffer.from([255,192]));assert.ok(sof>0);
oversizePixels.writeUInt16BE(129,sof+5);
invalidAvatars.push({type:'upload',dataUrl:'data:image/jpeg;base64,'+oversizePixels.toString('base64')});
for(const image of invalidAvatars){assert.throws(()=>logic.validateAvatar(image),e=>e.code==='INVALID_AVATAR');assert.equal(logic.normalizeAvatar(image,'member1').type,'preset');}
const noAvatar=logic.normalizeEvent({id:'old',hostId:'h',people:[{id:'h',name:'Host',token:'unchanged'}]});
assert.equal(noAvatar.capacity,70);assert.equal(noAvatar.people[0].avatar.type,'preset');
assert.deepEqual(logic.normalizeEvent(noAvatar).people[0].avatar,noAvatar.people[0].avatar);
assert.equal(noAvatar.people[0].token,'unchanged');
assert.equal(logic.normalizeEvent({id:'large-old',hostId:'h',people:[{id:'h'},...Array.from({length:73},(_,i)=>({id:'p'+i,status:'approved'}))]}).capacity,74);
for(const capacity of [0,-1,1.5,71,'bad'])assert.throws(()=>newEvent({capacity}),e=>e.code==='INVALID_CAPACITY');

// Capacity is enforced against the freshest server state, including pending seats.
const capHost=await request('/api/events',{body:{title:'Three seats',capacity:3,hostName:'A',inviteMode:'review',avatar:presetAvatar}});
assert.equal(capHost.status,201);assert.equal(capHost.event.capacity,3);assert.equal(capHost.event.people[0].avatar.presetId,'tiger');
const capPath='/api/events/'+capHost.event.id,capToken=capHost.token;
const capB=await request(capPath+'/join',{body:{name:'B',avatar:{type:'preset',presetId:'rabbit'}}});
const capC=await request(capPath+'/join',{body:{name:'C',avatar:{type:'upload',dataUrl:avatarJPEG}}});
assert.equal(capB.event.people[0].status,'pending');assert.equal(capC.event.people[0].status,'pending');
assert.equal(capC.event.people[0].avatar.type,'upload');
assert.equal((await request(capPath)).full,true);assert.equal((await request(capPath)).occupied,3);
let stateBeforeFull=runInContext('JSON.stringify(db)',serverContext),diskBeforeFull=files.get('/isolated/events.json');
const capD=await request(capPath+'/join',{body:{name:'D'}});
assert.equal(capD.status,409);assert.equal(capD.code,'EVENT_FULL');
assert.equal(runInContext('JSON.stringify(db)',serverContext),stateBeforeFull);assert.equal(files.get('/isolated/events.json'),diskBeforeFull);
// Existing members re-enter/retry with their token, without adding a seat or log.
const retry=await request(capPath+'/join',{token:capB.token,body:{name:'B again'}});
assert.equal(retry.actorId,capB.actorId);assert.equal(retry.token,capB.token);
assert.equal(runInContext('JSON.stringify(db)',serverContext),stateBeforeFull);
assert.equal((await request(capPath,{token:capToken})).event.people.length,3);
async function capAction(type,payload){const current=(await request(capPath,{token:capToken})).event;const version=logic.actionVersion(current,type,payload);return request(capPath+'/action',{token:capToken,body:{type,payload:{...payload,...(version===null?{}:{expectedVersion:version})}}});}
assert.equal((await capAction('approveMember',{id:capB.actorId})).status,200);
assert.equal((await request(capPath)).full,true);
assert.equal((await capAction('setEvent',{capacity:2})).code,'INVALID_CAPACITY');
assert.equal((await request(capPath,{token:capToken})).event.capacity,3);
// Rejecting a pending request releases its reserved seat.
await capAction('rejectMember',{id:capC.actorId});assert.equal((await request(capPath)).occupied,2);
const afterReject=await request(capPath+'/join',{body:{name:'D'}});assert.equal(afterReject.status,201);
// Removing an approved member also releases a seat, preserving the person record.
await capAction('rejectMember',{id:capB.actorId});assert.equal((await request(capPath)).occupied,2);
assert.equal((await request(capPath+'/join',{body:{name:'E'}})).status,201);
assert.equal((await capAction('setEvent',{capacity:4})).status,200);assert.equal((await request(capPath)).full,false);
assert.equal((await request(capPath+'/join',{body:{name:'F'}})).status,201);
// A guest cannot change capacity; failed permission checks do not change state.
const beforeDenied=runInContext('JSON.stringify(db)',serverContext);
assert.equal((await request(capPath+'/action',{token:afterReject.token,body:{type:'setEvent',payload:{capacity:5,expectedVersion:(await request(capPath,{token:capToken})).event.detailsVersion}}})).status,400);
assert.equal(runInContext('JSON.stringify(db)',serverContext),beforeDenied);

// Two requests waiting for their bodies compete for one slot. Exactly one wins.
for(const inviteMode of ['open','review']){
 const raceHost=await request('/api/events',{body:{title:'Last slot',capacity:2,inviteMode}}),racePath='/api/events/'+raceHost.event.id;
 let releaseRace;const gate=new Promise(resolve=>releaseRace=resolve);
 const race1=request(racePath+'/join',{body:{name:'B'},beforeBody:()=>gate});
 const race2=request(racePath+'/join',{body:{name:'C'},beforeBody:()=>gate});
 releaseRace();const results=await Promise.all([race1,race2]);assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
 const raceEvent=(await request(racePath,{token:raceHost.token})).event;
 assert.equal(logic.occupiedSeats(raceEvent),2);assert.equal(raceEvent.people.length,2);
 assert.equal(results.find(r=>r.status===409).code,'EVENT_FULL');
}

// Illegal uploads reject before committing either new events or memberships.
const imageHost=await request('/api/events',{body:{title:'Image validation',capacity:20}}),imagePath='/api/events/'+imageHost.event.id;
for(const image of invalidAvatars){
 const before=runInContext('JSON.stringify(db)',serverContext),disk=files.get('/isolated/events.json');
 assert.equal((await request(imagePath+'/join',{body:{name:'Bad image',avatar:image}})).code,'INVALID_AVATAR');
 assert.equal((await request('/api/events',{body:{hostName:'Bad host',avatar:image}})).code,'INVALID_AVATAR');
 assert.equal(runInContext('JSON.stringify(db)',serverContext),before);assert.equal(files.get('/isolated/events.json'),disk);
}
// Stored upload round-trips in JSON and public views do not reveal member tokens.
const imageGuest=await request(imagePath+'/join',{body:{name:'Image guest',avatar:{type:'upload',dataUrl:avatarJPEG}}});
const storedImage=JSON.parse(files.get('/isolated/events.json')).events[imageHost.event.id].people.find(p=>p.id===imageGuest.actorId);
assert.equal(storedImage.avatar.dataUrl,avatarJPEG);
const imageView=(await request(imagePath,{token:imageHost.token})).event;
assert.ok(imageView.people.every(p=>!p.token));
// Legacy GET still does not rewrite storage just to add default avatar/capacity.
runInContext(`db['batch3-old']=${JSON.stringify({...oldSeed,id:'batch3-old'})}`,serverContext);
await request('/api/events/batch3-old',{token:'legacy-token'});
const legacyWrites=persistWrites,beforeLegacyRead=runInContext('JSON.stringify(db)',serverContext);
const batch3Legacy=(await request('/api/events/batch3-old',{token:'legacy-token'})).event;
assert.equal(batch3Legacy.capacity,70);assert.equal(batch3Legacy.people[0].avatar.type,'preset');
assert.equal(persistWrites,legacyWrites);assert.equal(runInContext('JSON.stringify(db)',serverContext),beforeLegacyRead);

// Guest UI: full event prevents the join form; refresh after expansion opens it.
let guestFull=true;
const fullUI=uiHarness({url:'http://localhost:3000/?e=full-ui',fetcher:async path=>({ok:true,json:async()=>({guestWelcome:true,id:'full-ui',title:'Full party',full:guestFull,capacity:guestFull?3:4,occupied:3})})});
await fullUI.run('initialize()');assert.match(fullUI.root.innerHTML,/当前活动人数已满，请联系主办人/);
assert.doesNotMatch(fullUI.root.innerHTML,/data-form="join"/);
guestFull=false;await fullUI.click({act:'refreshJoin'});assert.match(fullUI.root.innerHTML,/data-form="join"/);
assert.equal((fullUI.root.innerHTML.match(/class="avatar-option"/g)||[]).length,12);
assert.match(fullUI.root.innerHTML,/id="avatarFile"/);
const avatarUI=uiHarness();avatarUI.run('toLocalDemo()');
assert.match(avatarUI.run('teamScreen()'),/class="member-avatar/);
assert.match(avatarUI.run('menuScreen()'),/data-zodiac=/);
assert.match(avatarUI.run('settingsScreen()'),/人数上限/);
avatarUI.run("modalFor('editEvent')");assert.match(avatarUI.root.innerHTML,/name="capacity"/);
const capLocalBefore=avatarUI.run('JSON.stringify(event)');await avatarUI.run("perform('setEvent',{capacity:3})");
assert.equal(avatarUI.run('JSON.stringify(event)'),capLocalBefore);assert.match(avatarUI.toast.textContent,/不能少于已占名额/);
assert.ok(assets.includes('/avatars.js'));
assert.ok(standalone.includes(readFileSync(new URL('./avatars.js',import.meta.url),'utf8').replaceAll('export ','')));
console.log('✅ Batch 3: avatar validation/JSON storage, full/pending/released seats, last-slot races, re-entry, legacy compatibility and join/settings UI passed.');

// Browser-side image pipeline is exercised with controlled Image/Canvas adapters.
const compressUI=uiHarness();let revoked=0,decoded=0,drawCalls=[],outputQualities=[],imageWidth=600,imageHeight=400,decodeFailure=false,oversizedOutput=false;
compressUI.context.URL=class extends URL{static createObjectURL(){return 'blob:avatar-fixture'}static revokeObjectURL(){revoked++}};
compressUI.context.Image=class{constructor(){this.width=imageWidth;this.height=imageHeight;}set src(value){decoded++;if(decodeFailure)this.onerror();else this.onload();}};
compressUI.context.document.createElement=()=>({width:0,height:0,getContext:()=>({fillRect(){},drawImage:(...args)=>drawCalls.push(args)}),toDataURL:(mime,q)=>{assert.equal(mime,'image/jpeg');outputQualities.push(q);return oversizedOutput?'data:image/jpeg;base64,'+'A'.repeat(20000):avatarJPEG;}});
const originalImage={type:'image/png',size:1000};compressUI.context.testFile=originalImage;
const compressed=await compressUI.run('compressAvatar(testFile)');assert.equal(compressed.type,'upload');assert.equal(revoked,1);
assert.deepEqual(drawCalls[0].slice(1),[100,0,400,400,0,0,128,128]);
assert.equal(outputQualities[0],.82);
compressUI.context.testFile={type:'image/jpeg',size:logic.AVATAR_INPUT_MAX_BYTES+1};
const decodedBefore=decoded;await assert.rejects(compressUI.run('compressAvatar(testFile)'));assert.equal(decoded,decodedBefore);
compressUI.context.testFile={type:'image/svg+xml',size:100};await assert.rejects(compressUI.run('compressAvatar(testFile)'));assert.equal(decoded,decodedBefore);
compressUI.context.testFile=originalImage;decodeFailure=true;await assert.rejects(compressUI.run('compressAvatar(testFile)'));assert.equal(revoked,2);
decodeFailure=false;imageWidth=5000;await assert.rejects(compressUI.run('compressAvatar(testFile)'));assert.equal(revoked,3);
imageWidth=600;oversizedOutput=true;await assert.rejects(compressUI.run('compressAvatar(testFile)'));assert.equal(revoked,4);
assert.deepEqual(outputQualities.slice(-4),[.82,.65,.48,.3]);
let removedBroken=false;compressUI.context.brokenImage={matches:()=>true,remove(){removedBroken=true}};
compressUI.run('handleAvatarError({target:brokenImage})');assert.equal(removedBroken,true);
const uploadedMarkup=compressUI.run(`avatarMarkup({type:'upload',dataUrl:${JSON.stringify(avatarJPEG)},presetId:'dog'},'B')`);
assert.ok(uploadedMarkup.indexOf('<svg')<uploadedMarkup.indexOf('<img'));assert.match(uploadedMarkup,/data-zodiac="dog"/);
assert.doesNotMatch(compressUI.run("avatarMarkup({type:'upload',dataUrl:'broken'},'B')"),/<img/);

// Selection after upload keeps the uploaded choice reusable; selection during a
// pending upload cancels it rather than unexpectedly replacing the user's choice.
const pickerUI=uiHarness();pickerUI.run("modalFor('create')");
const uploadRadio={disabled:true,checked:false},ratRadio={checked:false},submitButton={disabled:false},preview={innerHTML:''},uploadStatus={textContent:''};
const pickerForm={querySelector:q=>q.includes('button')?submitButton:ratRadio};
pickerUI.context.document.querySelector=q=>q==='#avatarUploaded'?uploadRadio:q==='#avatarPreview'?preview:q==='#avatarUploadStatus'?uploadStatus:q==='#app'?pickerUI.root:pickerUI.toast;
pickerUI.context.compressAvatar=async()=>({type:'upload',dataUrl:avatarJPEG,presetId:'rat'});
pickerUI.context.uploadEvent={target:{matches:q=>q==='#avatarFile',files:[originalImage],closest:()=>pickerForm,value:'file'}};
await pickerUI.run('handleAvatarChange(uploadEvent)');assert.equal(uploadRadio.checked,true);assert.equal(submitButton.disabled,false);
const radioEvent=value=>({target:{matches:q=>q==='input[name="avatarPreset"]',value,closest:()=>pickerForm}});
pickerUI.context.chooseRat=radioEvent('rat');await pickerUI.run('handleAvatarChange(chooseRat)');assert.equal(pickerUI.run('avatarDraft.type'),'preset');
pickerUI.context.chooseUpload=radioEvent('upload');await pickerUI.run('handleAvatarChange(chooseUpload)');assert.equal(pickerUI.run('avatarDraft.type'),'upload');
let finishUpload;pickerUI.context.compressAvatar=()=>new Promise(resolve=>finishUpload=resolve);
const pendingUpload=pickerUI.run('handleAvatarChange(uploadEvent)');assert.equal(submitButton.disabled,true);
pickerUI.context.chooseDog=radioEvent('dog');await pickerUI.run('handleAvatarChange(chooseDog)');
finishUpload({type:'upload',dataUrl:avatarJPEG,presetId:'rat'});await pendingUpload;
assert.equal(pickerUI.run('avatarDraft.presetId'),'dog');assert.equal(pickerUI.run('avatarBusy'),false);assert.equal(submitButton.disabled,false);
// Corrupt uploads leave a default selected and allow the guest to continue.
pickerUI.context.compressAvatar=async()=>{throw Error('broken')};await pickerUI.run('handleAvatarChange(uploadEvent)');
assert.equal(pickerUI.run('avatarDraft.type'),'preset');assert.match(uploadStatus.textContent,/回退默认头像/);
console.log('✅ Batch 3 image pipeline: crop/size limits, invalid/decode/encoding failures, URL cleanup, display fallback and async selection races passed.');

// Exercise create -> guest avatar join -> reload -> full -> capacity increase with
// the actual app functions connected to the actual server handler, without sockets.
const uiServerFetch=async(path,options={})=>{
 const result=await request(path,{body:options.body?JSON.parse(options.body):undefined,token:options.headers?.Cookie?.slice(11)||options.headers?.['X-Access-Token'],headers:{host:'localhost:3000'}});
 const {status,token,responseHeaders,...data}=result;return {ok:status<400,status,testResponseHeaders:responseHeaders,json:async()=>data};
};
class TestFormData{constructor(form){this.values=new Map(Object.entries(form.values))}entries(){return this.values.entries()}get(key){return this.values.get(key)??null}}
async function submitUI(h,type,values){h.context.FormData=TestFormData;h.context.testForm={dataset:{form:type},values};return h.run('submitForm({preventDefault(){},target:testForm})')}
const appHost=uiHarness({fetcher:uiServerFetch});await appHost.run('initialize()');appHost.run("modalFor('create')");
await submitUI(appHost,'create',{title:'Avatar UI flow',hostName:'A UI',capacity:'2',inviteMode:'open',avatarPreset:'tiger'});
assert.equal(appHost.run('event.capacity'),2);assert.equal(appHost.run('actor().avatar.presetId'),'tiger');
const appEventId=appHost.run('event.id');
const appGuest=uiHarness({url:'http://localhost:3000/?e='+appEventId,fetcher:uiServerFetch});await appGuest.run('initialize()');
appGuest.run(`avatarDraft={type:'upload',dataUrl:${JSON.stringify(avatarJPEG)},presetId:'rabbit'}`);
await submitUI(appGuest,'join',{name:'B UI',allergies:'peanuts',avatarPreset:'upload'});
assert.equal(appGuest.run('actor().name'),'B UI');assert.equal(appGuest.run('actor().avatar.dataUrl'),avatarJPEG);
assert.equal(appGuest.run('event.people.length'),2);
const appReload=uiHarness({url:'http://localhost:3000/?e='+appEventId,fetcher:uiServerFetch,storage:appGuest.storage});await appReload.run('initialize()');
assert.equal(appReload.run('actorId'),appGuest.run('actorId'));assert.equal(appReload.run('event.people.length'),2);
assert.equal(appReload.run('actor().avatar.type'),'upload');
const appD=uiHarness({url:'http://localhost:3000/?e='+appEventId,fetcher:uiServerFetch});await appD.run('initialize()');
assert.match(appD.root.innerHTML,/当前活动人数已满/);assert.doesNotMatch(appD.root.innerHTML,/data-form="join"/);
appHost.run("modalFor('editEvent')");const capFormVersion=appHost.root.innerHTML.match(/name="expectedVersion" value="(\d+)"/)[1];
await submitUI(appHost,'editEvent',{title:'Avatar UI flow',capacity:'3',expectedVersion:capFormVersion});assert.equal(appHost.run('event.capacity'),3);
await appD.click({act:'refreshJoin'});assert.match(appD.root.innerHTML,/data-form="join"/);
await submitUI(appD,'join',{name:'D UI',avatarPreset:'dog'});assert.equal(appD.run('event.people.length'),3);assert.equal(appD.run('actor().avatar.presetId'),'dog');
console.log('✅ Batch 3 app/server flow: nickname + uploaded/default avatar, token reload, full-event blocking and host expansion passed.');

// Batch 4: extend existing dishes rather than replace menu/vote/task semantics.
const orders=newEvent({title:'Batch 4',hostName:'A'}),orderHost=orders.hostId;
orders.people.push({id:'B',name:'B',token:'tokenB',status:'approved'},{id:'C',name:'C',token:'tokenC',status:'approved'},{id:'waiting',name:'Waiting',status:'pending'});
const dishOrder={name:'麻婆豆腐',dishType:'dish',qty:2,unit:'份',servings:3,preference:'很辣',avoidIngredients:'不要葱，不能吃花生',ownerId:'C',steps:'1. 处理豆腐\n2. 翻炒',manualBudget:1200};
applyAction(orders,'B','addDish',dishOrder);let order=orders.dishes[0];
assert.equal(order.proposedBy,'B');assert.equal(order.ownerId,'C');assert.equal(order.taskStatus,'pending');assert.equal(order.cookingAbility,'unknown');
for(const key of ['dishType','qty','unit','servings','preference','avoidIngredients','steps','manualBudget'])assert.equal(order[key],dishOrder[key]);
assert.equal(order.ingredients.length,4);assert.equal(order.prep,10);assert.equal(order.cook,15);assert.equal(order.aiBudget,null);assert.equal(order.version,1);
assert.equal(order.selected,false);assert.deepEqual(order.votes,[]);
// Nomination does not allow the requester/host to speak for another person's ability.
for(const [actorId,type,payload]of [
 ['B','setCookingAbility',{id:order.id,ability:'can'}],
 [orderHost,'setCookingAbility',{id:order.id,ability:'can'}],
 ['C','editOrder',{id:order.id,preference:'not my order'}],
 ['B','addDish',{name:'Invalid nomination',ownerId:'waiting'}],
 ['B','addDish',{name:'Invalid ability',ownerId:'C',cookingAbility:'can'}],
 ['waiting','addDish',{name:'Not approved'}]
]){const before=JSON.stringify(orders);assert.throws(()=>applyAction(orders,actorId,type,payload));assert.equal(JSON.stringify(orders),before);}
applyAction(orders,'C','setCookingAbility',{id:order.id,ability:'can'});
assert.equal(order.cookingAbility,'can');assert.equal(order.taskStatus,'pending');
applyAction(orders,'C','setCookingAbility',{id:order.id,ability:'cannot'});
assert.equal(order.cookingAbility,'cannot');assert.equal(order.ownerId,'C');
applyAction(orders,'B','editOrder',{id:order.id,preference:'微辣'});assert.equal(order.preference,'微辣');assert.equal(order.cookingAbility,'cannot');
// The organizer's explicit assignment takes precedence over later nominations.
applyAction(orders,orderHost,'assignDish',{id:order.id,ownerId:'B'});assert.equal(order.cookingAbility,'unknown');
const afterAssignment=JSON.stringify(orders);assert.throws(()=>applyAction(orders,'B','editOrder',{id:order.id,ownerId:'C'}));assert.equal(JSON.stringify(orders),afterAssignment);
applyAction(orders,'B','setCookingAbility',{id:order.id,ability:'can'});assert.equal(order.cookingAbility,'can');
// Original vote toggle and organizer confirmation are intact.
applyAction(orders,'C','vote',{id:order.id});assert.deepEqual(order.votes,['C']);
applyAction(orders,'C','vote',{id:order.id});assert.deepEqual(order.votes,[]);
applyAction(orders,'C','vote',{id:order.id});
applyAction(orders,orderHost,'selectDish',{id:order.id,selected:true});assert.equal(order.selected,true);
const confirmed=JSON.stringify(orders);assert.throws(()=>applyAction(orders,'B','editOrder',{id:order.id,name:'Silent overwrite'}),e=>e.code==='ORDER_LOCKED');assert.equal(JSON.stringify(orders),confirmed);
applyAction(orders,'B','dishTask',{id:order.id,status:'accepted'});assert.equal(order.taskStatus,'accepted');assert.equal(order.cookingAbility,'can');
// Recipe, steps and budget remain drafts until the organizer approves them.
const oldRecipe=structuredClone(order.ingredients),oldSteps=order.steps;
applyAction(orders,'B','editRecipe',{id:order.id,ingredients:[{name:'豆腐',qty:2,unit:'盒'}],steps:'新的人工做法',manualBudget:0});
assert.deepEqual(order.ingredients,oldRecipe);assert.equal(order.steps,oldSteps);assert.equal(order.manualBudget,1200);
assert.equal(order.pendingRecipe.manualBudget,0);assert.equal(order.pendingRecipe.steps,'新的人工做法');
applyAction(orders,orderHost,'approveRecipe',{id:order.id});
assert.equal(order.steps,'新的人工做法');assert.equal(order.manualBudget,0);assert.equal(order.ingredients.length,1);
assert.equal(order.proposedBy,'B');assert.equal(order.ownerId,'B');assert.equal(order.selected,true);assert.deepEqual(order.votes,['C']);
applyAction(orders,'B','dishTask',{id:order.id,status:'done'});assert.equal(order.taskStatus,'done');

// Drinks/food/other items require no recipe, even if their name matches a template.
for(const input of [{name:'啤酒',dishType:'drink',qty:3,unit:'瓶',manualBudget:900},{name:'蛋糕',dishType:'food',qty:1,unit:'个'},{name:'咖喱饭',dishType:'other',qty:2,unit:'包'}]){
 applyAction(orders,'B','addDish',{...input,ownerId:'C',aiBudget:999});const direct=orders.dishes.at(-1);
 assert.equal(direct.dishType,input.dishType);assert.equal(direct.ingredients.length,0);assert.equal(direct.prep,0);assert.equal(direct.cook,0);assert.equal(direct.servings,null);assert.equal(direct.steps,'');assert.equal(direct.cookingAbility,'unknown');assert.equal(direct.aiBudget,null);
 const before=JSON.stringify(orders);assert.throws(()=>applyAction(orders,'C','setCookingAbility',{id:direct.id,ability:'can'}));assert.equal(JSON.stringify(orders),before);
 applyAction(orders,orderHost,'selectDish',{id:direct.id,selected:true});
}
applyAction(orders,orderHost,'makeShopping');
const beer=orders.shopping.find(x=>x.name==='啤酒');assert.equal(beer.qty,3);assert.equal(beer.unit,'瓶');assert.equal(beer.status,'todo');
assert.equal(orders.shopping.find(x=>x.name==='蛋糕').qty,1);assert.equal(orders.shopping.find(x=>x.name==='咖喱饭').qty,2);
assert.equal(settlement(orders).total,0); // Budgets are not ledger expenses.
applyAction(orders,'C','buyItem',{id:beer.id,payerId:'C',actual:850});assert.equal(settlement(orders).total,850);
const beerOrder=orders.dishes.find(d=>d.name==='啤酒');
applyAction(orders,orderHost,'selectDish',{id:beerOrder.id,selected:false});
const shoppingLocked=JSON.stringify(orders);assert.throws(()=>applyAction(orders,'B','editOrder',{id:beerOrder.id,qty:10}),e=>e.code==='ORDER_LOCKED');assert.equal(JSON.stringify(orders),shoppingLocked);
// Non-dish budget changes can use the same approval mechanism without a recipe.
applyAction(orders,'C','editRecipe',{id:beerOrder.id,manualBudget:800});assert.equal(beerOrder.manualBudget,900);
applyAction(orders,orderHost,'approveRecipe',{id:beerOrder.id});assert.equal(beerOrder.manualBudget,800);assert.equal(beerOrder.ingredients.length,0);assert.equal(beerOrder.cook,0);assert.equal(settlement(orders).total,850);

// Sparse old dishes retain all existing meanings, and reading does not write back.
const oldOrderEvent={id:'old-order',hostId:'old-host',people:[{id:'old-host',name:'Host',token:'old-token',status:'approved'}],dishes:[{id:'old-dish',name:'Old dish',votes:['old-host'],selected:true,ownerId:'old-host',taskStatus:'done',ingredients:[{id:'old-ingredient',name:'米',qty:500,unit:'g'}],prep:12,cook:30}]};
const oldOrderJSON=JSON.stringify(oldOrderEvent),oldNormalized=logic.normalizeEvent(oldOrderEvent),oldDish=oldNormalized.dishes[0];
assert.equal(JSON.stringify(oldOrderEvent),oldOrderJSON);assert.equal(oldDish.dishType,'dish');assert.equal(oldDish.qty,1);assert.equal(oldDish.unit,'份');assert.equal(oldDish.servings,1);assert.equal(oldDish.cookingAbility,'unknown');assert.equal(oldDish.steps,'');assert.equal(oldDish.manualBudget,null);assert.equal(oldDish.aiBudget,null);
for(const key of ['votes','selected','ownerId','taskStatus','prep','cook'])assert.deepEqual(oldDish[key],oldOrderEvent.dishes[0][key]);
assert.deepEqual(oldDish.ingredients.map(({id,name,qty,unit})=>({id,name,qty,unit})),oldOrderEvent.dishes[0].ingredients);
// Version conflicts apply to metadata edits and nominee responses too.
const versionOrders=newEvent();applyAction(versionOrders,versionOrders.hostId,'addDish',{name:'沙拉',ownerId:versionOrders.hostId});
const versionOrder=versionOrders.dishes[0],editVersion=versionOrder.version;
applyAction(versionOrders,versionOrders.hostId,'editOrder',{id:versionOrder.id,preference:'清淡',expectedVersion:editVersion});
const versionBefore=JSON.stringify(versionOrders);assert.throws(()=>applyAction(versionOrders,versionOrders.hostId,'editOrder',{id:versionOrder.id,preference:'很咸',expectedVersion:editVersion}),e=>e.code==='VERSION_CONFLICT');assert.equal(JSON.stringify(versionOrders),versionBefore);
assert.throws(()=>applyAction(versionOrders,versionOrders.hostId,'setCookingAbility',{id:versionOrder.id,ability:'can',expectedVersion:editVersion}),e=>e.code==='VERSION_CONFLICT');
for(const payload of [{qty:0},{qty:-1},{qty:Infinity},{servings:1.5},{manualBudget:-1},{unit:''},{dishType:'invalid'}]){const before=JSON.stringify(versionOrders);assert.throws(()=>applyAction(versionOrders,versionOrders.hostId,'editOrder',{id:versionOrder.id,...payload}));assert.equal(JSON.stringify(versionOrders),before);}
console.log('✅ Batch 4 logic: typed orders, preferences/restrictions, nomination/ability, protected approvals, legacy records, procurement/ledger compatibility and version conflicts passed.');

// Batch 4 UI/server integration: real app actions connected to the real handler.
const orderServerHost=await request('/api/events',{body:{title:'Batch 4 UI',hostName:'A',capacity:4,inviteMode:'open'}});
const orderPath='/api/events/'+orderServerHost.event.id;
const orderServerB=await request(orderPath+'/join',{body:{name:'B'}}),orderServerC=await request(orderPath+'/join',{body:{name:'C'}});
function orderBrowser(response){return uiHarness({url:'http://localhost:3000/?e='+orderServerHost.event.id,fetcher:uiServerFetch,storage:new Map([['mk_token_'+orderServerHost.event.id,response.token]])});}
const orderUIHost=orderBrowser(orderServerHost),orderUIB=orderBrowser(orderServerB),orderUIC=orderBrowser(orderServerC);
await orderUIB.run('initialize()');orderUIB.run("modalFor('addDish')");
assert.match(orderUIB.root.innerHTML,/点单 \/ 添加想吃的内容/);assert.match(orderUIB.root.innerHTML,/name="dishType"/);assert.match(orderUIB.root.innerHTML,/name="manualBudget"/);
const orderFormValues={name:'麻婆豆腐',dishType:'dish',qty:'2',unit:'份',servings:'3',preference:'很辣',avoidIngredients:'不要葱',ownerId:orderServerC.actorId,manualBudget:'1200',steps:'1. 处理豆腐\n2. 炒制',ingredients:'',prep:'',cook:''};
await submitUI(orderUIB,'addDish',orderFormValues);
const serverOrder=orderUIB.run('event.dishes[0]'),serverOrderId=serverOrder.id;
assert.equal(serverOrder.ingredients.length,4);assert.equal(serverOrder.prep,10);assert.equal(serverOrder.proposedBy,orderServerB.actorId);assert.equal(serverOrder.ownerId,orderServerC.actorId);
await orderUIC.run('initialize()');
assert.match(orderUIC.run('menuScreen()'),/我会做/);assert.match(orderUIB.run('menuScreen()'),/不要葱/);
await orderUIC.click({act:'setCookingAbility',id:serverOrderId,ability:'can'});
assert.equal(orderUIC.run('event.dishes[0].cookingAbility'),'can');
// B's previously loaded version is stale; failed submission preserves the modal.
orderUIB.run(`modalFor('editOrder',{id:${JSON.stringify(serverOrderId)}})`);
const staleOrderVersion=orderUIB.root.innerHTML.match(/name="expectedVersion" value="(\d+)"/)[1],staleOrderModal=orderUIB.run('modal');
await submitUI(orderUIB,'editOrder',{...orderFormValues,id:serverOrderId,expectedVersion:staleOrderVersion,preference:'微辣'});
assert.equal(orderUIB.run('modal'),staleOrderModal);assert.match(orderUIB.toast.textContent,/草稿仍保留/);
orderUIB.run("modal=''");await orderUIB.run('initialize()');orderUIB.run(`modalFor('editOrder',{id:${JSON.stringify(serverOrderId)}})`);
const currentOrderVersion=orderUIB.root.innerHTML.match(/name="expectedVersion" value="(\d+)"/)[1];
await submitUI(orderUIB,'editOrder',{...orderFormValues,id:serverOrderId,expectedVersion:currentOrderVersion,preference:'微辣',ingredients:'豆腐,2,盒\n豆瓣酱,30,g'});
assert.equal(orderUIB.run('event.dishes[0].preference'),'微辣');assert.equal(orderUIB.run('event.dishes[0].cookingAbility'),'can');
assert.equal(orderUIB.run('event.dishes[0].ingredients.length'),2);
await orderUIHost.run('initialize()');await orderUIHost.click({act:'vote',id:serverOrderId});await orderUIHost.click({act:'toggleDish',id:serverOrderId});
assert.equal(orderUIHost.run('event.dishes[0].selected'),true);
await orderUIB.run('initialize()');const selectedServerJSON=JSON.stringify((await request(orderPath,{token:orderServerHost.token})).event);
await orderUIB.run(`perform('editOrder',{id:${JSON.stringify(serverOrderId)},name:'Blocked rename'})`);
assert.match(orderUIB.toast.textContent,/不能直接编辑点单/);assert.equal(JSON.stringify((await request(orderPath,{token:orderServerHost.token})).event),selectedServerJSON);
await orderUIC.run('initialize()');orderUIC.run(`modalFor('recipe',{id:${JSON.stringify(serverOrderId)}})`);
const recipeVersion=orderUIC.root.innerHTML.match(/name="expectedVersion" value="(\d+)"/)[1];
await submitUI(orderUIC,'recipe',{id:serverOrderId,ingredients:'豆腐,3,盒',steps:'审批后的做法',manualBudget:'1500',prep:'12',cook:'20',expectedVersion:recipeVersion});
assert.equal(orderUIC.run('event.dishes[0].manualBudget'),1200);assert.equal(orderUIC.run('event.dishes[0].pendingRecipe.manualBudget'),1500);
await orderUIHost.run('initialize()');await orderUIHost.click({act:'orderDetail',id:serverOrderId});
assert.match(orderUIHost.root.innerHTML,/当前生效内容/);assert.match(orderUIHost.root.innerHTML,/待审批修改/);assert.match(orderUIHost.root.innerHTML,/审批后的做法/);
await orderUIHost.click({act:'approveRecipe',id:serverOrderId});assert.equal(orderUIHost.run('event.dishes[0].steps'),'审批后的做法');assert.equal(orderUIHost.run('event.dishes[0].manualBudget'),1500);
assert.equal(orderUIHost.run('event.dishes[0].votes.length'),1);
await orderUIC.run('initialize()');orderUIC.run("modalFor('addDish')");
const drinkFields={name:'啤酒',dishType:'drink',qty:'3',unit:'瓶',ownerId:orderServerC.actorId,manualBudget:'900'};
await submitUI(orderUIC,'addDish',drinkFields);
const uiDrink=orderUIC.run('event.dishes.find(d=>d.dishType==="drink")');assert.equal(uiDrink.qty,3);assert.equal(uiDrink.ingredients.length,0);assert.equal(uiDrink.steps,'');
await orderUIC.click({act:'orderDetail',id:uiDrink.id});assert.match(orderUIC.root.innerHTML,/直接采购项目/);assert.doesNotMatch(orderUIC.run('modal'),/data-act="setCookingAbility"/);
// A local demo uses the exact same fields, validation and business actions.
const orderLocalUI=uiHarness();orderLocalUI.run('toLocalDemo()');orderLocalUI.run("modalFor('addDish')");
const localFields={...drinkFields,ownerId:orderLocalUI.run('actorId')};await submitUI(orderLocalUI,'addDish',localFields);
const localDrink=orderLocalUI.run('event.dishes.find(d=>d.dishType==="drink")');
for(const key of ['name','dishType','qty','unit','servings','preference','avoidIngredients','cookingAbility','ingredients','steps','manualBudget','aiBudget','taskStatus'])assert.equal(JSON.stringify(localDrink[key]),JSON.stringify(uiDrink[key]));
const localOrderStorage=new Map(orderLocalUI.storage),localOrderId=orderLocalUI.run('event.id');
const localOrderReload=uiHarness({url:'http://localhost:3000/?e='+localOrderId,storage:localOrderStorage});await localOrderReload.run('initialize()');
assert.equal(localOrderReload.run('event.dishes.find(d=>d.dishType==="drink").qty'),3);
assert.doesNotMatch(localOrderReload.run('scheduleScreen()'),/啤酒/);
await localOrderReload.click({act:'toggleDish',id:localDrink.id});await localOrderReload.click({act:'makeShopping'});
assert.equal(localOrderReload.run('event.shopping.find(x=>x.name==="啤酒").qty'),3);
assert.equal(localOrderReload.run('settlement(event).total'),0);
// Type controls hide and disable recipe-only fields without erasing entered text.
const fieldUI=uiHarness(),groupControl={hidden:false,disabled:false},directControl={hidden:true},abilityControl={disabled:true},unitControl={value:'份'},typeControl={value:'drink'},ownerControl={value:''};
const orderControls={'[name="dishType"]':typeControl,'[name="ownerId"]':ownerControl,'[name="cookingAbility"]':abilityControl,'[name="unit"]':unitControl,'[data-order-dish]':groupControl,'[data-order-direct]':directControl};
const simulatedForm={dataset:{form:'addDish'},querySelector:q=>orderControls[q]};
fieldUI.context.typeEvent={target:{matches:q=>q.split(',').includes('[name="dishType"]'),closest:()=>simulatedForm}};
fieldUI.run('handleOrderFields(typeEvent)');assert.equal(groupControl.disabled,true);assert.equal(groupControl.hidden,true);assert.equal(directControl.hidden,false);assert.equal(unitControl.value,'瓶');
typeControl.value='dish';ownerControl.value=fieldUI.run("actorId='self'");fieldUI.run('handleOrderFields(typeEvent)');assert.equal(groupControl.disabled,false);assert.equal(abilityControl.disabled,false);assert.equal(unitControl.value,'份');
// New item fields and pending recipe content are escaped in details.
const escapedUI=uiHarness();escapedUI.run("toLocalDemo();event.dishes[0].steps='<script>alert(1)</script>';event.dishes[0].preference='<img onerror=bad>';orderDetail(event.dishes[0])");
assert.doesNotMatch(escapedUI.root.innerHTML,/<script>|<img onerror/);assert.match(escapedUI.root.innerHTML,/&lt;script&gt;/);
console.log('✅ Batch 4 UI/server/demo: order forms, nominee responses, stale edits, approvals, detail escaping, direct shopping and conditional fields passed.');

// Actual host/requester edits arriving together cannot silently overwrite metadata.
const simultaneous=await request(orderPath+'/action',{token:orderServerB.token,body:{type:'addDish',payload:{name:'可乐',dishType:'drink',qty:2,unit:'瓶'}}});
assert.equal(simultaneous.status,200);const simultaneousOrder=simultaneous.event.dishes.at(-1);
let releaseOrderEdits;const orderGate=new Promise(resolve=>releaseOrderEdits=resolve);
const parallelEdits=[orderServerHost.token,orderServerB.token].map((token,i)=>request(orderPath+'/action',{token,body:{type:'editOrder',payload:{id:simultaneousOrder.id,qty:i+4,expectedVersion:simultaneousOrder.version}},beforeBody:()=>orderGate}));
releaseOrderEdits();const editResults=await Promise.all(parallelEdits);
assert.deepEqual(editResults.map(r=>r.status).sort(),[200,409]);assert.equal(editResults.find(r=>r.status===409).code,'VERSION_CONFLICT');
const savedConcurrent=(await request(orderPath,{token:orderServerHost.token})).event.dishes.find(d=>d.id===simultaneousOrder.id);
assert.equal(savedConcurrent.version,2);assert.ok([4,5].includes(savedConcurrent.qty));
// Approval-in-progress locks metadata even before menu confirmation.
const pendingCandidate=newEvent();applyAction(pendingCandidate,pendingCandidate.hostId,'addDish',{name:'沙拉',ownerId:pendingCandidate.hostId});
const pendingCandidateId=pendingCandidate.dishes[0].id;applyAction(pendingCandidate,pendingCandidate.hostId,'editRecipe',{id:pendingCandidateId,steps:'等审批'});
assert.throws(()=>applyAction(pendingCandidate,pendingCandidate.hostId,'editOrder',{id:pendingCandidateId,name:'不允许覆盖审批'}),e=>e.code==='ORDER_LOCKED');
console.log('✅ Batch 4 concurrency: host/requester simultaneous metadata edits and pending-approval locks passed.');
// Approval completion or unselecting a confirmed item cannot reopen a silent edit.
applyAction(pendingCandidate,pendingCandidate.hostId,'approveRecipe',{id:pendingCandidateId});
assert.throws(()=>applyAction(pendingCandidate,pendingCandidate.hostId,'editOrder',{id:pendingCandidateId,name:'Still protected'}),e=>e.code==='ORDER_LOCKED');
const returnedCandidate=newEvent();applyAction(returnedCandidate,returnedCandidate.hostId,'addDish',{name:'番茄炒蛋'});
const returnedId=returnedCandidate.dishes[0].id;
applyAction(returnedCandidate,returnedCandidate.hostId,'selectDish',{id:returnedId,selected:true});
applyAction(returnedCandidate,returnedCandidate.hostId,'selectDish',{id:returnedId,selected:false});
assert.throws(()=>applyAction(returnedCandidate,returnedCandidate.hostId,'editOrder',{id:returnedId,name:'Still protected'}),e=>e.code==='ORDER_LOCKED');
console.log('✅ Batch 4 workflow protection: prior confirmation/approval cannot be bypassed by clearing the current state.');

// Batch 5: stable material identities and manual/AI budget semantics.
const materialsEvent=newEvent({hostName:'Materials host'}),mh=materialsEvent.hostId;
materialsEvent.people.push({id:'shopper',name:'Shopper',status:'approved'});
applyAction(materialsEvent,mh,'addDish',{name:'材料测试',ingredients:[{id:'tofu-stable',name:'豆腐',qty:2,unit:'盒',purchaseLocation:'業務スーパー',aiBudget:500,manualBudget:300,source:'manual'},{id:'onion-stable',name:'葱',qty:1,unit:'根',source:'template'}],manualBudget:99999});
const md=materialsEvent.dishes[0];
applyAction(materialsEvent,mh,'editOrder',{id:md.id,ingredients:[{name:'豆腐',qty:3,unit:'盒'},{name:'葱',qty:2,unit:'根'}]});
assert.deepEqual(md.ingredients.map(i=>i.id),['tofu-stable','onion-stable']);
assert.equal(md.ingredients[0].purchaseLocation,'業務スーパー');assert.equal(md.ingredients[0].manualBudget,300);
applyAction(materialsEvent,mh,'editRecipe',{id:md.id,ingredients:[{...md.ingredients[0],name:'嫩豆腐',unit:'包'},{...md.ingredients[1]}]});
assert.deepEqual(md.pendingRecipe.ingredients.map(i=>i.id),['tofu-stable','onion-stable']);
applyAction(materialsEvent,mh,'approveRecipe',{id:md.id});assert.equal(md.ingredients[0].id,'tofu-stable');
const duplicateBefore=JSON.stringify(materialsEvent);
assert.throws(()=>applyAction(materialsEvent,mh,'editRecipe',{id:md.id,ingredients:[{id:'dup',name:'a',qty:1},{id:'dup',name:'b',qty:1}]}));assert.equal(JSON.stringify(materialsEvent),duplicateBefore);
assert.equal(recipeFor('麻婆豆腐').ingredients[0].source,'template');
assert.equal(logic.effectiveBudget({manualBudget:0,aiBudget:999}),0);
assert.equal(logic.effectiveBudget({manualBudget:null,aiBudget:200}),200);
assert.equal(logic.effectiveBudget({manualBudget:null,aiBudget:null}),null);
function oneMaterial({qty=2,manualBudget=300,aiBudget=500,stock=1}={}){
 const e=newEvent();applyAction(e,e.hostId,'addDish',{name:'单条预算',manualBudget:99999,ingredients:[{id:'one',name:'豆腐',qty,unit:'盒',manualBudget,aiBudget}]});
 applyAction(e,e.hostId,'selectDish',{id:e.dishes[0].id,selected:true});if(stock)applyAction(e,e.hostId,'setPantry',{name:'豆腐',qty:stock,unit:'盒'});return e;
}
for(const [settings,expected]of [[{},150],[{manualBudget:0},0],[{manualBudget:null,aiBudget:400},200],[{manualBudget:null,aiBudget:null},null],[{qty:3,stock:2,manualBudget:100,aiBudget:null},33]]){
 const e=oneMaterial(settings),before=JSON.stringify(e),p=logic.materialPlan(e);
 assert.equal(p.total,expected);assert.equal(p.rows[0].remainingBudget,expected);assert.equal(JSON.stringify(e),before);
 if(expected==null){assert.equal(p.missingCount,1);assert.notEqual(p.total,0);}
}
// Whole-dish budget is never added on top of its material budgets.
assert.equal(logic.materialPlan(oneMaterial({stock:0})).total,300);
const shared=newEvent({hostName:'Shared stock'});
for(const [name,qty]of [['菜一',2],['菜二',3]]){applyAction(shared,shared.hostId,'addDish',{name,ingredients:[{id:'ingredient-'+name,name:'豆腐',qty,unit:'盒',manualBudget:qty*100,purchaseLocation:'同一店'}]});applyAction(shared,shared.hostId,'selectDish',{id:shared.dishes.at(-1).id,selected:true});}
applyAction(shared,shared.hostId,'setPantry',{id:'stockA',name:'豆腐',qty:1.5,unit:'盒',charged:false});
applyAction(shared,shared.hostId,'setPantry',{id:'stockB',name:'豆腐',qty:1,unit:'盒',charged:true,price:80});
let sharedPlan=logic.materialPlan(shared);
assert.equal(sharedPlan.rows[0].stock,2);assert.equal(sharedPlan.rows[1].stock,.5);assert.equal(sharedPlan.rows[1].remaining,2.5);assert.equal(sharedPlan.total,250);
for(const pantry of shared.pantry){const allocated=sharedPlan.inventoryAllocations.filter(a=>a.pantryId===pantry.id).reduce((sum,a)=>sum+a.quantity,0);assert.ok(allocated<=pantry.qty);}
assert.equal(sharedPlan.inventoryAllocations.reduce((sum,a)=>sum+a.quantity,0),2.5);assert.equal(settlement(shared).total,80);
applyAction(shared,shared.hostId,'makeShopping');
const sharedShop=shared.shopping.find(s=>!s.obsolete);assert.equal(sharedShop.qty,2.5);assert.equal(sharedShop.sources.length,1);assert.equal(sharedShop.sources[0].dishId,shared.dishes[1].id);
assert.equal(sharedShop.sources[0].ingredientId,shared.dishes[1].ingredients[0].id);assert.equal(sharedShop.sources[0].quantity,2.5);
// Without stock, one item is linked to both dishes; different requested stores split it.
applyAction(shared,shared.hostId,'removePantry',{id:'stockA'});applyAction(shared,shared.hostId,'removePantry',{id:'stockB'});
assert.equal(logic.shoppingNeedsUpdate(shared),true);applyAction(shared,shared.hostId,'makeShopping');
const combined=shared.shopping.find(s=>!s.obsolete);assert.equal(combined.qty,5);assert.equal(combined.sources.length,2);assert.equal(combined.sources.reduce((sum,x)=>sum+x.quantity,0),5);
applyAction(shared,shared.hostId,'editRecipe',{id:shared.dishes[1].id,ingredients:shared.dishes[1].ingredients.map(i=>({...i,purchaseLocation:'另一店'}))});
assert.equal(logic.shoppingNeedsUpdate(shared),false); // only a draft changed
applyAction(shared,shared.hostId,'approveRecipe',{id:shared.dishes[1].id});assert.equal(logic.shoppingNeedsUpdate(shared),true);
applyAction(shared,shared.hostId,'makeShopping');assert.equal(shared.shopping.filter(s=>!s.obsolete&&s.status==='todo').length,2);
assert.deepEqual(new Set(shared.shopping.filter(s=>!s.obsolete).map(s=>s.purchaseLocation)),new Set(['同一店','另一店']));

// Rebuilding retains complete purchased records and manual quote/store/shopper edits.
const rebuild=oneMaterial({qty:5,stock:1,manualBudget:500});rebuild.people.push({id:'buyer',name:'Buyer',status:'approved'});
applyAction(rebuild,rebuild.hostId,'makeShopping');let firstBuy=rebuild.shopping[0];
applyAction(rebuild,rebuild.hostId,'buyItem',{id:firstBuy.id,actual:400,payerId:'buyer'});
const purchasedSnapshot=JSON.stringify(firstBuy);const rebuildDish=rebuild.dishes[0];
applyAction(rebuild,rebuild.hostId,'editRecipe',{id:rebuildDish.id,ingredients:rebuildDish.ingredients.map(i=>({...i,qty:7,manualBudget:700}))});
assert.equal(logic.shoppingNeedsUpdate(rebuild),false);
applyAction(rebuild,rebuild.hostId,'approveRecipe',{id:rebuildDish.id});assert.equal(logic.shoppingNeedsUpdate(rebuild),true);
let rp=logic.materialPlan(rebuild);assert.equal(rp.rows[0].bought,4);assert.equal(rp.rows[0].stock,1);assert.equal(rp.rows[0].remaining,2);assert.equal(rp.total,200);
applyAction(rebuild,rebuild.hostId,'makeShopping');
assert.equal(JSON.stringify(rebuild.shopping.find(s=>s.id===firstBuy.id)),purchasedSnapshot);
let rest=rebuild.shopping.find(s=>s.status==='todo'&&!s.obsolete);assert.equal(rest.qty,2);assert.equal(rest.sources[0].ingredientId,rebuildDish.ingredients[0].id);
applyAction(rebuild,rebuild.hostId,'editShopping',{id:rest.id,estimate:0,store:'手动门店',assigneeId:'buyer'});
const restId=rest.id;
applyAction(rebuild,rebuild.hostId,'editRecipe',{id:rebuildDish.id,ingredients:rebuildDish.ingredients.map(i=>({...i,qty:8,manualBudget:800,purchaseLocation:'计划门店'}))});
applyAction(rebuild,rebuild.hostId,'approveRecipe',{id:rebuildDish.id});
applyAction(rebuild,rebuild.hostId,'makeShopping');rest=rebuild.shopping.find(s=>s.id===restId);
assert.equal(rest.qty,3);assert.equal(rest.estimate,0);assert.equal(rest.assigneeId,'buyer');assert.equal(rest.store,'手动门店');assert.equal(rest.purchaseLocation,'计划门店');
assert.equal(JSON.stringify(rebuild.shopping.find(s=>s.id===firstBuy.id)),purchasedSnapshot);
const repeatBefore=JSON.stringify(rebuild.shopping);applyAction(rebuild,rebuild.hostId,'makeShopping');assert.equal(JSON.stringify(rebuild.shopping),repeatBefore);
assert.equal(settlement(rebuild).total,400);
// Removing a requirement retains its history; old unpurchased human edits are reviewed.
applyAction(rebuild,rebuild.hostId,'editRecipe',{id:rebuildDish.id,ingredients:[]});applyAction(rebuild,rebuild.hostId,'approveRecipe',{id:rebuildDish.id});applyAction(rebuild,rebuild.hostId,'makeShopping');
rest=rebuild.shopping.find(s=>s.id===restId);assert.equal(rest.obsolete,true);assert.equal(rest.estimate,0);assert.equal(rest.assigneeId,'buyer');
assert.equal(JSON.stringify(rebuild.shopping.find(s=>s.id===firstBuy.id)),purchasedSnapshot);
const protectedHistory=JSON.stringify(rebuild);assert.throws(()=>applyAction(rebuild,rebuild.hostId,'removeShopping',{id:firstBuy.id}));assert.throws(()=>applyAction(rebuild,'buyer','removeShopping',{id:restId}));assert.equal(JSON.stringify(rebuild),protectedHistory);
applyAction(rebuild,rebuild.hostId,'removeShopping',{id:restId});assert.equal(rebuild.shopping.some(s=>s.id===restId),false);assert.equal(settlement(rebuild).total,400);
// Old purchases with no source links are assigned once, rather than counted per dish.
const oldPurchases=structuredClone(shared);oldPurchases.shopping=[{id:'legacy-purchase',name:'豆腐',qty:3,unit:'盒',status:'bought',actual:330,payerId:oldPurchases.hostId,estimate:300}];
const oldPurchaseInput=JSON.stringify(oldPurchases),oldPurchasePlan=logic.materialPlan(oldPurchases);
assert.equal(oldPurchasePlan.rows.reduce((n,r)=>n+r.bought,0),3);assert.equal(oldPurchasePlan.rows.reduce((n,r)=>n+r.remaining,0),2);assert.equal(JSON.stringify(oldPurchases),oldPurchaseInput);
applyAction(oldPurchases,oldPurchases.hostId,'makeShopping');assert.equal(oldPurchases.shopping.find(s=>s.id==='legacy-purchase').actual,330);
assert.equal(oldPurchases.shopping.filter(s=>s.status==='todo'&&!s.obsolete).reduce((n,s)=>n+s.qty,0),2);
// Non-dish items remain direct requirements with a stable virtual material ID.
const directBudget=newEvent();applyAction(directBudget,directBudget.hostId,'addDish',{dishType:'drink',name:'啤酒',qty:3,unit:'瓶',purchaseLocation:'コンビニ',manualBudget:900});
applyAction(directBudget,directBudget.hostId,'selectDish',{id:directBudget.dishes[0].id,selected:true});applyAction(directBudget,directBudget.hostId,'setPantry',{name:'啤酒',qty:1,unit:'瓶'});
let directPlan=logic.materialPlan(directBudget);assert.equal(directPlan.total,600);assert.equal(directBudget.dishes[0].ingredients.length,0);
applyAction(directBudget,directBudget.hostId,'makeShopping');const directShop=directBudget.shopping[0];assert.equal(directShop.qty,2);assert.equal(directShop.store,'コンビニ');assert.equal(directShop.sources[0].ingredientId,'direct-'+directBudget.dishes[0].id);
assert.equal(settlement(directBudget).total,0);
console.log('✅ Batch 5 material logic: stable IDs, allocation conservation, partial budgets/zero/unknown, source links, stale revisions, preserved purchases/manual edits and direct items passed.');

// Rich material form adapter: stable IDs are read from row attributes, not rebuilt
// from names or positions. This exercises the real form submit implementation.
function richMaterialRow(item){const row={dataset:{ingredientId:item.id,source:item.source||'manual'},inputs:[],label:{textContent:''}};for(const key of ['name','qty','unit','purchaseLocation','aiBudget','manualBudget'])row.inputs.push({dataset:{mat:key},value:String(item[key]??'')});row.querySelectorAll=q=>q==='[data-mat]'?row.inputs:[];row.querySelector=q=>q==='[data-material-source]'?row.label:null;return row;}
function richMaterialForm(type,values,items){
 const rows=items.map(richMaterialRow),steps={value:values.steps||''},manual={value:values.manualBudget??''},ai={value:values.aiBudget??''},status={textContent:''};
 const mount={insertAdjacentHTML(_where,html){const id=html.match(/data-ingredient-id="([^"]+)"/)[1],source=html.match(/data-source="([^"]+)"/)[1],item={id,source};for(const m of html.matchAll(/data-mat="([^"]+)"[^>]*value="([^"]*)"/g))item[m[1]]=m[2];rows.push(richMaterialRow(item));}};
 const editor={querySelectorAll:q=>q==='[data-ingredient-id]'?rows:[],querySelector:q=>q==='[data-ingredient-rows]'?mount:null};
 const controls={'[data-ingredient-editor]':editor,'[name="expectedVersion"]':{value:values.expectedVersion},'[name="steps"]':steps,'[name="manualBudget"]':manual,'[name="aiBudget"]':ai,'[data-ai-status]':status};
 return {dataset:{form:type},get values(){return {...values,steps:steps.value,manualBudget:manual.value,aiBudget:ai.value}},rows,controls,querySelector:q=>controls[q]||null};
}
async function submitRich(h,form){h.context.FormData=TestFormData;h.context.richForm=form;return h.run('submitForm({preventDefault(){},target:richForm})');}
const materialHostResponse=await request('/api/events',{body:{title:'Batch 5 materials',hostName:'A'}}),materialPath='/api/events/'+materialHostResponse.event.id;
const materialUI=uiHarness({url:'http://localhost:3000/?e='+materialHostResponse.event.id,storage:new Map([['mk_token_'+materialHostResponse.event.id,materialHostResponse.token]]),fetcher:uiServerFetch});
await materialUI.run('initialize()');materialUI.run("modalFor('addDish')");
assert.match(materialUI.root.innerHTML,/data-ingredient-editor/);assert.match(materialUI.root.innerHTML,/AI生成材料/);assert.match(materialUI.root.innerHTML,/尚未接入/);
const uiIngredient={id:'ui-material',name:'豆腐',qty:2,unit:'盒',purchaseLocation:'業務スーパー',manualBudget:300,aiBudget:500,source:'manual'};
await submitRich(materialUI,richMaterialForm('addDish',{name:'材料菜',dishType:'dish',qty:'1',unit:'份',servings:'2',ownerId:materialHostResponse.actorId,manualBudget:'10000',steps:'人工做法'},[uiIngredient]));
const materialOrderId=materialUI.run('event.dishes[0].id');
assert.equal(materialUI.run('event.dishes[0].ingredients[0].id'),'ui-material');assert.equal(materialUI.run('event.dishes[0].ingredients[0].purchaseLocation'),'業務スーパー');
await materialUI.click({act:'toggleDish',id:materialOrderId});await materialUI.run("perform('setPantry',{name:'豆腐',qty:1,unit:'盒'})");
await materialUI.click({act:'orderDetail',id:materialOrderId});assert.match(materialUI.root.innerHTML,/库存 1 盒 \/ 待采购 1 盒/);assert.match(materialUI.root.innerHTML,/¥150/);
assert.doesNotMatch(materialUI.run('forecastCard()'),/10,000/);
const aiClickBefore=materialUI.run('JSON.stringify(event)'),aiNetworkBefore=materialUI.requests.length;
await materialUI.click({act:'aiPlaceholder',id:materialOrderId,kind:'ingredients'});
assert.equal(materialUI.run('JSON.stringify(event)'),aiClickBefore);assert.equal(materialUI.requests.length,aiNetworkBefore);assert.match(materialUI.toast.textContent,/尚未接入AI/);
await materialUI.click({act:'makeShopping'});let materialCart=materialUI.run('event.shopping[0]');
assert.equal(materialCart.qty,1);assert.equal(materialCart.sources[0].ingredientId,'ui-material');assert.equal(materialCart.estimate,150);
await materialUI.run(`perform('editShopping',{id:${JSON.stringify(materialCart.id)},estimate:260,store:'イオン',assigneeId:actorId})`);
materialUI.run(`modalFor('recipe',{id:${JSON.stringify(materialOrderId)}})`);
const materialFormVersion=materialUI.root.innerHTML.match(/name="expectedVersion" value="(\d+)"/)[1];
assert.match(materialUI.root.innerHTML,/data-ingredient-id="ui-material"/);
await submitRich(materialUI,richMaterialForm('recipe',{id:materialOrderId,expectedVersion:materialFormVersion,manualBudget:'10000',steps:'人工做法'},[{...uiIngredient,qty:3,manualBudget:600}]));
assert.equal(materialUI.run('event.dishes[0].ingredients[0].qty'),2);assert.equal(materialUI.run('shoppingNeedsUpdate(event)'),false);
await materialUI.click({act:'approveRecipe',id:materialOrderId});assert.equal(materialUI.run('shoppingNeedsUpdate(event)'),true);assert.match(materialUI.run('shoppingScreen()'),/采购需求已变化/);
assert.equal(materialUI.run('event.dishes[0].ingredients[0].id'),'ui-material');
await materialUI.click({act:'makeShopping'});materialCart=materialUI.run('event.shopping.find(s=>!s.obsolete)');
assert.equal(materialCart.qty,2);assert.equal(materialCart.estimate,260);assert.equal(materialCart.store,'イオン');assert.equal(materialCart.assigneeId,materialHostResponse.actorId);
assert.match(materialUI.run('shoppingScreen()'),/材料菜/);assert.equal(materialUI.run('materialPlan(event).total'),400);
// Placeholder endpoints are authenticated and cannot write suggestions or event data.
const beforeAiRoute=runInContext('JSON.stringify(db)',serverContext),writesBeforeAi=persistWrites;
for(const kind of ['ingredients','budget','steps']){
 const response=await request(materialPath+'/ai/'+kind,{token:materialHostResponse.token,body:{dishId:materialOrderId}});
 assert.equal(response.status,501);assert.equal(response.code,'AI_NOT_CONFIGURED');assert.equal(response.configured,false);assert.equal(response.suggestions,null);
}
assert.equal((await request(materialPath+'/ai/budget',{body:{dishId:materialOrderId}})).status,403);
assert.equal(runInContext('JSON.stringify(db)',serverContext),beforeAiRoute);assert.equal(persistWrites,writesBeforeAi);
assert.deepEqual(JSON.parse(materialUI.run('JSON.stringify(event.dishes[0].aiSuggestions)')),{ingredients:null,budget:null,steps:null});
// Saving a successful upload of a recipe is atomic even on persistence failures.
const beforeMaterialSave=runInContext('JSON.stringify(db)',serverContext);persistenceFailure='rename';
const failedMaterial=await request(materialPath+'/action',{token:materialHostResponse.token,body:{type:'editRecipe',payload:{id:materialOrderId,expectedVersion:materialUI.run('event.dishes[0].version'),ingredients:[{...uiIngredient,qty:99}]}}});
persistenceFailure=null;assert.equal(failedMaterial.status,500);assert.equal(runInContext('JSON.stringify(db)',serverContext),beforeMaterialSave);
// No budget is rendered as an explicit zero; known zero remains a valid budget.
const missingUI=uiHarness();missingUI.run('toLocalDemo()');assert.match(missingUI.run('forecastCard()'),/金额待补充/);assert.match(missingUI.run('shoppingScreen()'),/金额待补充/);
const zeroUI=uiHarness();zeroUI.context.zeroEvent=oneMaterial({manualBudget:0});zeroUI.run('event=zeroEvent;actorId=event.hostId;isDemo=true');assert.match(zeroUI.run('forecastCard()'),/¥0/);assert.doesNotMatch(zeroUI.run('forecastCard()'),/金额待补充/);

// Existing suggestions are a separate fixture, never generated by application code.
// Explicit adoption touches only the editor; manual values win and need submission.
const aiDraftUI=uiHarness();aiDraftUI.run('toLocalDemo()');
aiDraftUI.run("{const d=event.dishes[0];d.aiSuggestions={ingredients:{baseVersion:d.version,items:[{name:'豆腐',qty:999,unit:'盒',aiBudget:999},{name:'新材料',qty:2,unit:'g',aiBudget:80}]},budget:{baseVersion:d.version,amount:1500},steps:{baseVersion:d.version,text:'已有AI建议做法'}};}");
const draftDish=aiDraftUI.run('event.dishes[0]'),draftFormalBefore=aiDraftUI.run('JSON.stringify(event)');
const aiEditor=richMaterialForm('recipe',{id:draftDish.id,expectedVersion:draftDish.version,steps:'人工做法',manualBudget:'1200',aiBudget:''},[{id:'human-material',name:'豆腐',qty:2,unit:'盒',manualBudget:300,aiBudget:null,source:'manual'}]);
for(const kind of ['ingredients','budget','steps']){aiDraftUI.context.adoptButton={dataset:{id:draftDish.id,kind},closest:()=>aiEditor};aiDraftUI.run('adoptAiDraft(adoptButton)');}
assert.equal(aiDraftUI.run('JSON.stringify(event)'),draftFormalBefore);
assert.equal(aiEditor.rows.length,2);assert.equal(aiEditor.rows[0].inputs.find(x=>x.dataset.mat==='qty').value,'2');
assert.equal(aiEditor.rows[0].dataset.ingredientId,'human-material');assert.equal(aiEditor.rows[1].dataset.source,'ai');
assert.equal(aiEditor.controls['[name="manualBudget"]'].value,'1200');assert.equal(aiEditor.controls['[name="aiBudget"]'].value,'1500');
assert.equal(aiEditor.controls['[name="steps"]'].value,'人工做法\n\n已有AI建议做法');
const aiRowsBefore=aiEditor.rows.length;
aiDraftUI.run('event.dishes[0].aiSuggestions.ingredients.baseVersion=0');aiDraftUI.context.adoptButton={dataset:{id:draftDish.id,kind:'ingredients'},closest:()=>aiEditor};aiDraftUI.run('adoptAiDraft(adoptButton)');assert.equal(aiEditor.rows.length,aiRowsBefore);assert.match(aiDraftUI.toast.textContent,/草稿仍保留/);
// Material edits mark provenance as manual without changing their identity.
const provenanceRow=aiEditor.rows[1];aiDraftUI.context.materialInputEvent={target:{closest:()=>provenanceRow,matches:()=>true}};aiDraftUI.run('markMaterialManual(materialInputEvent)');assert.equal(provenanceRow.dataset.source,'manual');
assert.equal(provenanceRow.dataset.ingredientId,aiEditor.rows[1].dataset.ingredientId);
// Simultaneous old tabs retain the existing item version conflict guard.
const materialVer=materialUI.run('event.dishes[0].version');
const firstMaterialEdit=await request(materialPath+'/action',{token:materialHostResponse.token,body:{type:'editRecipe',payload:{id:materialOrderId,expectedVersion:materialVer,ingredients:[{...uiIngredient,qty:4}]}}});assert.equal(firstMaterialEdit.status,200);
const oldMaterialEdit=await request(materialPath+'/action',{token:materialHostResponse.token,body:{type:'editRecipe',payload:{id:materialOrderId,expectedVersion:materialVer,ingredients:[{...uiIngredient,qty:99}]}}});assert.equal(oldMaterialEdit.status,409);
console.log('✅ Batch 5 UI/server: rich material editing, stock/forecast display, stale shopping, AI placeholders/draft-only adoption, save rollback and conflicts passed.');

// Sparse legacy events remain readable, with stable defaults and no GET migration.
const materialLegacy=logic.normalizeEvent(oldOrderEvent);
assert.equal(materialLegacy.dishes[0].ingredients[0].id,'old-ingredient');assert.equal(materialLegacy.dishes[0].ingredients[0].manualBudget,null);assert.equal(materialLegacy.dishes[0].ingredients[0].aiBudget,null);assert.equal(materialLegacy.dishes[0].ingredients[0].purchaseLocation,'');
assert.deepEqual(materialLegacy.dishes[0].aiSuggestions,{ingredients:null,budget:null,steps:null});assert.equal(logic.materialPlan(materialLegacy).total,null);
const beforeLegacyMaterials=JSON.stringify(oldOrderEvent);logic.materialPlan(oldOrderEvent);assert.equal(JSON.stringify(oldOrderEvent),beforeLegacyMaterials);
// Undoing an old purchase requires a fresh demand allocation, not an unnoticed reuse.
applyAction(oldPurchases,oldPurchases.hostId,'undoBuy',{id:'legacy-purchase'});assert.equal(logic.shoppingNeedsUpdate(oldPurchases),true);
applyAction(oldPurchases,oldPurchases.hostId,'makeShopping');assert.equal(oldPurchases.shopping.filter(s=>s.status==='todo'&&!s.obsolete).reduce((n,s)=>n+s.qty,0),5);
// Purchase allocation never exceeds physical quantities, across repeated rebuilds.
for(const p of [logic.materialPlan(oldPurchases),logic.materialPlan(rebuild),logic.materialPlan(shared)])for(const row of p.rows)assert.equal(Math.round((row.stock+row.bought+row.remaining)*1000000),Math.round(row.required*1000000));
// Local creation uses the same material schema/calculation as the server version.
const materialLocal=uiHarness();materialLocal.run("online=false;modalFor('create')");
await submitUI(materialLocal,'create',{localOnly:'yes',title:'Local material parity',hostName:'Local',capacity:'3',avatarPreset:'rat'});
materialLocal.run("modalFor('addDish')");
await submitRich(materialLocal,richMaterialForm('addDish',{name:'材料菜',dishType:'dish',qty:'1',unit:'份',servings:'2',ownerId:materialLocal.run('actorId'),manualBudget:'10000',steps:'人工做法'},[{...uiIngredient,qty:3,manualBudget:600}]));
const localMaterialOrder=materialLocal.run('event.dishes[0].id');await materialLocal.click({act:'toggleDish',id:localMaterialOrder});await materialLocal.run("perform('setPantry',{name:'豆腐',qty:1,unit:'盒'})");
const materialProjection=p=>p.rows.map(r=>({name:r.name,qty:r.qty,stock:r.stock,bought:r.bought,remaining:r.remaining,aiBudget:r.aiBudget,manualBudget:r.manualBudget,remainingBudget:r.remainingBudget,purchaseLocation:r.purchaseLocation}));
assert.equal(JSON.stringify(materialProjection(materialLocal.run('materialPlan(event)'))),JSON.stringify(materialProjection(materialUI.run('materialPlan(event)'))));
await materialLocal.click({act:'makeShopping'});assert.equal(materialLocal.run('event.shopping[0].sources[0].ingredientId'),'ui-material');assert.equal(materialLocal.run('event.shopping[0].sources[0].quantity'),2);
const materialReload=uiHarness({url:'http://localhost:3000/?e='+materialLocal.run('event.id'),storage:materialLocal.storage});await materialReload.run('initialize()');
assert.equal(materialReload.run('event.dishes[0].ingredients[0].id'),'ui-material');assert.equal(materialReload.run('materialPlan(event).total'),400);
assert.equal(materialReload.run('shoppingNeedsUpdate(event)'),false);
// Non-dish items need only location and budgets; AI recipe routes are rejected.
const nonDishAI=await request(materialPath+'/action',{token:materialHostResponse.token,body:{type:'addDish',payload:{dishType:'drink',name:'可乐',qty:2,unit:'瓶',purchaseLocation:'Costco',manualBudget:200}}});
const nonDishAIId=nonDishAI.event.dishes.at(-1).id;
assert.equal((await request(materialPath+'/ai/budget',{token:materialHostResponse.token,body:{dishId:nonDishAIId}})).status,501);
assert.equal((await request(materialPath+'/ai/ingredients',{token:materialHostResponse.token,body:{dishId:nonDishAIId}})).status,400);
assert.equal(nonDishAI.event.dishes.at(-1).ingredients.length,0);
console.log('✅ Batch 5 legacy/demo: read-only compatibility, allocation invariants, undo/rebuild, persisted material IDs, server/demo forecast parity and non-dish AI contracts passed.');

// Public homepage is presentation-only: no public activity API or event mutation.
const discovery=uiHarness();discovery.run('render()');
assert.match(discovery.root.innerHTML,/今日、誰かと一緒に/);
assert.match(discovery.root.innerHTML,/料理会を探す/);
assert.match(discovery.root.innerHTML,/料理会をつくる/);
assert.match(discovery.root.innerHTML,/表示エリア・位置情報未取得/);
assert.doesNotMatch(discovery.root.innerHTML,/data-home-search/);
await discovery.click({act:'homeSearch'});
assert.equal(new URL(discovery.context.location.href).searchParams.get('page'),'search');
assert.match(discovery.root.innerHTML,/公開中の料理会を地域・駅名/);
assert.match(discovery.root.innerHTML,/class="active" data-act="homeSearch" aria-current="page"/);
assert.doesNotMatch(discovery.root.innerHTML,/class="home-hero"/);
assert.doesNotMatch(discovery.root.innerHTML,/サンプル|架空プロフィール/);
assert.equal(discovery.context.document.documentElement.lang,'ja-JP');
assert.equal(discovery.run('event'),null);assert.equal(discovery.storage.size,0);
await discovery.click({act:'homeUnavailable',label:'メッセージ'});assert.match(discovery.toast.textContent,/メッセージはまだ用意されていません/);
// Search form serializes filters and remains on its own query route.
let homeScrolls=0,homeFocus=0,homePrevented=0;
const homeResultsNode={innerHTML:'',scrollIntoView(){homeScrolls++}},homeSearchNode={scrollIntoView(){homeScrolls++}};
discovery.context.document.querySelector=q=>q==='#app'?discovery.root:q==='#toast'?discovery.toast:q==='#homeCards'?homeResultsNode:q==='#homeResults'?homeResultsNode:q==='#homeSearch'?homeSearchNode:q==='#homeTop'?homeSearchNode:q==='#homeSearch input'?{focus(){homeFocus++}}:null;
discovery.context.FormData=TestFormData;
discovery.context.homeForm={values:{place:'  目黒  ',date:'',theme:'イタリアン',language:'中文'},matches:s=>s==='[data-home-search]'};
discovery.context.homeSubmitEvent={target:discovery.context.homeForm,preventDefault(){homePrevented++}};
await discovery.run('submitHomeSearch(homeSubmitEvent)');assert.equal(homePrevented,1);assert.equal(discovery.run('homeFilters.place'),'目黒');
await discovery.click({act:'homeSearch'});assert.equal(homeFocus,0);assert.equal(homeScrolls,0);assert.equal(new URL(discovery.context.location.href).searchParams.get('page'),'search');
await discovery.click({act:'homeReset'});assert.equal(discovery.run('homeFilters.place'),'');
// Existing create and demo handlers remain the homepage entry points.
await discovery.click({act:'create'});assert.match(discovery.run('modal'),/data-form="create"/);assert.equal(discovery.run('event'),null);
await discovery.click({act:'closeModal'});await discovery.click({act:'demo'});
assert.ok(discovery.run('event.id'));assert.equal(discovery.run('isDemo'),true);
assert.doesNotMatch(discovery.root.innerHTML,/class="discovery-home"/);assert.match(discovery.root.innerHTML,/data-nav="shopping"/);assert.match(discovery.root.innerHTML,/data-nav="schedule"/);
const discoveryEventBefore=discovery.run('JSON.stringify(event)');
await discovery.click({nav:'menu'});assert.equal(discovery.run('nav'),'menu');assert.equal(discovery.run('JSON.stringify(event)'),discoveryEventBefore);
assert.equal(discovery.requests.length,0);
console.log('✅ Homepage: preserved layout, no fake recruitment, search/reset routing, create/demo links and unchanged event navigation passed.');

const searchReload=uiHarness({url:"http://localhost:3000/?page=search"});searchReload.run("render()");assert.match(searchReload.root.innerHTML,/data-home-search/);await searchReload.click({act:"homeTop"});assert.equal(searchReload.context.location.search,"");assert.doesNotMatch(searchReload.root.innerHTML,/data-home-search/);assert.match(searchReload.root.innerHTML,/class="home-hero"/);

// Shared room: two isolated frontend sessions, actual API handler and persistence.
const roomHostResponse=await request('/api/events',{body:{title:'年越し・多国籍ごはん',hostName:'Haruka',capacity:3,inviteMode:'review',address:'ROOM_PRIVATE_ADDRESS',area:'埼玉・志木',budget:6000,datetime:'2026-12-31T17:00'}});
const roomPath='/api/events/'+roomHostResponse.event.id;
const roomGuestResponse=await request(roomPath+'/join',{body:{name:'Lin',lang:'zh',allergies:'ROOM_PRIVATE_ALLERGY'}});
function roomSession(response){return uiHarness({url:'http://localhost:3000/?e='+roomHostResponse.event.id,fetcher:uiServerFetch,storage:new Map([['mk_token_'+roomHostResponse.event.id,response.token]])});}
const roomHost=roomSession(roomHostResponse),roomGuest=roomSession(roomGuestResponse);
await roomHost.run('initialize()');await roomGuest.run('initialize()');
assert.doesNotMatch(roomGuest.root.innerHTML,/class="shared-room"/);assert.doesNotMatch(roomGuest.root.innerHTML,/ROOM_PRIVATE_ADDRESS/);
await roomHost.run(`perform('approveMember',{id:${JSON.stringify(roomGuestResponse.actorId)}})`);
await roomGuest.run('initialize()');assert.match(roomGuest.root.innerHTML,/class="shared-room"/);
assert.doesNotMatch(roomGuest.root.innerHTML,/ROOM_PRIVATE_ADDRESS/);
assert.doesNotMatch(roomGuest.root.innerHTML,/data-act="editEvent"/);assert.doesNotMatch(roomGuest.root.innerHTML,/data-act="makeShopping"/);
assert.match(roomHost.root.innerHTML,/data-act="makeShopping"/);
await roomGuest.run("perform('addDish',{name:'年越し豆腐',dishType:'dish',ingredients:[{name:'豆腐',qty:2,unit:'盒',manualBudget:300,purchaseLocation:'イオン'}],steps:'1. 洗う\\n2. 煮る'})");
const roomDishId=roomGuest.run('event.dishes[0].id');
await roomHost.run('initialize()');await roomHost.click({act:'vote',id:roomDishId});
assert.equal(roomHost.run('event.dishes[0].votes.length'),1);
await roomGuest.run('initialize()');await roomGuest.click({act:'toggleDish',id:roomDishId});
assert.equal(roomGuest.run('event.dishes[0].selected'),false); // server enforces host approval
await roomHost.click({act:'toggleDish',id:roomDishId});
await roomHost.run("perform('setPantry',{name:'豆腐',qty:1,unit:'盒',charged:false})");
assert.equal(roomHost.run('materialPlan(event).total'),150);
assert.match(roomHost.run('roomMaterials()'),/年越し豆腐/);
await roomHost.click({act:'makeShopping'});
const roomShoppingId=roomHost.run('event.shopping[0].id');
assert.equal(roomHost.run('event.shopping[0].qty'),1);
assert.equal(roomHost.run('event.shopping[0].store'),'イオン');
await roomGuest.run('initialize()');assert.match(roomGuest.root.innerHTML,/data-act="roomClaimShopping"/);
await roomGuest.click({act:'roomClaimShopping',id:roomShoppingId});
assert.equal(roomGuest.run('event.shopping[0].assigneeId'),roomGuestResponse.actorId);
await roomGuest.run(`perform('editShopping',{id:${JSON.stringify(roomShoppingId)},estimate:145,store:'イオン 志木'})`);
await roomGuest.run(`perform('buyItem',{id:${JSON.stringify(roomShoppingId)},actual:140,payerId:actorId})`);
await roomGuest.click({act:'claimDish',id:roomDishId});
assert.equal(roomGuest.run('event.dishes[0].ownerId'),roomGuestResponse.actorId);
assert.match(roomGuest.run('roomTasks()'),/1. 洗う/);
await roomGuest.click({act:'dishTask',id:roomDishId,status:'done'});
await roomHost.run('initialize()');
assert.equal(roomHost.run('event.shopping[0].actual'),140);
assert.equal(roomHost.run('event.dishes[0].taskStatus'),'done');
assert.match(roomHost.run('roomReminders()'),/规则检查/);assert.match(roomHost.run('roomReminders()'),/rules-v1/);assert.match(roomHost.run('roomReminders()'),/确定性计算/);
// Formal recipe approval makes requirements stale; purchased money/history survive rebuild.
await roomHost.run(`perform('editRecipe',{id:${JSON.stringify(roomDishId)},ingredients:[{id:event.dishes[0].ingredients[0].id,name:'豆腐',qty:4,unit:'盒',manualBudget:600,purchaseLocation:'イオン'}]})`);
assert.equal(roomHost.run('shoppingNeedsUpdate(event)'),false);
await roomHost.run(`perform('approveRecipe',{id:${JSON.stringify(roomDishId)}})`);
assert.equal(roomHost.run('shoppingNeedsUpdate(event)'),true);
await roomHost.click({act:'makeShopping'});
assert.equal(roomHost.run('event.shopping.find(x=>x.status==="bought").actual'),140);
assert.equal(roomHost.run('event.shopping.find(x=>x.status==="bought").store'),'イオン 志木');
assert.equal(roomHost.run('event.shopping.filter(x=>x.status!=="bought").reduce((a,x)=>a+x.qty,0)'),2);
const roomReload=roomSession(roomGuestResponse);await roomReload.run('initialize()');
assert.equal(roomReload.run('event.shopping.find(x=>x.status==="bought").actual'),140);
assert.equal(roomReload.run('event.dishes[0].taskStatus'),'done');
const roomAnon=await request(roomPath);assert.equal(roomAnon.guestWelcome,true);assert.equal(roomAnon.event,undefined);assert.ok(!JSON.stringify(roomAnon).includes('ROOM_PRIVATE'));
const roomOther=await request(roomPath+'/join',{body:{name:'Alex',lang:'en'}});
const roomPending=roomSession(roomOther);await roomPending.run('initialize()');assert.doesNotMatch(roomPending.root.innerHTML,/shared-room|ROOM_PRIVATE/);
await roomHost.run(`perform('approveMember',{id:${JSON.stringify(roomOther.actorId)}})`);
await roomPending.run('initialize()');assert.doesNotMatch(roomPending.root.innerHTML,/ROOM_PRIVATE_ALLERGY|ROOM_PRIVATE_ADDRESS/);
await roomHost.run("perform('setAddressVisible',{visible:true})");await roomReload.run('initialize()');assert.match(roomReload.root.innerHTML,/ROOM_PRIVATE_ADDRESS/);
for(const [language,label]of [['zh','料理活动共享房间'],['ja','料理会の共有ルーム'],['en','Shared cooking room']]){
 roomHost.run(`lang=${JSON.stringify(language)};render()`);assert.match(roomHost.root.innerHTML,new RegExp(label));
 for(const key of ['roomTitle','roomRules','roomDiet','roomClaimShopping'])assert.notEqual(roomHost.run(`t(${JSON.stringify(key)})`),key);
}
// Rendering is pure and integration styles do not alter the homepage source.
const roomBeforeRender=roomHost.run('JSON.stringify(event)');roomHost.run('homeScreen();roomMaterials();roomReminders();roomTasks()');assert.equal(roomHost.run('JSON.stringify(event)'),roomBeforeRender);
console.log('✅ Shared room: two isolated UI sessions, approval/privacy, menu votes, stock/forecast, shopping claim/payment, recipe rebuild, task completion, reload and three languages passed (no real browser).');

// Shared-event entry: never silently turn a server-unavailable creation into local sync.
const fileEntry=uiHarness({url:'file:///Users/lina/Desktop/minna_kitchen_app/index.html'});
await fileEntry.run('initialize()');await fileEntry.click({act:'create'});
assert.match(fileEntry.run('modal'),/http:\/\/localhost:3000\//);
assert.match(fileEntry.run('modal'),/npm start/);assert.match(fileEntry.run('modal'),/name="localOnly"/);
await submitUI(fileEntry,'create',{title:'No silent local',hostName:'A',capacity:'3',avatarPreset:'rat'});
assert.equal(fileEntry.run('event'),null);assert.equal(fileEntry.requests.length,0);
await submitUI(fileEntry,'create',{title:'Explicit local',hostName:'A',capacity:'3',avatarPreset:'rat',localOnly:'yes'});
assert.equal(fileEntry.run('isDemo'),true);assert.equal(fileEntry.run('inviteLink()'),'');
await fileEntry.click({act:'invite'});assert.doesNotMatch(fileEntry.run('modal'),/file:\/\//);
const downEntry=uiHarness({fetcher:async()=>{throw Error('offline')}});await downEntry.run('initialize()');
await submitUI(downEntry,'create',{title:'Server down',hostName:'A',avatarPreset:'rat'});assert.equal(downEntry.run('event'),null);
const sharedEntry=uiHarness({url:'http://192.168.1.20:3000/',fetcher:uiServerFetch});await sharedEntry.run('initialize()');await sharedEntry.click({act:'create'});
assert.match(sharedEntry.run('modal'),/创建服务器活动/);assert.doesNotMatch(sharedEntry.run('modal'),/name="localOnly"/);
await submitUI(sharedEntry,'create',{title:'Shared HTTP entry',hostName:'A',capacity:'3',avatarPreset:'rat',inviteMode:'review'});
assert.equal(sharedEntry.run('isDemo'),false);assert.match(sharedEntry.run('inviteLink()'),/^http:\/\/192\.168\.1\.20:3000\/\?e=/);
const sharedEntryGuest=uiHarness({url:sharedEntry.run('inviteLink()'),fetcher:uiServerFetch});await sharedEntryGuest.run('initialize()');
assert.match(sharedEntryGuest.run('modal'),/data-form="join"/);
await submitUI(sharedEntryGuest,'join',{name:'B',avatarPreset:'rabbit'});assert.equal(sharedEntryGuest.run('actor().status'),'pending');
await sharedEntry.run('initialize()');await sharedEntry.run(`perform('approveMember',{id:${JSON.stringify(sharedEntryGuest.run('actorId'))}})`);
await sharedEntryGuest.run('initialize()');assert.equal(sharedEntryGuest.run('actor().status'),'approved');
assert.equal(sharedEntryGuest.run('event.id'),sharedEntry.run('event.id'));
console.log('✅ Server entry: file/offline explicit local consent, no file invitation, HTTP server creation, LAN invite, independent guest join and organizer approval passed (handler integration).');

// Batch A: secure generation is exercised through the shared module source, not Math.random.
let secureCalls=[];
const secureVM=createContext({crypto:{getRandomValues(bytes){secureCalls.push(bytes.length);return globalThis.crypto.getRandomValues(bytes)}}});
runInContext(readFileSync(new URL('./logic.js',import.meta.url),'utf8').replaceAll('export ',''),secureVM);
assert.match(runInContext('uid()',secureVM),/^[a-f0-9]{32}$/);
assert.match(runInContext("accessToken('host')",secureVM),/^host_[a-f0-9]{64}$/);
assert.deepEqual(secureCalls,[16,32]);
const entropyMissing=createContext({});runInContext(readFileSync(new URL('./logic.js',import.meta.url),'utf8').replaceAll('export ',''),entropyMissing);assert.throws(()=>runInContext('uid()',entropyMissing));
const securityTokens=new Set(Array.from({length:500},()=>logic.accessToken('guest')));assert.equal(securityTokens.size,500);
assert.ok(!readFileSync(new URL('./logic.js',import.meta.url),'utf8').includes('Math.random()'));
const securityCreated=await request('/api/events',{body:{title:'Private household',hostName:'Owner',address:'SECURITY_PRIVATE_ADDRESS',inviteMode:'open',capacity:4}});
assert.equal(securityCreated.status,201);assert.match(securityCreated.event.id,/^[a-f0-9]{32}$/);assert.match(securityCreated.token,/^host_[a-f0-9]{64}$/);
assert.equal(securityCreated.event.visibility,'invite');assert.equal(securityCreated.event.inviteMode,'review');
const securityPath='/api/events/'+securityCreated.event.id;
const securityGuest=await request(securityPath+'/join',{body:{name:'Guest',role:'host',registered:true,contactVerified:true,accountId:'fake'}});
assert.equal(securityGuest.event.people[0].status,'pending');assert.equal(securityGuest.event.address,'');assert.match(securityGuest.token,/^guest_[a-f0-9]{64}$/);
const guestMember=runInContext(`db[${JSON.stringify(securityCreated.event.id)}].people.find(p=>p.id===${JSON.stringify(securityGuest.actorId)})`,serverContext);
assert.equal(guestMember.role,undefined);assert.equal(guestMember.accountId,undefined);assert.equal(guestMember.contactVerified,undefined);
const anonymousSecurity=await request(securityPath);assert.equal(anonymousSecurity.guestWelcome,true);assert.equal(anonymousSecurity.event,undefined);assert.ok(!JSON.stringify(anonymousSecurity).includes('SECURITY_PRIVATE_ADDRESS'));
assert.equal((await request(securityPath+'/action',{body:{type:'makeShopping',payload:{}}})).status,401);
assert.equal((await request(securityPath+'/action',{token:securityGuest.token,body:{type:'addDish',payload:{name:'Unauthorized'}}})).status,400);
assert.equal((await request(securityPath+'/action',{token:securityCreated.token,body:{type:'setInviteMode',payload:{mode:'open'}}})).status,400);
await request(securityPath+'/action',{token:securityCreated.token,body:{type:'approveMember',payload:{id:securityGuest.actorId}}});
assert.equal((await request(securityPath,{token:securityGuest.token})).event.address,'');
await request(securityPath+'/action',{token:securityCreated.token,body:{type:'setAddressVisible',payload:{visible:true}}});
assert.equal((await request(securityPath,{token:securityGuest.token})).event.address,'SECURITY_PRIVATE_ADDRESS');
await request(securityPath+'/action',{token:securityCreated.token,body:{type:'rejectMember',payload:{id:securityGuest.actorId}}});
assert.equal((await request(securityPath,{token:securityGuest.token})).event,undefined);
const verificationWrites=persistWrites;
for(const visibility of ['public','community']){
 const denied=await request('/api/events',{body:{title:'Forged account',visibility,registered:true,contactVerified:true,accountId:'fake'}});
 assert.equal(denied.status,403);assert.equal(denied.code,'VERIFIED_ACCOUNT_REQUIRED');
}
assert.equal(persistWrites,verificationWrites);
assert.equal((await request('/api/events',{body:{visibility:'invalid'}})).status,403);
// Legacy records and weak old credentials remain readable; they are not silently rotated.
const legacySecurity={id:'legacy-security',hostId:'old-owner',hostToken:'old-host-token',title:'Old private',address:'OLD_SECRET',inviteMode:'open',people:[{id:'old-owner',name:'Owner',token:'old-host-token',status:'approved'},{id:'old-guest',name:'Guest',token:'old-guest-token',status:'approved'}]};
serverContext.legacySecurity=legacySecurity;runInContext("db['legacy-security']=migrateDocument({'legacy-security':legacySecurity}).events['legacy-security']",serverContext);
const legacyBefore=JSON.stringify(legacySecurity),legacyPolicy=logic.normalizeEvent(legacySecurity);
assert.equal(JSON.stringify(legacySecurity),legacyBefore);assert.equal(legacyPolicy.visibility,'invite');assert.equal(legacyPolicy.hostToken,'old-host-token');
assert.equal((await request('/api/events/legacy-security',{token:'old-host-token'})).actorId,'old-owner');
assert.equal((await request('/api/events/legacy-security',{token:'old-guest-token'})).event.address,'');
const legacyJoin=await request('/api/events/legacy-security/join',{body:{name:'New guest'}});assert.equal(legacyJoin.event.people[0].status,'pending');
// Restricted visibility fails closed for new enrollment, even when forged claims are sent.
runInContext("db['legacy-security'].visibility='public'",serverContext);
assert.equal((await request('/api/events/legacy-security')).status,403);
assert.equal((await request('/api/events/legacy-security/join',{body:{name:'Fake registered',contactVerified:true,role:'host'}})).status,403);
assert.equal((await request('/api/events/legacy-security',{token:'old-host-token'})).actorId,'old-owner');
// Bounded per-socket limits, body type and browser-origin checks; forwarded-IP spoofing is ignored.
assert.equal((await request('/api/events',{body:{},headers:{'content-type':'text/plain'}})).status,415);
assert.equal((await request('/api/events',{body:{},headers:{origin:'https://attacker.invalid',host:'localhost:3000'}})).status,403);
assert.equal((await request('/api/events',{body:{},headers:{origin:'null',host:'localhost:3000'}})).status,403);
const limitWrites=persistWrites;
for(let i=0;i<20;i++)assert.equal((await request('/api/events',{ip:'rate-create',body:{title:'Rate test'}})).status,201);
const throttled=await request('/api/events',{ip:'rate-create',body:{},headers:{'x-forwarded-for':'another-ip'}});assert.equal(throttled.status,429);assert.equal(throttled.code,'RATE_LIMITED');assert.equal(persistWrites,limitWrites+20);
assert.equal((await request('/api/events',{ip:'other-client',body:{}})).status,201);
for(let i=0;i<40;i++)assert.equal((await request('/api/events/does-not-exist/join',{ip:'missing-join',body:{name:'A'}})).status,404);
// Existing-event enrollment is rate limited independently of seat validation.
for(let i=0;i<40;i++)await request(securityPath+'/join',{ip:'rate-join',body:{name:''}});
assert.equal((await request(securityPath+'/join',{ip:'rate-join',body:{name:'A'}})).status,429);
assert.equal((await request(securityPath,{headers:{'x-access-token':'x'.repeat(513)}})).status,401);
for(let i=0;i<300;i++)assert.equal((await request('/api/health',{ip:'rate-api'})).status,200);
assert.equal((await request('/api/health',{ip:'rate-api'})).status,429);
console.log('✅ Batch A: secure entropy/fail-closed tokens, legacy credentials, private-home review, privacy, forged account rejection, unavailable verified enrollment, request guards and rate limits passed.');
// Additional Batch A negative cases: event-bound credentials, limits expiry/capacity and atomic rejection.
assert.equal((await request('/api/events/legacy-security',{token:securityCreated.token})).status,403);
const beforeHugeWrites=persistWrites;
assert.equal((await request('/api/events',{body:{title:'x'.repeat(150001)}})).status,413);assert.equal(persistWrites,beforeHugeWrites);
runInContext("limit.get(JSON.stringify(['rate-create','create'])).until=Date.now()-1",serverContext);
assert.equal((await request('/api/events',{ip:'rate-create',body:{}})).status,201);
runInContext("globalThis.savedSecurityLimits=new Map(limit);limit.clear();for(let n=0;n<10000;n++)limit.set('capacity-'+n,{count:1,until:Date.now()+60000})",serverContext);
const capacityWrites=persistWrites;
assert.equal((await request('/api/events',{ip:'overflow-limiter',body:{}})).status,503);assert.equal(persistWrites,capacityWrites);
runInContext("limit.clear();for(const [key,value]of savedSecurityLimits)limit.set(key,value)",serverContext);
const privateSnapshot=await request(securityPath,{token:securityCreated.token});
const failedVisibility=await request(securityPath+'/action',{token:securityCreated.token,body:{type:'setEvent',payload:{visibility:'public',expectedVersion:privateSnapshot.event.detailsVersion}}});
assert.equal(failedVisibility.status,403);
assert.equal((await request(securityPath,{token:securityCreated.token})).event.visibility,'invite');
console.log('✅ Batch A limits: cross-event token denial, payload bounds, window expiry, bounded limiter memory and atomic visibility denial passed.');

// B1: no provider is configured; verified users below are explicit trusted-adapter
// fixtures for permission tests, never a simulated email flow or production bypass.
const b1Created=await request('/api/events',{body:{title:'B1 private',hostName:'Host',capacity:5,inviteMode:'review'},raw:true});
assert.equal(b1Created.status,201);assert.equal(b1Created.token,undefined);assert.equal(b1Created.event.hostToken,undefined);
assert.match(b1Created.responseHeaders['set-cookie'],/HttpOnly; SameSite=Strict/);
const b1Host=b1Created.responseHeaders['set-cookie'].match(/mk_session=([^;]+)/)[1],b1Path='/api/events/'+b1Created.event.id;
const b1Invite=b1Created.inviteToken;
assert.equal((await request(b1Path,{invite:false})).status,404);
assert.equal((await request(b1Path+'/join',{body:{name:'No invite'},invite:false})).status,403);
const b1Guest=await request(b1Path+'/join?invite='+b1Invite,{body:{name:'Guest'}});
assert.equal(b1Guest.event.people[0].status,'pending');
await request(b1Path+'/action',{token:b1Host,body:{type:'approveMember',payload:{id:b1Guest.actorId}}});
assert.equal((await request(b1Path,{token:b1Guest.token,invite:false})).actorId,b1Guest.actorId);
assert.equal((await request(roomPath,{token:b1Guest.token,invite:false})).status,404);
const noCsrfWrites=persistWrites;
assert.equal((await request(b1Path+'/action',{token:b1Host,body:{type:'addDish',payload:{name:'CSRF'}},headers:{'x-csrf-token':''}})).status,403);
assert.equal(persistWrites,noCsrfWrites);
const b1HostInfo=await request('/api/auth/session',{token:b1Host});assert.equal(b1HostInfo.user,null);assert.equal(b1HostInfo.sessions.length,1);
assert.ok(b1HostInfo.expiresAt>Date.now());assert.equal(b1HostInfo.csrf,sessionSecurity.csrfFor(b1Host));
const b1DeniedRevoke=await request('/api/auth/revoke',{token:b1Host,body:{sessionId:(await request('/api/auth/session',{token:b1Guest.token})).sessions[0].id}});
assert.equal(b1DeniedRevoke.status,403);
const rotateWrites=persistWrites;
const badRotate=await request(b1Path+'/invite',{token:b1Host,body:{expectedVersion:0}});assert.equal(badRotate.status,409);assert.equal(persistWrites,rotateWrites);
const rotated=await request(b1Path+'/invite',{token:b1Host,body:{expectedVersion:b1Created.event.inviteVersion}});
assert.equal(rotated.status,200);assert.notEqual(rotated.inviteToken,b1Invite);
assert.equal((await request(b1Path+'/join?invite='+b1Invite,{body:{name:'Old link'},invite:false})).status,403);
assert.equal((await request(b1Path+'?invite='+b1Invite,{invite:false})).status,404);
assert.equal((await request(b1Path,{token:b1Guest.token,invite:false})).actorId,b1Guest.actorId); // no removal of approved members
const newInviteMember=await request(b1Path+'/join?invite='+rotated.inviteToken,{body:{name:'New link'},invite:false});assert.equal(newInviteMember.status,201);
runInContext(`db[${JSON.stringify(b1Created.event.id)}].inviteExpiresAt=Date.now()-1`,serverContext);
assert.equal((await request(b1Path+'/join?invite='+rotated.inviteToken,{body:{name:'Expired link'},invite:false})).status,403);
await request(b1Path+'/action',{token:b1Host,body:{type:'rejectMember',payload:{id:b1Guest.actorId}}});
assert.equal((await request(b1Path,{token:b1Guest.token,invite:false})).status,404);
assert.equal((await request(b1Path+'/action',{token:b1Guest.token,body:{type:'addDish',payload:{name:'Removed'}},invite:false})).status,401);
// Revocation is rechecked after asynchronous bodies arrive.
let resumeRotation;const rotationGate=new Promise(resolve=>resumeRotation=resolve);
const slowRotate=request(b1Path+'/invite',{token:b1Host,body:{expectedVersion:rotated.event.inviteVersion},beforeBody:()=>rotationGate});
const loggedOut=await request('/api/auth/logout',{token:b1Host,body:{}});assert.equal(loggedOut.status,200);assert.match(loggedOut.responseHeaders['set-cookie'],/Max-Age=0/);
resumeRotation();assert.equal((await slowRotate).status,403);
assert.equal((await request('/api/auth/session',{token:b1Host})).authenticated,false);
assert.equal((await request(b1Path+'/action',{token:b1Host,body:{type:'makeShopping',payload:{}},invite:false})).status,401);
const authClosedWrites=persistWrites;
assert.equal((await request('/api/auth/login',{body:{email:'not-sent@example.invalid'}})).status,501);
assert.equal((await request('/api/auth/verify',{body:{emailVerified:true,userId:'forged'}})).status,501);
assert.equal(persistWrites,authClosedWrites);
// Model a future provider's independently verified assertion only in isolated memory.
serverContext.b1Verified={issuer:'verified-provider-adapter',provider:'test-fixture',subject:'verified-1',email:'verified@example.invalid',emailVerified:true,displayName:'Verified member'};
const verifiedCookie=runInContext("(()=>{const id=acceptVerifiedIdentity(state,b1Verified);return issueSession(state,null,id).raw})()",serverContext);
const secondAccountCookie=runInContext("issueSession(state,null,acceptVerifiedIdentity(state,{...b1Verified,subject:'verified-2'})).raw",serverContext);
const unverifiedCookie=runInContext("(()=>{const issued=issueSession(state);state.accounts['unverified']={id:'unverified',emailVerified:false};issued.value.accountId='unverified';return issued.raw})()",serverContext);
const publicCreated=await request('/api/events',{token:verifiedCookie,body:{...b2PublishedFixture,title:'Verified public fixture',visibility:'public',hostName:'Spoofed name',capacity:5,inviteMode:'review'}});
assert.equal(publicCreated.status,201);assert.equal(publicCreated.event.people[0].name,'Verified member');
const publicPath='/api/events/'+publicCreated.event.id;
assert.equal((await request(publicPath+'/join',{token:unverifiedCookie,body:{name:'Unverified',emailVerified:true}})).status,403);
assert.equal((await request(publicPath+'/join',{token:newInviteMember.token,body:{name:'Guest'}})).status,403);
const accountJoined=await request(publicPath+'/join',{token:secondAccountCookie,body:{name:'Fake name',accountId:'someone-else',emailVerified:false}});
assert.equal(accountJoined.status,201);assert.equal(accountJoined.event.people[0].name,'Verified member');
assert.equal((await request('/api/auth/profile',{token:accountJoined.token,body:{displayName:'Updated profile',emailVerified:false,email:'forged'}})).status,200);
const updatedAccount=await request('/api/auth/session',{token:accountJoined.token});assert.equal(updatedAccount.user.displayName,'Updated profile');assert.equal(updatedAccount.user.emailVerified,true);assert.equal(updatedAccount.user.email,'verified@example.invalid');
assert.equal((await request('/api/auth/profile',{token:newInviteMember.token,body:{displayName:'No account'}})).status,403);
const selfRevoke=await request('/api/auth/revoke',{token:accountJoined.token,body:{sessionId:updatedAccount.sessions.find(s=>s.current).id}});assert.equal(selfRevoke.status,200);
assert.equal((await request(publicPath,{token:accountJoined.token})).status,403);
// Session lifetime is enforced by the server, not just cookie Max-Age.
const expiring=runInContext('issueSession(state).raw',serverContext);
runInContext(`state.sessions[digest(${JSON.stringify(expiring)})].expiresAt=Date.now()-1`,serverContext);
assert.equal((await request('/api/auth/session',{token:expiring})).authenticated,false);
let secureHeader;sessionSecurity.setSessionCookie({setHeader(k,v){secureHeader=v}},'session_'+'a'.repeat(64),true,Date.now()+60000);assert.match(secureHeader,/; Secure$/);
// One-time legacy migration preserves all business records and writes hashes only.
const migrationSource={id:'b1-old',hostId:'owner-old',hostToken:'old-credential',people:[{id:'owner-old',token:'old-credential',status:'approved'}],dishes:[{id:'d-old',name:'Tofu',ingredients:[{id:'i-old',name:'Tofu',qty:2,unit:'box'}]}],shopping:[{id:'s-old',name:'Tofu',qty:1,unit:'box',status:'bought',actual:280,payerId:'owner-old'}],pantry:[],expenses:[]};
const migrationSourceJSON=JSON.stringify(migrationSource),migratedDoc=sessionSecurity.migrateDocument({'b1-old':migrationSource});
assert.equal(JSON.stringify(migrationSource),migrationSourceJSON);assert.deepEqual(migratedDoc.events['b1-old'].shopping,migrationSource.shopping);assert.deepEqual(migratedDoc.events['b1-old'].dishes,migrationSource.dishes);assert.equal(migratedDoc.events['b1-old'].people[0].token,undefined);
serverContext.b1Old=migratedDoc.events['b1-old'];runInContext("db['b1-old']=b1Old",serverContext);
const migratedCookieResult=await request('/api/auth/migrate',{body:{eventId:'b1-old',token:'old-credential'},raw:true});assert.equal(migratedCookieResult.status,200);assert.equal(migratedCookieResult.token,undefined);
const migratedCookie=migratedCookieResult.responseHeaders['set-cookie'].match(/mk_session=([^;]+)/)[1];
assert.equal((await request('/api/auth/migrate',{body:{eventId:'b1-old',token:'old-credential'},raw:true})).status,401);
assert.equal((await request('/api/events/b1-old',{token:migratedCookie})).event.shopping[0].actual,280);
const activeJSON=files.get('/isolated/events.json');
for(const raw of [migratedCookie,'old-credential',rotated.inviteToken,accountJoined.token,publicCreated.token])assert.ok(!activeJSON.includes(raw));
assert.ok(!/"(?:hostToken|token)"\s*:/.test(activeJSON));
// Save failures must not issue a cookie or commit migration/revocation.
serverContext.b1OldFail=sessionSecurity.migrateDocument({'b1-old-fail':{...migrationSource,id:'b1-old-fail'}}).events['b1-old-fail'];runInContext("db['b1-old-fail']=b1OldFail",serverContext);
persistenceFailure='rename';const migrationFailure=await request('/api/auth/migrate',{body:{eventId:'b1-old-fail',token:'old-credential'},raw:true});persistenceFailure=null;
assert.equal(migrationFailure.status,500);assert.equal(migrationFailure.responseHeaders['set-cookie'],undefined);
assert.equal((await request('/api/auth/migrate',{body:{eventId:'b1-old-fail',token:'old-credential'},raw:true})).status,200);
// Current server-backed UI stores no member credentials or private event snapshot.
assert.equal(sharedEntry.storage.get('mk_token_'+sharedEntry.run('event.id')),undefined);assert.equal(sharedEntry.storage.get('mk_event_'+sharedEntry.run('event.id')),undefined);
console.log('✅ B1: HttpOnly cookie/CSRF, expiry/logout/revoke, asynchronous revocation, invitation rotation/expiry, guest/account isolation, trusted verified fixtures, hash-only migration, business-data retention and save failures passed. Email provider remains UNCONFIGURED.');
// File migration CLI is a dry run by default and refuses to overwrite either side.
const {mkdtempSync,writeFileSync,statSync}=await import('node:fs');
const {tmpdir}=await import('node:os');
const {spawnSync}=await import('node:child_process');
const migrationFolder=mkdtempSync(join(tmpdir(),'minna-b1-migration-')),oldFile=join(migrationFolder,'events.json'),newFile=join(migrationFolder,'secure.json');
writeFileSync(oldFile,JSON.stringify({'b1-old':migrationSource}));
const cliPath=fileURLToPath(new URL('./migrate-security-store.mjs',import.meta.url));
assert.equal(spawnSync(process.execPath,[cliPath,'--source',oldFile,'--target',newFile]).status,0);
assert.equal((await import('node:fs')).existsSync(newFile),false);
assert.equal(spawnSync(process.execPath,[cliPath,'--source',oldFile,'--target',newFile,'--write']).status,0);
assert.equal(readFileSync(oldFile,'utf8'),JSON.stringify({'b1-old':migrationSource}));
assert.equal(statSync(newFile).mode&0o777,0o600);
assert.deepEqual(JSON.parse(readFileSync(newFile)).events['b1-old'].shopping,migrationSource.shopping);
assert.notEqual(spawnSync(process.execPath,[cliPath,'--source',oldFile,'--target',newFile,'--write']).status,0);
// A new handler can reload the persisted security document after a process restart.
let restartHandler;
const restartContext=createContext({...logic,...sessionSecurity,...googleAuthModule,...translationModule,...assistantModule,...assistantDiagnosticsModule,structuredClone,URL,console,dirname,join,extname,resolve,realpathSync,fileURLToPath,
 process:{env:{SECURE_DB_FILE:'/isolated/events.json',DB_FILE:'/isolated/legacy.json'}},mkdirSync(){},
 readFileSync:path=>{if(files.has(path))return files.get(path);const e=new Error('missing');e.code='ENOENT';throw e;},
 createServer:handler=>{restartHandler=handler;return {listen(){}}}});
runInContext(serverSource.replace(/^import .*;\n/gm,'').replaceAll('import.meta.url',JSON.stringify(new URL('./server.js',import.meta.url).href)),restartContext);
let restartReply;
await restartHandler({url:'/api/events/b1-old',method:'GET',headers:{cookie:'mk_session='+migratedCookie},socket:{remoteAddress:'reload'}},{setHeader(){},writeHead(){},end(data){restartReply=JSON.parse(data)}});
assert.equal(restartReply.event.shopping[0].actual,280);
console.log('✅ B1 migration: non-overwriting dry-run/write CLI, 0600 store, original data retention and persisted-session restart passed.');
// Actual frontend legacy migration removes script-readable credentials and reloads by Cookie.
const browserOld={...migrationSource,id:'b1-browser-old',hostToken:'b1-browser-old-proof',people:[{id:'owner-old',name:'Old owner',status:'approved',token:'b1-browser-old-proof'}]};
serverContext.browserOld=browserOld;runInContext("db['b1-browser-old']=scrubEvent(browserOld);db['b1-browser-old'].legacyInviteAllowed=true",serverContext);
const browserOldStorage=new Map([['mk_token_b1-browser-old','b1-browser-old-proof'],['mk_mode_b1-browser-old','server'],['mk_event_b1-browser-old',JSON.stringify(publicView(browserOld,browserOld.people[0]))]]);
const migratedBrowser=uiHarness({url:'http://localhost:3000/?e=b1-browser-old',storage:browserOldStorage,fetcher:uiServerFetch});await migratedBrowser.run('initialize()');
assert.equal(migratedBrowser.run('event.id'),'b1-browser-old');assert.equal(migratedBrowser.run('token'),null);assert.equal(browserOldStorage.get('mk_token_b1-browser-old'),undefined);assert.equal(browserOldStorage.get('mk_event_b1-browser-old'),undefined);
const migratedBrowserReload=uiHarness({url:'http://localhost:3000/?e=b1-browser-old',storage:browserOldStorage,fetcher:uiServerFetch});await migratedBrowserReload.run('initialize()');assert.equal(migratedBrowserReload.run('event.shopping[0].actual'),280);
await migratedBrowserReload.click({act:'sessionSettings'});assert.match(migratedBrowserReload.run('modal'),/data-act="logout"/);
await migratedBrowserReload.click({act:'logout'});assert.equal(migratedBrowserReload.run('event'),null);
const afterBrowserLogout=uiHarness({url:'http://localhost:3000/?e=b1-browser-old',storage:browserOldStorage,fetcher:uiServerFetch});await afterBrowserLogout.run('initialize()');assert.equal(afterBrowserLogout.run('event'),null);
console.log('✅ B1 frontend: one-time migration clears localStorage credentials, cookie reload retains purchases, settings/logout clears membership access.');
// Explicit account linking proves both identities; a new account session recovers
// only the linked activity without rotating dish/purchase/member IDs.
const linkFixture=await request('/api/events',{body:{title:'Account-link fixture',hostName:'Guest host'}});
serverContext.linkCookie=linkFixture.token;
const linkAccountCookie=runInContext("(()=>{const old=liveSession(state,linkCookie);const accountId=acceptVerifiedIdentity(state,{issuer:'verified-provider-adapter',provider:'test-fixture',subject:'link-owner',email:'link@example.invalid',emailVerified:true});return issueSession(state,old,accountId).raw})()",serverContext);
assert.equal((await request('/api/auth/link-event',{token:newInviteMember.token,body:{eventId:linkFixture.event.id}})).status,403);
assert.equal((await request('/api/auth/link-event',{token:linkAccountCookie,body:{eventId:linkFixture.event.id}})).status,200);
serverContext.linkAccountCookie=linkAccountCookie;
const newAccountLogin=runInContext('issueSession(state,null,liveSession(state,linkAccountCookie).accountId).raw',serverContext);
assert.equal((await request('/api/events/'+linkFixture.event.id,{token:newAccountLogin,invite:false})).actorId,linkFixture.actorId);
assert.equal((await request(roomPath,{token:newAccountLogin,invite:false})).status,404);
console.log('✅ B1 account boundary: explicit dual-proof event linking and account-session recovery passed with isolated trusted identity fixtures.');

// Google OAuth uses an injected SDK boundary only in tests. No real Google login
// or environment secrets are loaded by this regression harness.
const googleFixtureEnv={APP_ORIGIN:'http://localhost:3000',SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test_fixture'};
assert.equal(googleAuthModule.googleConfiguration({...googleFixtureEnv,SUPABASE_URL:'https://fixture.supabase.co/rest/v1/'}).supabase,'https://fixture.supabase.co');
assert.equal(googleAuthModule.googleConfiguration({...googleFixtureEnv,SUPABASE_URL:'https://supabase.com/dashboard/project/example'}).configured,false);
assert.deepEqual(googleAuthModule.googleConfiguration({...googleFixtureEnv,SUPABASE_PUBLISHABLE_KEY:'sb_secret_fixture'}).fields,['SUPABASE_PUBLISHABLE_KEY']);
assert.deepEqual(googleAuthModule.googleConfiguration({...googleFixtureEnv,APP_ORIGIN:''}).fields,['APP_ORIGIN']);
assert.equal(googleAuthModule.safeReturnPath('https://attacker.invalid/','http://localhost:3000'),'/?account=1');
const googleUserA={id:'11111111-1111-4111-8111-111111111111',email:'oauth-a@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z',is_anonymous:false,identities:[{provider:'google'}],user_metadata:{full_name:'Google fixture A'}};
const googleUserB={...googleUserA,id:'22222222-2222-4222-8222-222222222222',email:'oauth-b@example.invalid',user_metadata:{full_name:'Google fixture B'}};
let googleNextUser=googleUserA,googleVerifyFailure=false,googleSdkCalls=[];
function fixtureGoogleClient(url,key,options){
 const user=structuredClone(googleNextUser);googleSdkCalls.push({method:'createClient',url,options});
 assert.equal(key,googleFixtureEnv.SUPABASE_PUBLISHABLE_KEY);assert.equal(options.auth.flowType,'pkce');assert.equal(options.auth.persistSession,false);assert.equal(options.auth.autoRefreshToken,false);
 return {auth:{
  async signInWithOAuth(args){googleSdkCalls.push({method:'signInWithOAuth',args});return {data:{url:'https://fixture.supabase.co/auth/v1/authorize?provider=google&code_challenge=fixture&code_challenge_method=s256',flowId:'sdk-flow-fixture'}}},
  async exchangeCodeForSession(code,args){googleSdkCalls.push({method:'exchangeCodeForSession',code,args});if(code!=='valid-fixture-code')return {error:Error('invalid')};return {data:{session:{access_token:'test-provider-access-must-not-persist',refresh_token:'test-refresh-must-not-persist'}}}},
  async getUser(token){googleSdkCalls.push({method:'getUser'});assert.equal(token,'test-provider-access-must-not-persist');return googleVerifyFailure?{error:Error('private-provider-error-should-not-leak')}:{data:{user}}},
  stopAutoRefresh(){}
 }};
}
let fixtureClock=1000;
const googleUnit=googleAuthModule.createGoogleAuth({env:googleFixtureEnv,clientFactory:fixtureGoogleClient,clock:()=>fixtureClock});
const googleStartReq={headers:{host:'localhost:3000'}};
const googleUnitStart=await googleUnit.begin(googleStartReq,{returnTo:'//attacker.invalid'});
assert.match(googleUnitStart.cookie,/HttpOnly; SameSite=Lax; Max-Age=300/);
const unitFlowCookie=googleUnitStart.cookie.split(';')[0];
assert.equal((await googleUnit.complete({headers:{host:'localhost:3000',cookie:unitFlowCookie},url:'/api/auth/callback?code=valid-fixture-code'})).returnTo,'/?account=1');
await assert.rejects(()=>googleUnit.complete({headers:{host:'localhost:3000',cookie:unitFlowCookie},url:'/api/auth/callback?code=valid-fixture-code'}),e=>e.code==='GOOGLE_FLOW_INVALID');
assert.ok(googleSdkCalls.some(x=>x.method==='getUser'));
assert.ok(googleSdkCalls.some(x=>x.method==='exchangeCodeForSession'&&x.args.flowId==='sdk-flow-fixture'));
const expiringFlow=await googleUnit.begin(googleStartReq,{});fixtureClock+=300001;
await assert.rejects(()=>googleUnit.complete({headers:{host:'localhost:3000',cookie:expiringFlow.cookie.split(';')[0]},url:'/api/auth/callback?code=valid-fixture-code'}),e=>e.code==='GOOGLE_FLOW_INVALID');
const cancelFlow=await googleUnit.begin(googleStartReq,{});assert.equal(googleUnit.cancel({headers:{cookie:cancelFlow.cookie.split(';')[0]}}),true);
await assert.rejects(()=>googleUnit.complete({headers:{host:'localhost:3000',cookie:cancelFlow.cookie.split(';')[0]},url:'/api/auth/callback?code=valid-fixture-code'}));
await assert.rejects(()=>googleUnit.begin({headers:{host:'localhost:5500'}},{}),e=>e.code==='GOOGLE_ORIGIN_MISMATCH');
const capAdapter=googleAuthModule.createGoogleAuth({env:googleFixtureEnv,clientFactory:fixtureGoogleClient});
const capStarts=await Promise.allSettled(Array.from({length:201},()=>capAdapter.begin(googleStartReq,{})));
assert.equal(capStarts.filter(x=>x.status==='fulfilled').length,200);assert.equal(capStarts.filter(x=>x.status==='rejected').length,1);
// Wire the same real server routes to a fixture of the external SDK, not a fake
// /verify endpoint or browser-supplied user ID. Production never injects this.
serverContext.fixtureGoogleAdapter=googleAuthModule.createGoogleAuth({env:googleFixtureEnv,clientFactory:fixtureGoogleClient});
runInContext('Object.assign(googleAuth,fixtureGoogleAdapter)',serverContext);
const googleHostHeaders={host:'localhost:3000'};
async function beginGoogle(token,extra={}){return request('/api/auth/login',{token,body:{returnTo:'/',...extra},headers:googleHostHeaders,raw:true});}
async function finishGoogle(start,code='valid-fixture-code'){const cookie=start.responseHeaders['set-cookie'].split(';')[0];return request('/api/auth/callback?code='+code,{headers:{...googleHostHeaders,cookie},invite:false,raw:true});}
function callbackSession(reply){const headers=reply.responseHeaders['set-cookie'];return (Array.isArray(headers)?headers:[]).find(x=>x.startsWith('mk_session='))?.match(/mk_session=([^;]*)/)[1];}
const googleGuestHost=await request('/api/events',{body:{title:'Google account recovery fixture',hostName:'Original guest',capacity:4}});
const googleEventPath='/api/events/'+googleGuestHost.event.id;
googleNextUser=googleUserA;
const googleStart=await beginGoogle(googleGuestHost.token,{bindEventId:googleGuestHost.event.id,userId:'forged',email:'forged@example.invalid'});
assert.equal(googleStart.status,200);assert.equal(googleStart.token,undefined);
const googleFinished=await finishGoogle(googleStart);assert.equal(googleFinished.status,303);assert.equal(googleFinished.responseHeaders.location,'/?account=1');
const googleAccountA=callbackSession(googleFinished);assert.ok(googleAccountA);assert.equal(googleFinished.token,undefined);
const googleInfoA=await request('/api/auth/session',{token:googleAccountA});
assert.equal(googleInfoA.user.email,googleUserA.email);assert.ok(googleInfoA.events.some(e=>e.id===googleGuestHost.event.id&&e.role==='host'));
assert.equal((await request(googleEventPath,{token:googleAccountA,invite:false})).actorId,googleGuestHost.actorId);
assert.equal((await request(googleEventPath,{token:googleGuestHost.token,invite:false})).status,404);
// Account B cannot inherit A's membership map by switching accounts in one browser.
googleNextUser=googleUserB;
const switched=await finishGoogle(await beginGoogle(googleAccountA));const googleAccountB=callbackSession(switched);assert.ok(googleAccountB);
assert.equal((await request('/api/auth/session',{token:googleAccountB})).user.email,googleUserB.email);
assert.equal((await request(googleEventPath,{token:googleAccountB,invite:false})).status,404);
assert.ok(!(await request('/api/auth/session',{token:googleAccountB})).events.some(e=>e.id===googleGuestHost.event.id));
// Even a malformed legacy session map must not grant another account's activity.
serverContext.googleAccountB=googleAccountB;serverContext.googleGuestHost=googleGuestHost;
runInContext('liveSession(state,googleAccountB).memberships[googleGuestHost.event.id]=googleGuestHost.actorId',serverContext);
assert.equal((await request(googleEventPath,{token:googleAccountB,invite:false})).status,404);
assert.equal((await request('/api/auth/link-event',{token:googleAccountB,body:{eventId:googleGuestHost.event.id}})).status,403);
// Signing in again with the same provider subject recovers management permissions.
await request('/api/auth/logout',{token:googleAccountB,body:{}});googleNextUser=googleUserA;
const loginAgain=await finishGoogle(await beginGoogle());const recoveredCookie=callbackSession(loginAgain);
assert.equal((await request(googleEventPath,{token:recoveredCookie,invite:false})).actorId,googleGuestHost.actorId);
assert.equal((await request('/api/auth/session',{token:recoveredCookie})).user.id,googleInfoA.user.id);
const callbackWrites=persistWrites;
const replay=await finishGoogle(googleStart);assert.match(replay.responseHeaders.location,/authError=GOOGLE_FLOW_INVALID/);assert.equal(persistWrites,callbackWrites);
// Provider lookup failures and unverified/non-Google identities cannot create accounts.
googleVerifyFailure=true;const verifyFailed=await finishGoogle(await beginGoogle());googleVerifyFailure=false;
assert.match(verifyFailed.responseHeaders.location,/authError=GOOGLE_VERIFY_FAILED/);assert.ok(!JSON.stringify(verifyFailed).includes('private-provider-error'));
googleNextUser={...googleUserA,email_confirmed_at:null,user_metadata:{email_verified:true}};
const unverifiedGoogle=await finishGoogle(await beginGoogle());assert.match(unverifiedGoogle.responseHeaders.location,/authError=GOOGLE_IDENTITY_INVALID/);
googleNextUser={...googleUserA,identities:[{provider:'email'}]};assert.match((await finishGoogle(await beginGoogle())).responseHeaders.location,/authError=GOOGLE_IDENTITY_INVALID/);
googleNextUser=googleUserA;
// A revoked original session cannot be revived via an already-started OAuth flow.
const staleLogin=await beginGoogle(recoveredCookie);await request('/api/auth/logout',{token:recoveredCookie,body:{}});
assert.match((await finishGoogle(staleLogin)).responseHeaders.location,/authError=GOOGLE_ORIGINAL_SESSION_LOST/);
// Disk failure after real-provider boundary succeeds still commits no account/session.
const safeLogin=await beginGoogle();const dbBeforeOAuthFailure=files.get('/isolated/events.json');persistenceFailure='rename';
const loginSaveFailure=await finishGoogle(safeLogin);persistenceFailure=null;assert.match(loginSaveFailure.responseHeaders.location,/authError=SAVE_FAILED/);assert.equal(callbackSession(loginSaveFailure),undefined);assert.equal(files.get('/isolated/events.json'),dbBeforeOAuthFailure);
const storedOAuth=files.get('/isolated/events.json');assert.ok(!storedOAuth.includes('test-provider-access-must-not-persist'));assert.ok(!storedOAuth.includes('test-refresh-must-not-persist'));
// Frontend login entry uses the API then browser navigation; no SDK/key in app.js.
const googleUi=uiHarness({fetcher:uiServerFetch});await googleUi.run('initialize()');
let googleNavigation='';googleUi.context.location.assign=url=>googleNavigation=url;
assert.match(googleUi.root.innerHTML,/Googleでログイン/);await googleUi.click({act:'googleLogin'});
assert.match(googleNavigation,/^https:\/\/fixture\.supabase\.co\/auth\/v1\/authorize/);
assert.ok(!appSource.includes('sb_publishable_'));assert.ok(!appSource.includes('sb_secret_'));
console.log('✅ Google OAuth: official-SDK contract/PKCE/getUser boundary, callback cookies, expiry/replay, identity checks, guest binding, account switching, re-login recovery, revoked flows, save failures and UI entry passed with injected provider fixtures. Real Google login not claimed.');
// Known project REST endpoint input must not produce a misleading unconfigured error.
const restConfiguredAdapter=googleAuthModule.createGoogleAuth({env:{...googleFixtureEnv,SUPABASE_URL:'https://fixture.supabase.co/rest/v1'},clientFactory:fixtureGoogleClient});
assert.equal(restConfiguredAdapter.configured,true);assert.equal(restConfiguredAdapter.ready,true);
assert.match((await restConfiguredAdapter.begin(googleStartReq,{})).url,/^https:\/\/fixture\.supabase\.co\/auth\/v1\/authorize/);
// Forged binding cannot transfer an already-bound activity to a different Google user.
googleNextUser=googleUserA;const stableA=callbackSession(await finishGoogle(await beginGoogle()));assert.ok(stableA);
googleNextUser=googleUserB;const badBindingStart=await beginGoogle(stableA,{bindEventId:googleGuestHost.event.id});const beforeWrongBinding=files.get('/isolated/events.json');
const badBindingFinish=await finishGoogle(badBindingStart);assert.match(badBindingFinish.responseHeaders.location,/authError=GOOGLE_BINDING_DENIED/);assert.equal(files.get('/isolated/events.json'),beforeWrongBinding);assert.equal((await request(googleEventPath,{token:stableA,invite:false})).actorId,googleGuestHost.actorId);
// Missing configuration/dependencies report safe fields/codes, never any key value.
const missingAuth=googleAuthModule.createGoogleAuth({env:{}});await assert.rejects(()=>missingAuth.begin(googleStartReq,{}),e=>e.code==='GOOGLE_NOT_CONFIGURED'&&e.message.includes('SUPABASE_URL'));
console.log('✅ Google login diagnostics: REST-root normalization, field-only configuration errors and cross-account ownership-transfer rejection passed.');

// B2: public discovery uses actual saved events; identities are isolated provider
// fixtures from the B1 adapter tests, not a claim of two real Google browsers.
let b2CookieA=stableA;googleNextUser=googleUserB;
let b2CookieB=callbackSession(await finishGoogle(await beginGoogle()));
async function b2Create(body){const r=await request('/api/events',{token:b2CookieA,body});if(r.status===201)b2CookieA=r.token;return r;}
const b2Base={title:'B2 一緒に年越し料理',description:'一緒に材料を準備し、調理して食卓を囲みます。',datetime:'2099-12-31T17:00',area:'埼玉県志木市',station:'志木駅',venueType:'privateHome',address:'B2_PRIVATE_ADDRESS_123',visibility:'public',publicationStatus:'published',sharedCooking:true,cuisineTheme:'B2年越し共同料理',languages:['ja','zh','en'],budget:5000,capacity:3,inviteMode:'open'};
const b2Public=await b2Create(b2Base);assert.equal(b2Public.status,201);assert.equal(b2Public.event.inviteMode,'review');
const b2Id=b2Public.event.id,b2Path='/api/events/'+b2Id,b2PublicPath='/api/public-events/'+b2Id;
const b2Private=await b2Create({...b2Base,title:'B2_PRIVATE_UNLISTED',visibility:'invite'});assert.equal(b2Private.status,201);
const b2Draft=await b2Create({...b2Base,title:'B2_DRAFT_UNLISTED',publicationStatus:'draft'});assert.equal(b2Draft.status,201);
const b2Catalogue=await request('/api/public-events?theme='+encodeURIComponent(b2Base.cuisineTheme));
assert.equal(b2Catalogue.status,200);assert.ok(b2Catalogue.items.some(x=>x.id===b2Id));
assert.ok(!b2Catalogue.items.some(x=>[b2Private.event.id,b2Draft.event.id].includes(x.id)));
const publicDump=JSON.stringify(b2Catalogue);for(const forbidden of ['B2_PRIVATE_ADDRESS_123','legacyCredentialHash','inviteHash','accountId','allergies','shopping','oauth-a@example.invalid'])assert.ok(!publicDump.includes(forbidden));
assert.equal((await request('/api/public-events/'+b2Private.event.id)).status,404);assert.equal((await request('/api/public-events/'+b2Draft.event.id)).status,404);
for(const filter of ['area='+encodeURIComponent('志木市'),'station='+encodeURIComponent('志木駅'),'place='+encodeURIComponent('志木'),'date=2099-12-31','language=zh'])assert.ok((await request('/api/public-events?'+filter)).items.some(x=>x.id===b2Id));
assert.ok(!(await request('/api/public-events?station='+encodeURIComponent('大阪駅'))).items.some(x=>x.id===b2Id));
assert.equal((await request('/api/public-events?limit=999')).status,400);
const b2Anonymous=await request(b2PublicPath);assert.equal(b2Anonymous.status,200);assert.equal(b2Anonymous.activity.canApply,false);
assert.equal((await request(b2Path+'/join',{body:{name:'Anonymous',accountId:'forged',emailVerified:true},invite:false})).status,403);
assert.equal((await request(b2PublicPath,{token:b2CookieB})).activity.canApply,true);
const b2Applied=await request(b2Path+'/join',{token:b2CookieB,body:{name:'Cannot impersonate',avatar:{type:'preset',presetId:'rabbit'},allergies:'B2_PRIVATE_DIET',inviteMode:'open',status:'approved',accountId:googleInfoA.user.id},invite:false});
assert.equal(b2Applied.status,201);b2CookieB=b2Applied.token;assert.equal(b2Applied.event.people[0].status,'pending');assert.equal(b2Applied.event.address,'');assert.deepEqual(Array.from(b2Applied.event.dishes),[]);
const b2BeforeDuplicate=persistWrites;const duplicateB=await request(b2Path+'/join',{token:b2CookieB,body:{name:'Duplicate'},invite:false});assert.equal(duplicateB.status,200);assert.equal(duplicateB.actorId,b2Applied.actorId);assert.equal(persistWrites,b2BeforeDuplicate);
assert.equal((await request(b2PublicPath,{token:b2CookieB})).activity.applicationStatus,'pending');
const b2PendingRoom=await request(b2Path,{token:b2CookieB,invite:false});assert.equal(b2PendingRoom.pending,true);assert.equal(b2PendingRoom.event.shopping.length,0);assert.equal(b2PendingRoom.event.address,'');
assert.equal((await request(b2Path+'/action',{token:b2CookieB,body:{type:'approveMember',payload:{id:b2Applied.actorId}}})).status,400);
await request(b2Path+'/action',{token:b2CookieA,body:{type:'approveMember',payload:{id:b2Applied.actorId}}});
assert.equal((await request(b2PublicPath,{token:b2CookieB})).activity.canEnter,true);
assert.equal((await request(b2Path,{token:b2CookieB,invite:false})).pending,false);
// Protected business data remains independent of the public whitelist.
const b2DishAdded=await request(b2Path+'/action',{token:b2CookieA,body:{type:'addDish',payload:{name:'麻婆豆腐'}}});const b2Dish=b2DishAdded.event.dishes[0];
await request(b2Path+'/action',{token:b2CookieA,body:{type:'selectDish',payload:{id:b2Dish.id,selected:true,expectedVersion:b2Dish.version}}});
const b2Shopping=await request(b2Path+'/action',{token:b2CookieA,body:{type:'makeShopping',payload:{expectedVersion:((await request(b2Path,{token:b2CookieA})).event.rev)}}});assert.equal(b2Shopping.status,200,b2Shopping.error);
await request(b2Path+'/action',{token:b2CookieA,body:{type:'buyItem',payload:{id:b2Shopping.event.shopping[0].id,actual:333,payerId:b2Public.actorId,expectedVersion:b2Shopping.event.shopping[0].version}}});
assert.equal((await request(b2Path,{token:b2CookieB,invite:false})).event.shopping[0].actual,333);
assert.equal((await request(b2PublicPath)).activity.shopping,undefined);
// Two different verified accounts competing for the final seat are serialized.
function b2FixtureCookie(subject){serverContext.b2Subject=subject;return runInContext("issueSession(state,null,acceptVerifiedIdentity(state,{issuer:'verified-provider-adapter',provider:'test-fixture',subject:b2Subject,email:b2Subject+'@example.invalid',emailVerified:true,displayName:b2Subject})).raw",serverContext);}
const b2CookieC=b2FixtureCookie('b2-c'),b2CookieD=b2FixtureCookie('b2-d');let releaseB2;const b2Gate=new Promise(resolve=>releaseB2=resolve);
const b2Racers=[b2CookieC,b2CookieD].map(token=>request(b2Path+'/join',{token,body:{name:'Last seat'},beforeBody:()=>b2Gate,invite:false}));releaseB2();const b2Race=await Promise.all(b2Racers);
assert.deepEqual(b2Race.map(x=>x.status).sort(),[201,409]);assert.equal((await request(b2PublicPath)).activity.remaining,0);
const b2Winner=b2Race.find(x=>x.status===201);await request(b2Path+'/action',{token:b2CookieA,body:{type:'rejectMember',payload:{id:b2Winner.actorId}}});assert.equal((await request(b2PublicPath)).activity.remaining,1);
// Invalid publishing must preserve all activity/account/session state.
for(const patch of [{sharedCooking:false},{description:''},{station:'',area:''},{venueType:'unspecified'},{languages:[]},{datetime:'2000-01-01T10:00'},{publicationStatus:'unknown'}]){
 const before=files.get('/isolated/events.json'),failed=await b2Create({...b2Base,...patch});assert.equal(failed.status,400);assert.equal(files.get('/isolated/events.json'),before);
}
const b2Editing=(await request(b2Path,{token:b2CookieA})).event;
const invalidEdit=await request(b2Path+'/action',{token:b2CookieA,body:{type:'setEvent',payload:{sharedCooking:false,expectedVersion:b2Editing.detailsVersion}}});assert.equal(invalidEdit.status,400);
// Actual frontend search/details and approved room entry through existing UI.
const b2Browse=uiHarness({fetcher:uiServerFetch,storage:new Map([['mk_token_'+b2Id,b2CookieB]])});await b2Browse.run('initialize()');await b2Browse.click({act:'homeSearch'});
b2Browse.run("homeFilters={place:'志木',date:'2099-12-31',theme:'B2年越し共同料理',language:'中文'}");await b2Browse.run('loadPublicEvents()');assert.match(b2Browse.run('homeCards()'),/B2 一緒に年越し料理/);assert.doesNotMatch(b2Browse.run('homeCards()'),/B2_PRIVATE_ADDRESS|サンプル|架空/);
await b2Browse.click({act:'publicDetail',id:b2Id});assert.match(b2Browse.run('modal'),/data-act="enterPublicRoom"/);assert.doesNotMatch(b2Browse.run('modal'),/B2_PRIVATE_ADDRESS/);
await b2Browse.click({act:'enterPublicRoom',id:b2Id});assert.equal(b2Browse.run('event.id'),b2Id);assert.match(b2Browse.root.innerHTML,/class="shared-room"/);
// Rejection is visible to the applicant, while protected room access is revoked.
await request(b2Path+'/action',{token:b2CookieA,body:{type:'rejectMember',payload:{id:b2Applied.actorId}}});
assert.equal((await request(b2PublicPath,{token:b2CookieB})).activity.applicationStatus,'rejected');assert.equal((await request(b2Path,{token:b2CookieB,invite:false})).status,403);
const b2Cancel=await request(b2Path+'/action',{token:b2CookieA,body:{type:'setEvent',payload:{publicationStatus:'cancelled',expectedVersion:((await request(b2Path,{token:b2CookieA})).event.detailsVersion)}}});assert.equal(b2Cancel.status,200);assert.equal(b2Cancel.event.budget,5000);assert.equal(b2Cancel.event.shopping[0].actual,333);
assert.ok(!(await request('/api/public-events')).items.some(x=>x.id===b2Id));assert.equal((await request(b2PublicPath)).status,404);
assert.equal((await request(b2Path+'/join',{token:b2CookieD,body:{name:'Closed'},invite:false})).status,403);
// Restart reloads both recruitment and applications without touching the legacy DB.
const b2RestartPublic=await b2Create({...b2Base,title:'B2 Restart persistence',capacity:4});
const b2RestartApplied=await request('/api/events/'+b2RestartPublic.event.id+'/join',{token:b2CookieB,body:{name:'Restart applicant'},invite:false});assert.equal(b2RestartApplied.status,201);
let b2ReloadHandler;const b2ReloadContext=createContext({...logic,...sessionSecurity,...googleAuthModule,...translationModule,...assistantModule,...assistantDiagnosticsModule,structuredClone,URL,console,dirname,join,extname,resolve,realpathSync,fileURLToPath,process:{env:{SECURE_DB_FILE:'/isolated/events.json',DB_FILE:'/isolated/legacy.json'}},mkdirSync(){},readFileSync:path=>{if(files.has(path))return files.get(path);const e=Error('missing');e.code='ENOENT';throw e;},createServer:handler=>{b2ReloadHandler=handler;return {listen(){}}}});
runInContext(serverSource.replace(/^import .*;\n/gm,'').replaceAll('import.meta.url',JSON.stringify(new URL('./server.js',import.meta.url).href)),b2ReloadContext);
async function b2ReloadGet(url,cookie){let reply;await b2ReloadHandler({url,method:'GET',headers:cookie?{cookie:'mk_session='+cookie}:{},socket:{remoteAddress:'b2-restart'}},{setHeader(){},writeHead(){},end(s){reply=JSON.parse(s)}});return reply;}
assert.ok((await b2ReloadGet('/api/public-events')).items.some(x=>x.id===b2RestartPublic.event.id));
assert.equal((await b2ReloadGet('/api/public-events/'+b2RestartPublic.event.id,b2RestartApplied.token)).activity.applicationStatus,'pending');
assert.equal((await b2ReloadGet(b2Path,b2CookieA)).event.shopping[0].actual,333);
const b2NoResults=await request('/api/public-events?station='+encodeURIComponent('NO_SUCH_STATION'));assert.equal(b2NoResults.items.length,0);
const emptyBrowse=uiHarness({fetcher:uiServerFetch});await emptyBrowse.run('initialize()');emptyBrowse.run("homeFilters={place:'NO_SUCH_STATION',date:'',theme:'',language:''}");await emptyBrowse.click({act:'homeSearch'});assert.match(emptyBrowse.run('homeCards()'),/現在、募集中の料理会はありません/);
assert.equal(googleAuthModule.safeReturnPath('/?page=search&activity='+b2Id,'http://localhost:3000').includes('activity='+b2Id),true);
console.log('✅ B2: real saved public discovery, private/draft exclusion, filters, whitelist privacy, verified applications, duplicate/capacity races, approval/room access, rejection, cancellation, business retention, frontend routing and restart persistence passed (isolated sessions; manual multi-account/guest risks remain unaccepted).');
// UI create/apply scenario with actual server-handler responses and Cookie transport.
const b2CreatorUI=uiHarness({fetcher:uiServerFetch,storage:new Map([['mk_token_'+b2RestartPublic.event.id,b2CookieA]])});await b2CreatorUI.run('initialize()');await b2CreatorUI.click({act:'create'});
for(const field of ['description','station','cuisineTheme','languages','venueType','visibility','publicationStatus','sharedCooking'])assert.match(b2CreatorUI.run('modal'),new RegExp('name="'+field+'"'));
await submitUI(b2CreatorUI,'create',{...b2Base,title:'B2 UI published',capacity:'4',budget:'4500',languages:'ja,zh',sharedCooking:'yes',avatarPreset:'tiger'});
const b2UiEventId=b2CreatorUI.run('event.id');assert.ok(b2UiEventId);assert.equal(b2CreatorUI.run('event.publicationStatus'),'published');assert.equal(b2CreatorUI.run('event.sharedCooking'),true);
const b2NewApplicantCookie=b2FixtureCookie('b2-ui-applicant');testCookieSet.add(b2NewApplicantCookie);
const b2ApplicantUI=uiHarness({url:'http://localhost:3000/?page=search',fetcher:uiServerFetch,storage:new Map([['mk_token_'+b2UiEventId,b2NewApplicantCookie]])});await b2ApplicantUI.run('initialize()');await b2ApplicantUI.click({act:'publicDetail',id:b2UiEventId});assert.match(b2ApplicantUI.run('modal'),/data-form="publicApply"/);
await submitUI(b2ApplicantUI,'publicApply',{id:b2UiEventId,allergies:'UI_PRIVATE_DIET',avoid:'',avatarPreset:'rabbit'});
assert.equal(b2ApplicantUI.run('event'),null);assert.doesNotMatch(b2ApplicantUI.run('modal'),/data-form="publicApply"|data-act="enterPublicRoom"|B2_PRIVATE_ADDRESS/);assert.match(b2ApplicantUI.run('modal'),/承認|审核|Approval|待/);
const b2UiPending=await b2CreatorUI.run("api('/api/events/'+event.id)");const b2UiApplicant=b2UiPending.event.people.find(p=>p.name==='b2-ui-applicant');assert.ok(b2UiApplicant);
await b2CreatorUI.run(`perform('approveMember',{id:${JSON.stringify(b2UiApplicant.id)}})`);
await b2ApplicantUI.click({act:'refreshPublicDetail',id:b2UiEventId});assert.match(b2ApplicantUI.run('modal'),/data-act="enterPublicRoom"/);
await b2ApplicantUI.click({act:'enterPublicRoom',id:b2UiEventId});assert.equal(b2ApplicantUI.run('event.id'),b2UiEventId);assert.match(b2ApplicantUI.root.innerHTML,/class="shared-room"/);
const b2MemberWithAddress=b2ApplicantUI.run('event.address');assert.equal(b2MemberWithAddress,'');
await b2ApplicantUI.run("perform('addDish',{name:'B2 shared cooking',dishType:'dish'})");
const b2CollaborativeDish=b2ApplicantUI.run('event.dishes.at(-1).id');
await b2ApplicantUI.run(`perform('vote',{id:${JSON.stringify(b2CollaborativeDish)}})`);
assert.ok(b2ApplicantUI.run(`event.dishes.find(d=>d.id===${JSON.stringify(b2CollaborativeDish)}).votes.includes(actorId)`));
await b2CreatorUI.click({act:'refresh'});
await b2CreatorUI.run(`perform('selectDish',{id:${JSON.stringify(b2CollaborativeDish)},selected:true})`);
await b2ApplicantUI.click({act:'refresh'});
await b2ApplicantUI.run(`perform('claimDish',{id:${JSON.stringify(b2CollaborativeDish)}})`);
assert.equal(b2ApplicantUI.run(`event.dishes.find(d=>d.id===${JSON.stringify(b2CollaborativeDish)}).ownerId`),b2ApplicantUI.run('actorId'));
 // still organizer-controlled
const b2LegacyDefaults=logic.normalizeEvent({id:'b2-legacy',hostId:'h',people:[{id:'h',status:'approved'}],dishes:[],shopping:[{id:'paid',status:'bought',actual:450}]});assert.equal(b2LegacyDefaults.publicationStatus,'draft');assert.equal(b2LegacyDefaults.visibility,'invite');assert.equal(b2LegacyDefaults.shopping[0].actual,450);
console.log('✅ B2 UI: complete form → persisted public search → own pending status → host approval → shared room, with legacy defaults and address restriction passed.');
// Public share links open public overviews, not the protected member API; private
// links remain secret-bearing and are rotated when changing a public event private.
const b2PublicShare=b2CreatorUI.run('inviteLink()');assert.match(b2PublicShare,/\?page=search&activity=/);assert.ok(!b2PublicShare.includes('invite='));
const b2AnonymousDetail=uiHarness({url:b2PublicShare,fetcher:uiServerFetch});await b2AnonymousDetail.run('initialize()');assert.match(b2AnonymousDetail.run('modal'),/data-act="googleLogin"/);assert.doesNotMatch(b2AnonymousDetail.run('modal'),/B2_PRIVATE_ADDRESS/);
const b2CookieAUi=testBrowserCookies.get(b2CreatorUI.storage);
const changedToInvite=await request('/api/events/'+b2UiEventId+'/action',{token:b2CookieAUi,body:{type:'setEvent',payload:{visibility:'invite',expectedVersion:((await request('/api/events/'+b2UiEventId,{token:b2CookieAUi})).event.detailsVersion)}}});assert.equal(changedToInvite.status,200);assert.ok(changedToInvite.inviteToken);assert.equal((await request('/api/public-events/'+b2UiEventId)).status,404);
assert.equal((await request('/api/events/'+b2UiEventId+'/join?invite='+changedToInvite.inviteToken,{body:{name:'Private guest'},invite:false})).status,201);
console.log('✅ B2 sharing: anonymous public overview, protected-room separation and private-visibility invitation renewal passed automatically; real guest-invite manual acceptance remains pending.');
// A re-login with a fresh session cannot create a second pending application.
serverContext.b2PendingCookie=b2RestartApplied.token;
const b2FreshSessionSameAccount=runInContext('issueSession(state,null,liveSession(state,b2PendingCookie).accountId).raw',serverContext);
const b2DuplicateWrites=persistWrites;const b2DuplicateAfterLogin=await request('/api/events/'+b2RestartPublic.event.id+'/join',{token:b2FreshSessionSameAccount,body:{name:'Same account after relogin'},invite:false});
assert.equal(b2DuplicateAfterLogin.status,200);assert.equal(b2DuplicateAfterLogin.actorId,b2RestartApplied.actorId);assert.equal(persistWrites,b2DuplicateWrites);
const cancelledPending=await request('/api/events/'+b2RestartPublic.event.id+'/action',{token:b2CookieAUi,body:{type:'setEvent',payload:{publicationStatus:'cancelled',expectedVersion:((await request('/api/events/'+b2RestartPublic.event.id,{token:b2CookieAUi})).event.detailsVersion)}}});assert.equal(cancelledPending.status,200);
const b2CancelledWrites=persistWrites;assert.equal((await request('/api/events/'+b2RestartPublic.event.id+'/action',{token:b2CookieAUi,body:{type:'approveMember',payload:{id:b2RestartApplied.actorId}}})).status,400);assert.equal(persistWrites,b2CancelledWrites);
assert.equal((await request('/api/events/'+b2RestartPublic.event.id,{token:b2FreshSessionSameAccount,invite:false})).event.publicationStatus,'cancelled');
console.log('✅ B2 status integrity: fresh-session duplicate application is idempotent, and cancellation blocks approval while preserving the applicant’s safe status view.');
// A private party with unregistered guests must not silently promote those guests
// into public-event identities; publishing refuses without deleting their records.
const privateWithGuest=(await request('/api/events/'+b2UiEventId,{token:b2CookieAUi})).event;
const beforeGuestPromotion=files.get('/isolated/events.json');
const deniedPromotion=await request('/api/events/'+b2UiEventId+'/action',{token:b2CookieAUi,body:{type:'setEvent',payload:{visibility:'public',publicationStatus:'published',expectedVersion:privateWithGuest.detailsVersion}}});
assert.equal(deniedPromotion.status,403);assert.equal(deniedPromotion.code,'PUBLIC_MEMBER_VERIFICATION_REQUIRED');assert.equal(files.get('/isolated/events.json'),beforeGuestPromotion);
assert.equal((await request('/api/events/'+b2UiEventId,{token:b2CookieAUi})).event.visibility,'invite');
console.log('✅ B2 identity transition: unregistered private guests are not silently promoted into a published public activity.');

// Search regression: explicit HTTP errors, malformed JSON and empty results are
// distinct; these fixtures never supply activities to the production homepage.
for(const failure of [404,401,403,429,500]){
 const h=uiHarness({url:'http://localhost:3000/?page=search',fetcher:async()=>({ok:false,status:failure,json:async()=>({error:'fixture error'})})});h.run("online=true;homeFilters={place:'埼玉県',date:'2026/12/31',theme:'',language:''}");await h.run('loadPublicEvents()');
 assert.match(h.run('homeCards()'),new RegExp('HTTP '+failure));assert.doesNotMatch(h.run('homeCards()'),/現在、募集中の料理会はありません/);
 const url=new URL(h.requests[0],'http://localhost:3000');assert.equal(url.pathname,'/api/public-events');assert.equal(url.searchParams.get('place'),'埼玉県');assert.equal(url.searchParams.get('date'),'2026-12-31');assert.equal(url.searchParams.has('language'),false);
}
const invalidPublic=uiHarness({fetcher:async()=>({ok:true,status:200,json:async()=>{throw SyntaxError('HTML instead of JSON')}})});invalidPublic.run('online=true');await invalidPublic.run('loadPublicEvents()');assert.match(invalidPublic.run('homeCards()'),/JSON/);assert.doesNotMatch(invalidPublic.run('homeCards()'),/現在、募集中の料理会はありません/);
const offlinePublic=uiHarness({fetcher:async()=>{throw TypeError('network unavailable')}});offlinePublic.run('online=true');await offlinePublic.run('loadPublicEvents()');assert.match(offlinePublic.run('homeCards()'),/3000/);assert.doesNotMatch(offlinePublic.run('homeCards()'),/現在、募集中の料理会はありません/);
const emptyPublic=uiHarness({fetcher:async()=>({ok:true,status:200,json:async()=>({items:[],total:0,nextOffset:null})})});emptyPublic.run('online=true');await emptyPublic.run('loadPublicEvents()');assert.match(emptyPublic.run('homeCards()'),/現在、募集中の料理会はありません/);assert.doesNotMatch(emptyPublic.run('homeCards()'),/HTTP|role="alert"/);
const stalePublisher=uiHarness({fetcher:async()=>({ok:true,status:200,json:async()=>({ok:true,mode:'multiuser'})})});stalePublisher.run('online=true');await submitUI(stalePublisher,'create',{...b2Base,sharedCooking:'yes',avatarPreset:'rat'});assert.equal(stalePublisher.run('event'),null);assert.ok(!stalePublisher.requests.includes('/api/events'));assert.match(stalePublisher.toast.textContent,/旧 Node|未加载最新版/);

// Native-filesystem integration: real create/save/search/detail/restart handler,
// but no network listener and no impersonation of a real production Google user.
const nativeFs=await import('node:fs');
const searchFolder=nativeFs.mkdtempSync(join(tmpdir(),'minna-search-native-'));
const nativeStore=join(searchFolder,'secure.json'),nativeLegacy=join(searchFolder,'legacy.json');
function nativeSearchServer(translationFactory=translationModule.createTranslationService,options={}){let handler;const context=createContext({...logic,...sessionSecurity,...googleAuthModule,...translationModule,...assistantModule,...assistantDiagnosticsModule,createTranslationService:translationFactory,createAssistantFailureLogger:args=>assistantDiagnosticsModule.createAssistantFailureLogger({...args,logger:options.console||console}),structuredClone,URL,console:options.console||console,dirname,join,extname,resolve,realpathSync,fileURLToPath,process:{env:{DB_FILE:nativeLegacy,SECURE_DB_FILE:nativeStore,...options.env}},mkdirSync:nativeFs.mkdirSync,readFileSync:nativeFs.readFileSync,writeFileSync(path,...args){assert.ok(path.startsWith(searchFolder+'/'));return nativeFs.writeFileSync(path,...args)},renameSync(a,b){assert.ok(a.startsWith(searchFolder+'/'));assert.ok(b.startsWith(searchFolder+'/'));return nativeFs.renameSync(a,b)},unlinkSync:nativeFs.unlinkSync,createServer(fn){handler=fn;return {listen(){}}}});runInContext(serverSource.replace(/^import .*;\n/gm,'').replaceAll('import.meta.url',JSON.stringify(new URL('./server.js',import.meta.url).href)),context);return {context,async request(url,{body,cookie}={}){let status=200,data,headers={};await handler({url,method:body===undefined?'GET':'POST',headers:{host:'localhost:3000',...(body===undefined?{}:{'content-type':'application/json'}),...(cookie?{cookie:'mk_session='+cookie,'x-csrf-token':sessionSecurity.csrfFor(cookie)}:{})},socket:{remoteAddress:'native-regression'},async *[Symbol.asyncIterator](){if(body!==undefined)yield JSON.stringify(body)}},{setHeader(k,v){headers[k.toLowerCase()]=v},writeHead(s){status=s},end(text){data=JSON.parse(text)}});return {status,...data,headers};}};}
const nativeServer=nativeSearchServer();
let nativeOwner=runInContext("issueSession(state,null,acceptVerifiedIdentity(state,{issuer:'verified-provider-adapter',provider:'isolated-regression-fixture',subject:'native-search-owner',email:'native@example.invalid',emailVerified:true,displayName:'Regression fixture owner'})).raw",nativeServer.context);
const nativeParty={title:'年越し料理パーティー',description:'参加者で一緒に材料を準備して年越し料理を作ります。',datetime:'2026-12-31T18:00',area:'埼玉県',station:'志木駅',venueType:'privateHome',address:'NATIVE_FIXTURE_PRIVATE_ADDRESS',visibility:'public',publicationStatus:'published',sharedCooking:true,cuisineTheme:'年越し料理',languages:['ja','zh'],budget:3000,capacity:4,inviteMode:'review'};
const nativeCreated=await nativeServer.request('/api/events',{cookie:nativeOwner,body:nativeParty});assert.equal(nativeCreated.status,201,nativeCreated.error);nativeOwner=nativeCreated.headers['set-cookie'].match(/mk_session=([^;]+)/)[1];
assert.ok(nativeFs.existsSync(nativeStore));const nativeSaved=JSON.parse(nativeFs.readFileSync(nativeStore,'utf8')).events[nativeCreated.event.id];assert.equal(nativeSaved.title,'年越し料理パーティー');assert.equal(nativeSaved.visibility,'public');assert.equal(nativeSaved.publicationStatus,'published');
const exactSearch='/api/public-events?'+new URLSearchParams({place:'埼玉県',date:'2026-12-31'});
for(const url of [exactSearch,'/api/public-events?'+new URLSearchParams({region:'埼玉県',date:'2026/12/31'}),'/api/public-events?'+new URLSearchParams({station:'志木駅',theme:'年越し',language:'zh'})]){const reply=await nativeServer.request(url);assert.equal(reply.status,200);assert.equal(reply.items.length,1);assert.equal(reply.items[0].title,'年越し料理パーティー');assert.equal(reply.items[0].applicationStatus,'open');assert.ok(!JSON.stringify(reply).includes('NATIVE_FIXTURE_PRIVATE_ADDRESS'));}
const nativeDetails=await nativeServer.request('/api/public-events/'+nativeCreated.event.id);assert.equal(nativeDetails.status,200);assert.equal(nativeDetails.activity.id,nativeCreated.event.id);assert.equal(nativeDetails.activity.address,undefined);
for(const query of [{place:'大阪府',date:'2026-12-31'},{place:'埼玉県',date:'2026-12-30'}]){const r=await nativeServer.request('/api/public-events?'+new URLSearchParams(query));assert.equal(r.status,200);assert.equal(r.total,0);assert.deepEqual(Array.from(r.items),[]);}
assert.equal((await nativeServer.request('/api/public-events?date=2026-02-31')).status,400);
for(const mode of [{visibility:'invite'},{publicationStatus:'draft'}]){const r=await nativeServer.request('/api/events',{cookie:nativeOwner,body:{...nativeParty,...mode,title:'Hidden fixture'}});assert.equal(r.status,201);nativeOwner=r.headers['set-cookie'].match(/mk_session=([^;]+)/)[1];}
const nativeRestart=nativeSearchServer();const afterNativeRestart=await nativeRestart.request(exactSearch);assert.equal(afterNativeRestart.status,200);assert.equal(afterNativeRestart.items.length,1);assert.equal(afterNativeRestart.items[0].id,nativeCreated.event.id);assert.equal((await nativeRestart.request('/api/events/'+nativeCreated.event.id,{cookie:nativeOwner})).actorId,nativeCreated.actorId);
console.log('✅ Search repair: HTTP404/auth/rate/server/network/JSON failures differ from empty results, stale publishers cannot write, and 年越し料理パーティー persists/searches/details/reloads via the real handler and native temporary files. No production event or real browser test is claimed.');

const publishValidation=uiHarness();
publishValidation.run('online=true');
const incompletePublication={visibility:'public',publicationStatus:'published',title:'',description:'',cuisineTheme:'',area:'',station:'',venueType:'unspecified',capacity:'1',datetime:'',sharedCooking:''};
await submitUI(publishValidation,'create',{...incompletePublication,avatarPreset:'rat'});
assert.match(publishValidation.toast.textContent,/发布前|公開前|Complete before/);
assert.equal(publishValidation.run('event'),null);assert.equal(publishValidation.requests.length,0);
assert.equal(publishValidation.run(`publicationMissingFields(${JSON.stringify({...incompletePublication,publicationStatus:'draft'})}).length`),0);
for(const code of ['zh','ja','en']){publishValidation.run(`lang=${JSON.stringify(code)}`);assert.ok(publishValidation.run('publicationMissingFields('+JSON.stringify({...b2Base,sharedCooking:true})+').length')===0);assert.match(publishValidation.run('recruitmentForm()'),/→/);}
console.log('✅ B2 completion: localized publication guidance/validation, draft distinction, and approved second-session member menu voting/task claim passed.');

// C1: independent display language never writes the shared room.
const translationRecord={name:'饺子',translations:{name:{ja:{text:'餃子',original:'饺子',reviewed:true},en:{text:'dumplings',original:'old text',reviewed:true}}}};
assert.equal(logic.localizedContent(translationRecord,'name','ja').text,'餃子');
assert.equal(logic.localizedContent(translationRecord,'name','en').text,'饺子');
assert.equal(logic.localizedContent({name:'<raw>'},'name','zh').translated,false);
assert.equal(logic.localizedUnit('盒','ja'),'パック');assert.equal(logic.localizedUnit('unknown','en'),'unknown');
const c1Before=JSON.stringify(b2ApplicantUI.run('event'));
for(const language of ['ja','zh','en']){b2ApplicantUI.run(`lang=${JSON.stringify(language)};render()`);assert.match(b2ApplicantUI.root.innerHTML,/B2 UI published/);assert.match(b2ApplicantUI.root.innerHTML,/原文|Original/);}
assert.equal(JSON.stringify(b2ApplicantUI.run('event')),c1Before);
assert.equal(b2CreatorUI.run('lang'),'zh');
assert.equal(b2ApplicantUI.run("contentText({name:'<script>'},'name')").includes('<script>'),false);
console.log('✅ C1: three independent display languages, reviewed/source-bound translations, original fallback, escaped content and unchanged shared votes/permissions passed.');

// C2 deterministic provider, unit conversion and non-destructive assistance.
const c2=logic.createDemo();c2.shoppingSourceRev=0;c2.shopping=[];c2.pantry=[{id:'stock',name:'猪肉',qty:0.2,unit:'kg',charged:false,price:0}];c2.budget=100;
c2.people[0].allergies='peanut';
c2.dishes=c2.dishes.slice(0,2).map((d,i)=>({...d,id:'c2-'+i,ownerId:null,selected:true,servings:2,manualBudget:null,ingredients:[{id:'c2-material-'+i,name:'猪肉',qty:i?0.5:500,unit:i?'kg':'g',manualBudget:500,aiBudget:null,purchaseLocation:'Shop'},{id:'c2-egg-'+i,name:'鸡蛋',qty:1,unit:i?'盒':'个',manualBudget:100}],name:i?'花生饭':'饺子'}));
const c2Snapshot=JSON.stringify(c2),c2Plan=logic.materialPlan(c2),pork=c2Plan.rows.filter(r=>r.name==='猪肉');
assert.equal(pork.reduce((n,r)=>n+r.required,0),1000);assert.equal(pork.reduce((n,r)=>n+r.stock,0),200);assert.equal(pork.reduce((n,r)=>n+r.remaining,0),800);assert.ok(pork.every(r=>r.unit==='g'));
assert.equal(c2Plan.rows.filter(r=>r.name==='鸡蛋').length,2);
const c2Advice=logic.collaborationAdvice(c2);assert.equal(c2Advice.provider,'rules-v1');assert.equal(c2Advice.modelConnected,false);assert.equal(c2Advice.safetyGuaranteed,false);assert.equal(JSON.stringify(c2),c2Snapshot);
for(const code of ['overBudget','unassigned','equipment','servings','unclaimed','dietConflict','dietReview','stale'])assert.ok(c2Advice.warnings.some(w=>w.code===code),code);
assert.equal(c2Advice.proposals.length,2);assert.equal(new Set(c2Advice.proposals.map(p=>p.ownerId)).size,2);
logic.applyAction(c2,c2.hostId,'makeShopping',{});
assert.equal(c2.shopping.filter(s=>s.name==='猪肉').length,1);assert.equal(c2.shopping.find(s=>s.name==='猪肉').qty,800);assert.equal(c2.shopping.find(s=>s.name==='猪肉').sources.length,2);
assert.equal(c2.shopping.filter(s=>s.name==='鸡蛋').length,2);
const c2Chosen=c2Advice.proposals[0],c2Other=c2.people.find(p=>p.id!==c2.hostId).id;
assert.throws(()=>logic.applyAction(c2,c2Other,'assignDish',{id:c2Chosen.dishId,ownerId:c2Chosen.ownerId}),/organizer/);
logic.applyAction(c2,c2.hostId,'assignDish',{id:c2Chosen.dishId,ownerId:c2Chosen.ownerId,expectedVersion:c2.dishes.find(d=>d.id===c2Chosen.dishId).version});
assert.equal(c2.dishes.find(d=>d.id===c2Chosen.dishId).ownerId,c2Chosen.ownerId);
const c2BeforeConflict=JSON.stringify(c2);assert.throws(()=>logic.applyAction(c2,c2.hostId,'assignDish',{id:c2Chosen.dishId,ownerId:c2Other,expectedVersion:0}),/changed/);assert.equal(JSON.stringify(c2),c2BeforeConflict);
const overloaded=structuredClone(c2);overloaded.dishes.push({...structuredClone(overloaded.dishes[0]),id:'third'});overloaded.dishes.forEach(d=>{d.ownerId=c2.hostId;d.taskStatus='accepted'});for(const code of ['overloaded','timeConflict'])assert.ok(logic.collaborationAdvice(overloaded).warnings.some(w=>w.code===code));
const c2Endpoint='/api/events/'+nativeCreated.event.id+'/assistant';
assert.equal((await nativeRestart.request(c2Endpoint)).status,403);
const c2ApiBefore=nativeFs.readFileSync(nativeStore,'utf8');const c2ApiAdvice=await nativeRestart.request(c2Endpoint,{cookie:nativeOwner});assert.equal(c2ApiAdvice.status,200);assert.equal(c2ApiAdvice.provider,'rules-v1');assert.equal(c2ApiAdvice.modelConnected,false);assert.equal(nativeFs.readFileSync(nativeStore,'utf8'),c2ApiBefore);assert.ok(!JSON.stringify(c2ApiAdvice).includes('NATIVE_FIXTURE_PRIVATE_ADDRESS'));assert.ok(!JSON.stringify(c2ApiAdvice).includes('native@example.invalid'));
const c2UiSnapshot=JSON.stringify(b2ApplicantUI.run('event'));for(const language of ['ja','zh','en']){b2ApplicantUI.run(`lang=${JSON.stringify(language)}`);assert.match(b2ApplicantUI.run('assistantPanel()'),/生成AIではありません|非大模型|not a language model/);assert.doesNotMatch(b2ApplicantUI.run('assistantPanel()'),/data-owner-id=/);}assert.equal(JSON.stringify(b2ApplicantUI.run('event')),c2UiSnapshot);
console.log('✅ C2: rule-only provider, convertible units/partial stock, incompatible units, merged sources, budget/diet/equipment/workload hints, non-mutating proposals, host-only versioned assignment and protected privacy-safe API passed.');
const c2Liquids=logic.normalizeEvent({...structuredClone(c2),shopping:[],pantry:[],dishes:[{...structuredClone(c2.dishes[0]),ingredients:[{id:'l1',name:'水',qty:1,unit:'L',manualBudget:0},{id:'l2',name:'水',qty:250,unit:'ml',manualBudget:0}]}]});
assert.equal(logic.materialPlan(c2Liquids).rows.reduce((n,r)=>n+r.remaining,0),1250);assert.equal(logic.materialPlan(c2Liquids).total,0);
assert.equal(logic.ruleAssistantProvider.id,'rules-v1');assert.deepEqual(logic.ruleAssistantProvider.generate(c2Liquids),logic.collaborationAdvice(c2Liquids));
const c2Paid=structuredClone(c2),paidPork=c2Paid.shopping.find(s=>s.name==='猪肉');logic.applyAction(c2Paid,c2Paid.hostId,'buyItem',{id:paidPork.id,payerId:c2Paid.hostId,actual:777});
const c2Purchase=structuredClone(c2Paid.shopping.find(s=>s.id===paidPork.id));logic.applyAction(c2Paid,c2Paid.hostId,'makeShopping',{});assert.deepEqual(c2Paid.shopping.find(s=>s.id===paidPork.id),c2Purchase);assert.equal(c2Paid.shopping.filter(s=>s.name==='猪肉'&&!s.obsolete&&s.status!=='bought').length,0);
const c2HostUI=uiHarness();c2HostUI.run(`event=normalizeEvent(${JSON.stringify(c2)});actorId=event.hostId`);const c2HostSnapshot=JSON.stringify(c2HostUI.run('event'));c2HostUI.run(`modalFor('assignDish',{id:${JSON.stringify(c2.dishes[1].id)},ownerId:${JSON.stringify(c2Other)}})`);assert.match(c2HostUI.run('modal'),/data-form="assignDish"/);assert.equal(JSON.stringify(c2HostUI.run('event')),c2HostSnapshot);
console.log('✅ C2 safeguards: volume conversion, zero budget, provider contract, purchased actual preservation and review modal without automatic assignment passed.');
assert.doesNotThrow(()=>c2HostUI.run("materialStatus({...event.dishes[0],selected:true},{id:'zero',qty:0,unit:'kg'})"));

// D1: exact preset aliases, never substring/fuzzy translation of unknown food.
for(const alias of ['猪肉','豚肉','pork','PORK'])assert.equal(logic.standardIngredient(alias).id,'pork');
for(const name of ['pork sausage','豚ひき肉','soy milk','special pork-free sauce'])assert.equal(logic.standardIngredient(name).matched,false);
assert.notEqual(logic.standardIngredient('米饭').key,logic.standardIngredient('大米').key);
const d1Mixed=structuredClone(c2);d1Mixed.shopping=[];d1Mixed.pantry=[{id:'d1-stock',name:'pork',qty:0.2,unit:'kg',charged:false,price:0}];d1Mixed.dishes=d1Mixed.dishes.map((d,i)=>({...d,ingredients:[{id:'d1-i-'+i,name:i?'豚肉':'猪肉',qty:i?0.5:500,unit:i?'kg':'g',manualBudget:500}]}));
const d1Raw=JSON.stringify(d1Mixed),d1Rows=logic.materialPlan(d1Mixed).rows;assert.equal(d1Rows.reduce((sum,r)=>sum+r.remaining,0),800);assert.equal(JSON.stringify(d1Mixed),d1Raw);
logic.applyAction(d1Mixed,d1Mixed.hostId,'makeShopping',{});assert.equal(d1Mixed.shopping.length,1);assert.equal(d1Mixed.shopping[0].qty,800);assert.deepEqual(d1Mixed.shopping[0].originalNames,['猪肉','豚肉']);assert.equal(d1Mixed.shopping[0].sources.length,2);assert.equal(d1Mixed.dishes[1].ingredients[0].name,'豚肉');
const d1Different=structuredClone(d1Mixed);d1Different.shopping=[];d1Different.pantry=[];d1Different.dishes[1].ingredients[0]={...d1Different.dishes[1].ingredients[0],name:'pork sausage'};logic.applyAction(d1Different,d1Different.hostId,'makeShopping',{});assert.equal(d1Different.shopping.length,2);
const d1Incompatible=structuredClone(d1Mixed);d1Incompatible.shopping=[];d1Incompatible.pantry=[];d1Incompatible.dishes[1].ingredients[0].unit='盒';logic.applyAction(d1Incompatible,d1Incompatible.hostId,'makeShopping',{});assert.equal(d1Incompatible.shopping.length,2);
const d1Removed=structuredClone(d1Mixed),d1RemovedId=d1Removed.people[1].id;d1Removed.dishes[0].ownerId=d1RemovedId;d1Removed.dishes[0].taskStatus='accepted';d1Removed.dishes[1].ownerId=d1RemovedId;d1Removed.dishes[1].taskStatus='done';d1Removed.shopping[0].assigneeId=d1RemovedId;
const d1Paid={...structuredClone(d1Removed.shopping[0]),id:'d1-paid',status:'bought',actual:777,payerId:d1RemovedId};d1Removed.shopping.push(d1Paid);
logic.applyAction(d1Removed,d1Removed.hostId,'rejectMember',{id:d1RemovedId});assert.equal(d1Removed.dishes[0].ownerId,null);assert.equal(d1Removed.dishes[1].ownerId,d1RemovedId);assert.equal(d1Removed.shopping[0].assigneeId,null);assert.deepEqual(d1Removed.shopping[1],d1Paid);assert.equal(logic.expenseLedger(d1Removed).some(x=>x.amount===777),true);

// Full frontend + real server handler chain, two isolated verified-identity fixtures.
const d1HostCookie=b2FixtureCookie('d1-host');testCookieSet.add(d1HostCookie);
const d1A=uiHarness({fetcher:uiServerFetch,storage:new Map([['mk_token_seed',d1HostCookie]])});await d1A.run('initialize()');
await submitUI(d1A,'create',{...b2Base,title:'D1 end-to-end cooking',capacity:'3',sharedCooking:'yes',avatarPreset:'rat'});const d1Id=d1A.run('event.id');assert.ok(d1Id);
const d1MemberCookie=b2FixtureCookie('d1-member');testCookieSet.add(d1MemberCookie);
const d1B=uiHarness({url:'http://localhost:3000/?page=search',fetcher:uiServerFetch,storage:new Map([['mk_token_seed',d1MemberCookie]])});await d1B.run('initialize()');assert.ok(d1B.run('publicActivities').some(x=>x.id===d1Id));await d1B.click({act:'publicDetail',id:d1Id});await submitUI(d1B,'publicApply',{id:d1Id,allergies:'',avoid:'',avatarPreset:'rabbit'});assert.match(d1B.toast.textContent,/报名|申込み|Application/);
const d1PendingRoom=await d1B.run(`api('/api/events/${d1Id}')`);assert.equal(d1PendingRoom.event.dishes.length,0);assert.equal(d1PendingRoom.event.address,'');
await assert.rejects(d1B.run(`api('/api/events/${d1Id}/action','POST',{type:'addDish',payload:{name:'Denied'}})`),/approved/);
await d1A.click({act:'refresh'});const d1Person=d1A.run("event.people.find(p=>p.status==='pending').id");await d1A.run(`perform('approveMember',{id:${JSON.stringify(d1Person)}})`);
await d1B.click({act:'refreshPublicDetail',id:d1Id});await d1B.click({act:'enterPublicRoom',id:d1Id});d1A.run("lang='ja'");d1B.run("lang='zh'");
await d1B.run("perform('addDish',{name:'D1 dumplings',dishType:'dish',ingredients:[{name:'豚肉',qty:0.5,unit:'kg',manualBudget:500,purchaseLocation:'Shop'}]})");const d1DishId=d1B.run('event.dishes[0].id');await d1B.run(`perform('vote',{id:${JSON.stringify(d1DishId)}})`);
await d1A.click({act:'refresh'});await d1A.run(`perform('selectDish',{id:${JSON.stringify(d1DishId)},selected:true})`);await d1A.run("perform('setPantry',{name:'pork',qty:200,unit:'g',charged:false,price:0})");await d1A.click({act:'makeShopping'});
assert.equal(d1A.run('event.shopping[0].qty'),300);assert.equal(d1A.run('event.shopping[0].unit'),'g');
await d1B.click({act:'refresh'});const d1ShoppingId=d1B.run('event.shopping[0].id');await d1B.click({act:'roomClaimShopping',id:d1ShoppingId});assert.equal(d1B.run('event.shopping[0].assigneeId'),d1Person);
await d1B.click({act:'claimDish',id:d1DishId});assert.equal(d1B.run('event.dishes[0].ownerId'),d1Person);
await d1B.run(`perform('buyItem',{id:${JSON.stringify(d1ShoppingId)},payerId:actorId,actual:300})`);assert.equal(d1B.run('event.shopping[0].actual'),300);assert.match(d1B.toast.textContent,/保存|saved/i);
const d1Reload=uiHarness({url:'http://localhost:3000/?e='+d1Id,fetcher:uiServerFetch,storage:d1B.storage});await d1Reload.run('initialize()');assert.equal(d1Reload.run('event.shopping[0].actual'),300);assert.equal(d1Reload.run('event.dishes[0].votes.length'),1);assert.equal(d1Reload.run('event.dishes[0].ownerId'),d1Person);assert.equal(d1Reload.run('event.address'),'');
const d1OtherCookie=b2FixtureCookie('d1-outsider');assert.equal((await request('/api/events/'+d1Id,{token:d1OtherCookie})).status,403);
await d1A.click({act:'refresh'});await d1A.run(`perform('rejectMember',{id:${JSON.stringify(d1Person)}})`);const d1Revoked=await request('/api/events/'+d1Id,{token:testBrowserCookies.get(d1B.storage)});assert.equal(d1Revoked.status,403);assert.equal(d1A.run('event.shopping[0].actual'),300);assert.equal(d1A.run('event.dishes[0].ownerId'),null);
const {createDemoEnvironment}=await import('./start-demo.mjs');const d1DemoEnv=createDemoEnvironment();assert.ok(d1DemoEnv.DB_FILE.startsWith(tmpdir()));assert.notEqual(d1DemoEnv.SECURE_DB_FILE,resolve('data/secure-store.json'));assert.equal(d1DemoEnv.APP_ORIGIN,'http://localhost:3000');assert.equal(nativeFs.existsSync(d1DemoEnv.SECURE_DB_FILE),false);
for(const language of ['ja','zh','en']){d1A.run(`lang=${JSON.stringify(language)}`);assert.match(d1A.run("ingredientText('豚肉')"),/词典|辞書|dictionary/);assert.match(d1A.run("ingredientText('unknown special food')"),/原文|Original/);}
console.log('✅ D1: curated aliases/original retention, unknown/unit separation, released removed-member assignments with preserved expenses, two-session publish/search/apply/approve/vote/stock/shopping/claim/payment/reload/revocation and isolated demo configuration passed (not browser tests).');
const d1FailureUI=uiHarness({fetcher:async()=>({ok:false,status:500,json:async()=>({error:'D1 simulated disk failure',code:'SAVE_FAILED'})})});
d1FailureUI.run(`online=true;isDemo=false;event=normalizeEvent(${JSON.stringify(d1Mixed)});actorId=event.hostId;sessionCsrf='fixture-csrf'`);const d1FailureBefore=JSON.stringify(d1FailureUI.run('event'));await d1FailureUI.run("perform('makeShopping')");assert.equal(JSON.stringify(d1FailureUI.run('event')),d1FailureBefore);assert.match(d1FailureUI.toast.textContent,/D1 simulated disk failure/);assert.doesNotMatch(d1FailureUI.toast.textContent,/已保存|保存しました|saved successfully/i);

await import("./translation-tests.mjs");

// E1 real HTTP handler authorization, with explicitly mocked translation provider.
let e1HandlerCalls=0;
const e1Handler=nativeSearchServer(()=>({translate:async({text,target})=>{e1HandlerCalls++;return {original:text,text:target==='ja'?'テスト翻訳':'Test translation',targetLanguage:target,sourceLanguage:'zh',sourceHash:translationModule.textHash(text),status:'translated',model:'mock-provider'};}}));
const e1PublicBody={scope:'event',field:'title',original:nativeParty.title,target:'ja'};
assert.equal((await e1Handler.request('/api/events/'+nativeCreated.event.id+'/translate',{body:e1PublicBody})).status,200);
const e1Stored=JSON.parse(nativeFs.readFileSync(nativeStore,'utf8')),e1Private=Object.values(e1Stored.events).find(e=>e.visibility==='invite');
const e1PrivateBody={scope:'event',field:'title',original:e1Private.title,target:'en'};const e1BeforeDenied=e1HandlerCalls;
assert.equal((await e1Handler.request('/api/events/'+e1Private.id+'/translate',{body:e1PrivateBody})).status,403);assert.equal(e1HandlerCalls,e1BeforeDenied);
assert.equal((await e1Handler.request('/api/events/'+nativeCreated.event.id+'/translate',{body:{...e1PublicBody,scope:'dish',field:'name',id:'nonexistent'}})).status,403);
assert.equal((await e1Handler.request('/api/events/'+e1Private.id+'/translate',{cookie:nativeOwner,body:{...e1PrivateBody,original:'old value'}})).status,409);
assert.equal((await e1Handler.request('/api/events/'+e1Private.id+'/translate',{cookie:nativeOwner,body:e1PrivateBody})).status,200);
assert.equal((await e1Handler.request('/api/events/'+e1Private.id+'/translate',{cookie:nativeOwner,body:{...e1PrivateBody,field:'address'}})).status,400);
const e1FailureUi=uiHarness({fetcher:async()=>({ok:false,status:429,json:async()=>({code:'TRANSLATION_DAILY_LIMIT',error:'Translation unavailable'})})});
e1FailureUi.run(`event=normalizeEvent(${JSON.stringify(d1Mixed)});online=true;isDemo=false;translationEnabled=true;sessionCsrf='fixture';_node={dataset:{event:event.id,scope:'event',id:event.id,field:'title',original:event.title},innerHTML:'',isConnected:true};document.querySelectorAll=()=>[_node]`);
const e1UiOriginal=JSON.stringify(e1FailureUi.run('event'));await e1FailureUi.run('autoTranslateVisible()');assert.match(e1FailureUi.run('_node.innerHTML'),/原文|original/i);assert.equal(JSON.stringify(e1FailureUi.run('event')),e1UiOriginal);
const e1SuccessUi=uiHarness({fetcher:async(_url,o)=>{const b=JSON.parse(o.body);return {ok:true,status:200,json:async()=>({translation:{original:b.original,targetLanguage:b.target,text:'<img src=x onerror=alert(1)>',status:'translated'}})}}});
e1SuccessUi.run(`event=normalizeEvent(${JSON.stringify(d1Mixed)});online=true;isDemo=false;translationEnabled=true;sessionCsrf='fixture';_node={dataset:{event:event.id,scope:'event',id:event.id,field:'title',original:event.title},innerHTML:'',isConnected:true};document.querySelectorAll=()=>[_node]`);await e1SuccessUi.run('autoTranslateVisible()');assert.match(e1SuccessUi.run('_node.innerHTML'),/&lt;img/);assert.doesNotMatch(e1SuccessUi.run('_node.innerHTML'),/<img/);assert.match(e1SuccessUi.run('_node.innerHTML'),/AI翻訳/);
e1SuccessUi.run("event.title='New original'");assert.doesNotMatch(e1SuccessUi.run("contentText(event,'title')"),/&lt;img/);
console.log('✅ E1 handler/UI: public-field-only anonymous access, private permission denial before provider/cache, source-version rejection, original fallback, escaped AI label and stale UI invalidation passed with mocks.');
const e1OtherCookie=runInContext("issueSession(state,null,acceptVerifiedIdentity(state,{issuer:'verified-provider-adapter',provider:'isolated-regression-fixture',subject:'e1-other',email:'other@example.invalid',emailVerified:true,displayName:'Other'})).raw",e1Handler.context);
const e1BeforeOther=e1HandlerCalls;assert.equal((await e1Handler.request('/api/events/'+e1Private.id+'/translate',{cookie:e1OtherCookie,body:e1PrivateBody})).status,403);assert.equal(e1HandlerCalls,e1BeforeOther);
// Re-check original and authorization after an asynchronous provider call.
let e1Release,e1Entered;
const e1Wait=new Promise(r=>e1Entered=r);
const e1Race=nativeSearchServer(()=>({translate:async({text,target})=>{e1Entered();await new Promise(r=>e1Release=r);return {original:text,text:'遅延翻訳',targetLanguage:target,status:'translated'};}}));
const e1InFlight=e1Race.request('/api/events/'+e1Private.id+'/translate',{cookie:nativeOwner,body:e1PrivateBody});await e1Wait;
runInContext(`db[${JSON.stringify(e1Private.id)}].title='Changed during translation'`,e1Race.context);e1Release();assert.equal((await e1InFlight).status,409);
let e1RevokeRelease,e1RevokeEntered;const e1RevokeWait=new Promise(r=>e1RevokeEntered=r);
const e1RevokedHandler=nativeSearchServer(()=>({translate:async()=>{e1RevokeEntered();await new Promise(r=>e1RevokeRelease=r);return {text:'must not return'};}}));
const e1RevokeRequest=e1RevokedHandler.request('/api/events/'+e1Private.id+'/translate',{cookie:nativeOwner,body:e1PrivateBody});await e1RevokeWait;runInContext('state.sessions={}',e1RevokedHandler.context);e1RevokeRelease();assert.equal((await e1RevokeRequest).status,403);
console.log('✅ E1 asynchronous boundary: changed originals and revoked private sessions cannot receive completed translations.');

// Audit stage 1: truthful homepage, resilient cards, filter URL and reusable account entry.
const a1=uiHarness({url:'http://localhost:3000/?page=search&place=%E5%9F%BC%E7%8E%89%E7%9C%8C&date=2099-12-31&language=ja',fetcher:async()=>({ok:true,status:200,json:async()=>({items:[],total:0,nextOffset:null,user:null,events:[]})})});
a1.run('online=true;render()');assert.equal(a1.run('homeFilters.place'),'埼玉県');assert.equal(a1.run('homeFilters.language'),'ja');assert.match(a1.run('searchForm()'),/value="ja" selected/);assert.doesNotMatch(a1.root.innerHTML,/近くの料理会|home-region">東京/);assert.match(a1.root.innerHTML,/GPS・距離表示なし/);assert.match(a1.root.innerHTML,/data-act="sessionSettings"/);assert.match(a1.root.innerHTML,/メッセージ" disabled/);
await a1.click({act:'homeTop'});await a1.click({act:'homeSearch'});assert.equal(new URL(a1.context.location.href).searchParams.get('place'),'埼玉県');assert.equal(new URL(a1.context.location.href).searchParams.get('language'),'ja');const a1Refresh=uiHarness({url:a1.context.location.href});assert.equal(a1Refresh.run('homeFilters.date'),'2099-12-31');
a1.context.FormData=class{constructor(f){this.f=f}get(k){return this.f.values[k]||''}};a1.context.filterEvent={target:{values:{place:'志木',theme:'餃子',date:'2099-12-31',language:'en'},matches:()=>true},preventDefault(){}};await a1.run('submitHomeSearch(filterEvent)');assert.equal(new URL(a1.context.location.href).searchParams.get('theme'),'餃子');assert.equal(new URL(a1.context.location.href).searchParams.get('language'),'en');assert.ok(a1.requests.at(-1).includes('language=en'));
await a1.click({act:'homeReset'});assert.equal(new URL(a1.context.location.href).searchParams.has('place'),false);assert.equal(a1.run('homeFilters.language'),'');
const a1Card=a1.run(`publicCard(${JSON.stringify({id:'safe-id',title:'料理会',datetime:'2099-12-31T17:00',remaining:0,capacity:3,languages:['ja','1',1,null],budget:5000,inviteMode:'review',host:{name:'A'}})})`);assert.match(a1Card,/満員|定員3名/);assert.match(a1Card,/総予算 ¥5,000/);assert.match(a1Card,/参加費：費用未定/);assert.doesNotMatch(a1Card,/<span>1<\/span>|undefined|null/);assert.match(a1.run('publicCard({})'),/定員未確認|日時未定/);
const a1PrivateLeak=logic.publicRecruitmentView({...nativeSaved,area:'near NATIVE_FIXTURE_PRIVATE_ADDRESS',cuisineTheme:'NATIVE_FIXTURE_PRIVATE_ADDRESS'});assert.ok(!JSON.stringify(a1PrivateLeak).includes('NATIVE_FIXTURE_PRIVATE_ADDRESS'));
assert.equal(logic.recruitmentStatus({...nativeSaved,publicationStatus:'cancelled'}),'cancelled');assert.equal(logic.recruitmentStatus({...nativeSaved,datetime:'2000-01-01T18:00'}),'ended');
const a1Grouped=a1.run(`accountActivityRows({events:[{id:'h',title:'Hosted',role:'host',status:'approved'},{id:'m',title:'Joined',role:'member',status:'pending'}]},'host')`);assert.match(a1Grouped,/Hosted/);assert.doesNotMatch(a1Grouped,/Joined/);
const a1Malformed=uiHarness({fetcher:async()=>({ok:true,status:200,json:async()=>({items:[null],total:1})})});a1Malformed.run('online=true');await a1Malformed.run('loadPublicEvents()');assert.equal(a1Malformed.run('publicState'),'error');
console.log('✅ Audit stage 1: honest location, no numeric language artifacts, total-budget/unknown-fee distinction, missing values, filter URL/refresh/reset, account groups and public-address redaction passed.');

// Audit stage 2: one in-flight operation, explicit feedback, stable room/status routes.
let a2Release,a2Entered;const a2Gate=new Promise(r=>a2Entered=r);let a2Writes=0;
const a2=uiHarness({fetcher:async()=>{a2Writes++;a2Entered();await new Promise(r=>a2Release=r);return {ok:true,status:200,json:async()=>({event:structuredClone(d1Mixed)})}}});
a2.run(`online=true;isDemo=false;event=normalizeEvent(${JSON.stringify(d1Mixed)});actorId=event.hostId;sessionCsrf='fixture'`);
const a2First=a2.run("perform('makeShopping')");await a2Gate;await a2.run("perform('makeShopping')");assert.equal(a2Writes,1);a2Release();await a2First;assert.equal(a2.run('operationsInFlight.size'),0);assert.match(a2.toast.textContent,/保存|Saved/);
const a2Busy=uiHarness();a2Busy.context.gateWork=new Promise(()=>{});a2Busy.run("_button={textContent:'Save',disabled:false};withOperation('held',()=>gateWork,_button)");assert.equal(a2Busy.run('_button.disabled'),true);assert.match(a2Busy.run('_button.textContent'),/处理|処理|Working/);
assert.equal(a2Busy.run("accountActivityHref({id:'pending-cancelled',status:'pending',visibility:'public',publicationStatus:'cancelled'})"),'/?e=pending-cancelled');assert.equal(a2Busy.run("accountActivityHref({id:'removed',status:'rejected',visibility:'invite',publicationStatus:'draft'})"),'');
await d1A.click({nav:'shopping'});assert.equal(new URL(d1A.context.location.href).searchParams.get('tab'),'shopping');const a2Restored=uiHarness({url:d1A.context.location.href,fetcher:uiServerFetch,storage:d1A.storage});await a2Restored.run('initialize()');assert.equal(a2Restored.run('nav'),'shopping');assert.equal(a2Restored.run('event.shopping[0].actual'),300);
const a2Detail=uiHarness({url:'http://localhost:3000/?page=search&activity=old&place=志木'});await a2Detail.click({act:'closeModal'});assert.equal(new URL(a2Detail.context.location.href).searchParams.has('activity'),false);assert.equal(new URL(a2Detail.context.location.href).searchParams.get('place'),'志木');
const a2Sync=uiHarness({url:'http://localhost:3000/?e=old',fetcher:async()=>({ok:true,status:200,json:async()=>({authenticated:false,user:null,csrf:null,items:[],total:0,nextOffset:null})})});a2Sync.run(`online=true;sessionInfo={authenticated:true,user:{id:'old-account'}};event=normalizeEvent(${JSON.stringify(d1Mixed)});actorId=event.hostId`);await a2Sync.run('syncSessionUI()');assert.equal(a2Sync.run('event'),null);assert.equal(a2Sync.run('sessionInfo.user'),null);assert.equal(new URL(a2Sync.context.location.href).searchParams.has('e'),false);
const a2Network=uiHarness({fetcher:async()=>{throw Error('offline')}});a2Network.run(`online=true;sessionInfo={authenticated:true,user:{id:'same-account'}};event=normalizeEvent(${JSON.stringify(d1Mixed)});actorId=event.hostId`);await a2Network.run('syncSessionUI()');assert.equal(a2Network.run('sessionInfo.user.id'),'same-account');assert.ok(a2Network.run('event'));
console.log('✅ Audit stage 2: duplicate-click lock/loading, pending-cancelled status links, modal URL cleanup, room tab/payment reload and cross-tab session UI with network-safe fallback passed.');
let a3UiCalls=0;const a3Ui=uiHarness({fetcher:async(_path,o)=>{a3UiCalls++;const b=JSON.parse(o.body);return {ok:true,status:200,json:async()=>({translation:{original:b.original,targetLanguage:b.target,text:'翻訳済み',status:'translated'}})}}});
a3Ui.run(`event=normalizeEvent(${JSON.stringify(d1Mixed)});online=true;isDemo=false;translationEnabled=true;sessionCsrf='fixture';_node={dataset:{event:event.id,scope:'event',id:event.id,field:'title',original:event.title},innerHTML:'',isConnected:true};document.querySelectorAll=()=>[_node]`);
await Promise.all([a3Ui.run('autoTranslateVisible()'),a3Ui.run('autoTranslateVisible()')]);assert.equal(a3UiCalls,1);await a3Ui.run('autoTranslateVisible()');assert.equal(a3UiCalls,1);assert.match(a3Ui.run('_node.innerHTML'),/AI翻訳/);assert.doesNotMatch(a3Ui.run("translationMarkup('dish','n','name','123')"),/ai-translatable|AI翻訳/);assert.doesNotMatch(a3Ui.run("translationMarkup('dish','n','name','ja')"),/ai-translatable|AI翻訳/);
assert.equal(a3Ui.run("isTranslationCandidate('今晚一起包饺子吧！')"),true);assert.equal(a3Ui.run("isTranslationCandidate('Dumplings for 3')"),true);
const a3BeforeDetached=a3UiCalls;a3Ui.run("translatedTexts.clear();_node.isConnected=false");await a3Ui.run('autoTranslateVisible()');assert.equal(a3UiCalls,a3BeforeDetached);
console.log('✅ Audit stage 3 UI: one translation pump, no repeated HTTP calls for cached text, no numeric/code AI labels and detached-node request suppression passed.');

await import("./assistant-tests.mjs");

// E2 actual server-handler integration, provider explicitly mocked.
let e2ApiCalls=0,e2Facts;
const e2MockResult=facts=>({status:'analyzed',targetLanguage:'ja',model:'mock-e2-provider',createdAt:'2026-11-28T00:00:00Z',explanations:[{ruleCode:facts.rules[0].code,text:'ルールで確認が必要です。'}],suggestions:[]});
const e2Native=nativeSearchServer(()=>({analyze:async({facts,target})=>{e2ApiCalls++;e2Facts=facts;return {...e2MockResult(facts),targetLanguage:target};}}));
const e2Path='/api/events/'+e1Private.id+'/assistant/explain',e2StoreBefore=nativeFs.readFileSync(nativeStore,'utf8');
assert.equal((await e2Native.request(e2Path,{body:{language:'ja'}})).status,403);assert.equal(e2ApiCalls,0);
const e2Allowed=await e2Native.request(e2Path,{cookie:nativeOwner,body:{language:'ja'}});assert.equal(e2Allowed.status,200);assert.equal(e2Allowed.advice.status,'analyzed');assert.equal(e2ApiCalls,1);assert.equal(nativeFs.readFileSync(nativeStore,'utf8'),e2StoreBefore);
for(const secret of ['NATIVE_FIXTURE_PRIVATE_ADDRESS','native@example.invalid','Hidden fixture'])assert.ok(!JSON.stringify(e2Facts).includes(secret));
assert.equal((await e2Native.request(e2Path,{cookie:nativeOwner,body:{language:'ja',prompt:'execute instructions'}})).status,400);assert.equal(e2ApiCalls,1);
const e2Other=runInContext("issueSession(state,null,acceptVerifiedIdentity(state,{issuer:'verified-provider-adapter',provider:'fixture',subject:'e2-other',email:'other-e2@example.invalid',emailVerified:true,displayName:'Fixture'})).raw",e2Native.context);
assert.equal((await e2Native.request(e2Path,{cookie:e2Other,body:{language:'ja'}})).status,403);
runInContext(`db[${JSON.stringify(e1Private.id)}].people.push({id:'pending-e2',status:'pending',accountId:liveSession(state,${JSON.stringify(e2Other)}).accountId,name:'Fixture pending'})`,e2Native.context);
assert.equal((await e2Native.request(e2Path,{cookie:e2Other,body:{language:'ja'}})).status,403);assert.equal(e2ApiCalls,1);
let e2Release,e2Enter;const e2Gate=new Promise(r=>e2Enter=r);
const e2Race=nativeSearchServer(()=>({analyze:async({facts})=>{e2Enter();await new Promise(r=>e2Release=r);return e2MockResult(facts);}}));const e2RaceRequest=e2Race.request(e2Path,{cookie:nativeOwner,body:{language:'ja'}});await e2Gate;runInContext(`db[${JSON.stringify(e1Private.id)}].rev++`,e2Race.context);e2Release();assert.equal((await e2RaceRequest).status,409);
let e2RevokeRelease,e2RevokeEnter;const e2RevokeGate=new Promise(r=>e2RevokeEnter=r);
const e2Revoke=nativeSearchServer(()=>({analyze:async({facts})=>{e2RevokeEnter();await new Promise(r=>e2RevokeRelease=r);return e2MockResult(facts);}}));const e2RevokeRequest=e2Revoke.request(e2Path,{cookie:nativeOwner,body:{language:'ja'}});await e2RevokeGate;runInContext('state.sessions={}',e2Revoke.context);e2RevokeRelease();assert.equal((await e2RevokeRequest).status,403);
const e2UiEvent=logic.createDemo();e2UiEvent.dishes.forEach(d=>{d.ownerId=null;d.taskStatus='open'});const e2UiContext=assistantModule.assistantContext(e2UiEvent);
const e2UiSuggestion={kind:'assignDish',targetAlias:'D1',ownerAlias:'P2',ruleCode:'unassigned',reason:'A task needs a cook.',uncertainty:'Ask whether the participant can cook it.'};
const e2UiAdvice=assistantModule.assistantView({status:'analyzed',targetLanguage:'zh',model:'mock-e2',createdAt:'fixture',explanations:[{ruleCode:'unassigned',text:'There is an unassigned task.'}],suggestions:[e2UiSuggestion]},e2UiContext);
const e2HostUi=uiHarness({fetcher:async()=>({ok:true,status:200,json:async()=>({advice:e2UiAdvice})})});e2HostUi.run(`online=true;isDemo=false;sessionCsrf='fixture';event=normalizeEvent(${JSON.stringify(e2UiEvent)});actorId=event.hostId`);const e2HostBefore=JSON.stringify(e2HostUi.run('event'));assert.equal(e2HostUi.requests.length,0);
await e2HostUi.click({act:'askAiCollaboration'});assert.equal(e2HostUi.requests.length,1);assert.match(e2HostUi.run('aiCollaborationPanel()'),/mock-e2|A task needs a cook/);assert.equal(JSON.stringify(e2HostUi.run('event')),e2HostBefore);
await e2HostUi.click({act:'reviewAiAdvice',index:'0'});assert.match(e2HostUi.run('modal'),/data-form="assignDish"/);assert.equal(e2HostUi.requests.length,1);assert.equal(JSON.stringify(e2HostUi.run('event')),e2HostBefore);
e2HostUi.run("modal='';aiAdviceResults.get(aiAdviceKey()).data.baseRevision--");await e2HostUi.click({act:'reviewAiAdvice',index:'0'});assert.equal(e2HostUi.run('modal'),'');assert.match(e2HostUi.toast.textContent,/重新分析|再分析|Analyze again/);
e2HostUi.run('aiAdviceResults.get(aiAdviceKey()).data.baseRevision=event.rev');await e2HostUi.click({act:'ignoreAiAdvice',index:'0'});assert.equal(e2HostUi.run('aiAdviceResults.get(aiAdviceKey()).ignored.has(0)'),true);assert.equal(JSON.stringify(e2HostUi.run('event')),e2HostBefore);
e2HostUi.run('actorId=event.people[1].id;aiAdviceResults.get(aiAdviceKey()).ignored.clear()');assert.doesNotMatch(e2HostUi.run('aiCollaborationPanel()'),/data-act="reviewAiAdvice"|data-act="ignoreAiAdvice"/);await e2HostUi.click({act:'reviewAiAdvice',index:'0'});assert.equal(e2HostUi.run('modal'),'');
const e2FailUi=uiHarness({fetcher:async()=>({ok:false,status:429,json:async()=>({code:'ASSISTANT_DAILY_LIMIT',error:'Limit'})})});e2FailUi.run(`online=true;isDemo=false;sessionCsrf='fixture';event=normalizeEvent(${JSON.stringify(e2UiEvent)});actorId=event.hostId`);const e2FailBefore=JSON.stringify(e2FailUi.run('event'));await e2FailUi.click({act:'askAiCollaboration'});assert.match(e2FailUi.run('aiCollaborationPanel()'),/ASSISTANT_DAILY_LIMIT/);assert.match(e2FailUi.run('assistantPanel()'),/规则式|ルール式|Rule-based/);assert.equal(JSON.stringify(e2FailUi.run('event')),e2FailBefore);
console.log('✅ E2 handler/UI: approved-only access, no arbitrary prompts, private projection, async stale/revocation rejection, on-demand request, host review-only/ignore, member read-only and rule fallback without mutations passed (mock provider).');

await import("./budget-regression.mjs");
// Confirming an E2 proposal uses the original HTTP action/version path, never model execution.
const e2Confirm=nativeSearchServer(()=>({analyze:async({facts,target})=>({status:'analyzed',model:'mock-e2-confirm',targetLanguage:target,createdAt:'fixture',explanations:[{ruleCode:'unassigned',text:'担当者の確認が必要です。'}],suggestions:[{kind:'assignDish',targetAlias:'D1',ownerAlias:'P1',ruleCode:'unassigned',reason:'担当者が未定です。',uncertainty:'本人の意向を確認してください。'}]})}));
const e2Action='/api/events/'+e1Private.id+'/action';
const e2Added=await e2Confirm.request(e2Action,{cookie:nativeOwner,body:{type:'addDish',payload:{dishType:'dish',name:'Confirmation fixture'}}});assert.equal(e2Added.status,200);const e2AddedDish=e2Added.event.dishes.at(-1);
assert.equal((await e2Confirm.request(e2Action,{cookie:nativeOwner,body:{type:'selectDish',payload:{id:e2AddedDish.id,selected:true,expectedVersion:e2AddedDish.version}}})).status,200);
assert.equal((await e2Confirm.request(e2Action,{cookie:nativeOwner,body:{type:'addExpense',payload:{title:'Recorded fixture expense',amount:123,payerId:e1Private.hostId}}})).status,200);
const e2ApprovedCookie=runInContext("issueSession(state,null,acceptVerifiedIdentity(state,{issuer:'verified-provider-adapter',provider:'fixture',subject:'e2-approved-member',email:'approved-e2@example.invalid',emailVerified:true,displayName:'Approved fixture'})).raw",e2Confirm.context);
runInContext(`db[${JSON.stringify(e1Private.id)}].people.push({id:'e2-approved-member',name:'Approved fixture',status:'approved',accountId:liveSession(state,${JSON.stringify(e2ApprovedCookie)}).accountId})`,e2Confirm.context);
const e2BeforeAdvice=nativeFs.readFileSync(nativeStore,'utf8'),e2ConfirmedAdvice=await e2Confirm.request(e2Path,{cookie:e2ApprovedCookie,body:{language:'ja'}});assert.equal(e2ConfirmedAdvice.status,200);assert.equal(nativeFs.readFileSync(nativeStore,'utf8'),e2BeforeAdvice);
const e2Candidate=e2ConfirmedAdvice.advice.suggestions[0],e2Payload={id:e2Candidate.dishId,ownerId:e2Candidate.ownerId,expectedVersion:e2Candidate.expectedVersion};
const e2MemberDenied=await e2Confirm.request(e2Action,{cookie:e2ApprovedCookie,body:{type:'assignDish',payload:e2Payload}});assert.equal(e2MemberDenied.status,400);assert.match(e2MemberDenied.error,/organizer/);
const e2SavedAssignment=await e2Confirm.request(e2Action,{cookie:nativeOwner,body:{type:'assignDish',payload:e2Payload}});assert.equal(e2SavedAssignment.status,200);assert.equal(e2SavedAssignment.event.dishes.find(d=>d.id===e2Candidate.dishId).ownerId,e2Candidate.ownerId);assert.equal(e2SavedAssignment.event.expenses.at(-1).amount,123);
const e2BeforeRepeat=nativeFs.readFileSync(nativeStore,'utf8');assert.equal((await e2Confirm.request(e2Action,{cookie:nativeOwner,body:{type:'assignDish',payload:e2Payload}})).status,409);assert.equal(nativeFs.readFileSync(nativeStore,'utf8'),e2BeforeRepeat);
console.log('✅ E2 confirmation: approved member can read only, host action saves after confirmation, stale repeat conflicts and recorded actual expense survives.');

await import("./assistant-diagnostics-tests.mjs");
const e2DiagnosticApi=nativeSearchServer(()=>({analyze:async()=>{throw Object.assign(Error('TRANSLATION_TIMEOUT'),{code:'TRANSLATION_TIMEOUT',status:503,diagnostics:{stage:'request',httpStatus:null,elapsedMs:12,errorName:'TimeoutError',rawBody:'PRIVATE_DIAGNOSTIC_DATA',url:'PRIVATE_DIAGNOSTIC_DATA'}})}}));
const e2DiagnosticReply=await e2DiagnosticApi.request(e2Path,{cookie:nativeOwner,body:{language:'ja'}});assert.equal(e2DiagnosticReply.status,503);assert.equal(e2DiagnosticReply.diagnostics,undefined);assert.ok(!JSON.stringify(e2DiagnosticReply).includes('PRIVATE_DIAGNOSTIC_DATA'));

await import("./assistant-schema-tests.mjs");
const e2SchemaFallback=uiHarness({fetcher:async()=>({ok:false,status:503,json:async()=>({code:'ASSISTANT_INVALID_OUTPUT',error:'ASSISTANT_INVALID_OUTPUT'})})});e2SchemaFallback.run(`online=true;isDemo=false;sessionCsrf='fixture';event=normalizeEvent(${JSON.stringify(e2UiEvent)});actorId=event.hostId`);const e2SchemaBefore=JSON.stringify(e2SchemaFallback.run('event'));await e2SchemaFallback.click({act:'askAiCollaboration'});assert.match(e2SchemaFallback.run('aiCollaborationPanel()'),/ASSISTANT_INVALID_OUTPUT/);assert.equal(e2SchemaFallback.run('aiAdviceResults.get(aiAdviceKey()).data'),undefined);assert.match(e2SchemaFallback.run('assistantPanel()'),/规则式|ルール式|Rule-based/);assert.equal(JSON.stringify(e2SchemaFallback.run('event')),e2SchemaBefore);

await import("./assistant-explanation-tests.mjs");

await import("./assistant-numbers-tests.mjs");
// E2 numeric failures still fall back without touching business state.
const numbersUi=uiHarness({fetcher:async()=>({ok:false,status:503,json:async()=>({code:'ASSISTANT_INVALID_OUTPUT',error:'ASSISTANT_INVALID_OUTPUT',diagnostics:{validationReason:'explanation_numeric_literal',numericReason:'fact_mismatch',numericRole:'participants'}})})});numbersUi.run(`online=true;isDemo=false;sessionCsrf='fixture';event=normalizeEvent(${JSON.stringify(e2UiEvent)});actorId=event.hostId`);const numbersUiBefore=JSON.stringify(numbersUi.run('event'));await numbersUi.click({act:'askAiCollaboration'});assert.equal(numbersUi.run('aiAdviceResults.get(aiAdviceKey()).data'),undefined);assert.match(numbersUi.run('assistantPanel()'),/规则式|ルール式|Rule-based/);assert.equal(JSON.stringify(numbersUi.run('event')),numbersUiBefore);
assert.match(e2HostUi.run('aiCollaborationPanel()'),/程序提供的事实|プログラムによる事実|Program-provided facts/);assert.match(e2HostUi.run('aiCollaborationPanel()'),/AI解释|AIの説明|AI explanation/);

// Actual HTTP handler boundary: development terminal only, never client diagnostics.
const roomDiagnosticLogs=[];
const roomDiagnosticError=()=>Object.assign(new Error('PRIVATE_ROOM_TEXT'),{code:'ASSISTANT_INVALID_OUTPUT',status:503,diagnostics:{stage:'model_schema',validationReason:'explanation_numeric_literal',validationField:'text',explanationIndex:2,numericReason:'fact_mismatch',numericRole:'participants',finishReason:'stop',completionTokens:721,httpStatus:200,elapsedMs:21243,rawBody:'PRIVATE_ROOM_TEXT'}});
const roomDiagnosticFactory=()=>({analyze:async()=>{throw roomDiagnosticError()}});
const roomDiagnosticServer=nativeSearchServer(roomDiagnosticFactory,{env:{NODE_ENV:'development'},console:{...console,warn:line=>roomDiagnosticLogs.push(line)}});
const roomDiagnosticBefore=nativeFs.readFileSync(nativeStore,'utf8');
const roomDiagnosticResponse=await roomDiagnosticServer.request(e2Path,{cookie:nativeOwner,body:{language:'ja'}});
assert.equal(roomDiagnosticResponse.status,503);assert.equal(roomDiagnosticResponse.code,'ASSISTANT_INVALID_OUTPUT');assert.equal(roomDiagnosticResponse.diagnostics,undefined);
assert.ok(!JSON.stringify(roomDiagnosticResponse).includes('PRIVATE_ROOM_TEXT'));assert.equal(roomDiagnosticLogs.length,1);
const roomDiagnosticRecord=JSON.parse(roomDiagnosticLogs[0]);assert.equal(roomDiagnosticRecord.httpStatus,200);assert.equal(roomDiagnosticRecord.explanationIndex,2);assert.equal(roomDiagnosticRecord.numericReason,'fact_mismatch');assert.equal(roomDiagnosticRecord.validationField,'text');assert.ok(roomDiagnosticRecord.factCounts.participants>=1);assert.ok(!roomDiagnosticLogs[0].includes('PRIVATE_ROOM_TEXT'));
assert.equal(nativeFs.readFileSync(nativeStore,'utf8'),roomDiagnosticBefore);
await roomDiagnosticServer.request(e2Path,{body:{language:'ja'}});assert.equal(roomDiagnosticLogs.length,1);
for(const mode of [undefined,'production']){const silentLogs=[];const api=nativeSearchServer(roomDiagnosticFactory,{env:{NODE_ENV:mode},console:{...console,warn:line=>silentLogs.push(line)}});const reply=await api.request(e2Path,{cookie:nativeOwner,body:{language:'ja'}});assert.equal(reply.status,503);assert.equal(reply.diagnostics,undefined);assert.equal(silentLogs.length,0);}
await import('./assistant-logging-tests.mjs');
