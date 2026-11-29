import './load-env.mjs';
import {createAssistantFailureLogger} from './assistant-diagnostics.js';
import {assistantContext,assistantView} from './assistant-context.js';
import {createTranslationService,translationTarget,safeAiFailure} from './translation.js';
import {createGoogleAuth} from './google-auth.js';
import {digest,secret,equalSecret,securityError,scrubEvent,migrateDocument,readCookie,liveSession,csrfFor,requireCsrf,issueSession,setSessionCookie,actorFor,verifiedAccount,requireEnrollment,validInvite,rotateInvite,removeMemberSessions,acceptVerifiedIdentity} from './session-security.js';
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,existsSync,renameSync,mkdirSync,unlinkSync,realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join,extname,resolve} from 'node:path';
import {ruleAssistantProvider,newEvent,uid,accessToken,eventPolicy,assertGuestEnrollment,nowISO,memberFromToken,publicView,applyAction,logAction,normalizeEvent,actionVersion,validateAvatar,occupiedSeats,assertJoinAvailable,aiRequestContext,isPublicRecruiting,publicRecruitmentView} from './logic.js';
const googleAuth=createGoogleAuth({env:process.env});
const assistantFailureLogger=createAssistantFailureLogger({env:process.env});
const root=dirname(fileURLToPath(import.meta.url));
// The old file is read-only input. New security state has its own atomic document.
const legacyFile=resolve(process.env.DB_FILE||join(root,'data','events.json'));
const dbFile=resolve(process.env.SECURE_DB_FILE||join(dirname(legacyFile),'secure-store.json'));
const canonical=p=>{try{return realpathSync(p)}catch(e){if(e.code!=='ENOENT')throw e;return resolve(p)}};
if(canonical(dbFile)===canonical(legacyFile))throw Error('SECURE_DB_FILE must differ from the legacy DB_FILE');
mkdirSync(dirname(dbFile),{recursive:true});
let state;try{const parsed=JSON.parse(readFileSync(dbFile,'utf8'));if(parsed.storeVersion!==1)throw Error('Invalid secure store version');state=migrateDocument(parsed);}catch(e){if(e.code!=='ENOENT')throw e;let old={};try{old=JSON.parse(readFileSync(legacyFile,'utf8'));}catch(cause){if(cause.code!=='ENOENT')throw cause;}state=migrateDocument(old);}
let db=state.events;
const translationService=createTranslationService({env:process.env,file:dbFile+'.translations.json'});
function commitState(next){next.events=Object.fromEntries(Object.entries(next.events).map(([id,ev])=>[id,scrubEvent(ev)]));const temp=dbFile+'.tmp-'+uid();try{writeFileSync(temp,JSON.stringify(next,null,2),{mode:0o600,flag:'wx'});renameSync(temp,dbFile);}catch(cause){try{unlinkSync(temp)}catch{}const e=new Error('Unable to save event. No changes were committed.');e.status=500;e.code='SAVE_FAILED';throw e;}state=next;db=state.events;}
function commitEvent(ev){const next=structuredClone(state);next.events[ev.id]=ev;commitState(next);}
function session(req){return liveSession(state,readCookie(req));}
function secureCookie(req){return process.env.COOKIE_SECURE==='1'||!!req.socket?.encrypted;}
function finishSession(req,res,issued){setSessionCookie(res,issued.raw,secureCookie(req),issued.value.expiresAt);}
function withSession(req,ev,prefix){const next=structuredClone(state),old=session(req);const issued=issueSession(next,old,null,Date.now(),prefix);if(old)delete next.sessions[digest(readCookie(req))];issued.value.memberships[ev.id]=ev.people.find(p=>p.id===ev.hostId)?.id;return {next,issued};}
function memberView(ev,actor){return publicView(ev,actor);}
function myEvents(current){return Object.values(db).flatMap(ev=>{const actor=actorFor(state,ev,current)||(current?.accountId&&ev.visibility==='public'&&(ev.people||[]).find(p=>p.accountId===current.accountId&&p.status==='rejected'));return actor?[{id:ev.id,title:ev.title,datetime:ev.datetime,status:actor.status,role:actor.id===ev.hostId?'host':'member',publicationStatus:ev.publicationStatus||'draft',visibility:ev.visibility||'invite'}]:[]});}
function inviteOf(req){return new URL(req.url,'http://localhost').searchParams.get('invite')||'';}

const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json'};
function respond(res,status,json){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(json));}
async function readBody(req){let text='';for await(const chunk of req){text+=chunk;if(text.length>150000){const e=new Error('Request too large');e.status=413;throw e}}return text?JSON.parse(text):{}}
// Single-process baseline limits. Socket address only: never trust client X-Forwarded-For.
const limit = new Map();
function rateLimit(req,res,bucket,max,windowMs){const now=Date.now();for(const [key,value]of limit)if(value.until<=now)limit.delete(key);const key=JSON.stringify([req.socket?.remoteAddress||'unknown',bucket]);let value=limit.get(key);if(!value){if(limit.size>=10000){respond(res,503,{code:'RATE_LIMIT_CAPACITY',error:'Try again later'});return false;}value={count:0,until:now+windowMs};limit.set(key,value);}if(++value.count>max){res.setHeader('Retry-After',String(Math.max(1,Math.ceil((value.until-now)/1000))));respond(res,429,{code:'RATE_LIMITED',error:'Too many requests. Try again later.'});return false;}return true;}

const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;const assistantRequest=req.method==='POST'&&/^\/api\/events\/[a-zA-Z0-9_-]+\/assistant\/explain$/.test(path);let assistantLogContext=null;res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
 try{
  if(path.startsWith('/api/')){
   if(!rateLimit(req,res,'api',300,60000))return;
   const credential=req.headers['x-access-token'];if(credential!==undefined&&(typeof credential!=='string'||credential.length>512))return respond(res,401,{error:'Invalid credential'});
   if(req.method==='POST'){
    if((req.headers['content-type']||'').split(';')[0].trim().toLowerCase()!=='application/json')return respond(res,415,{error:'Use application/json'});
    if(req.headers.origin){let same=false;try{same=new URL(req.headers.origin).host===req.headers.host;}catch{}if(!same)return respond(res,403,{error:'Cross-origin writes are not allowed'});}
    if(!rateLimit(req,res,'writes',120,60000))return;requireCsrf(req,state);
   }
  }
  if(path==='/api/health')return respond(res,200,{ok:true,mode:'multiuser',sessionMode:'cookie',authAdapter:'supabase-google-pkce-v1',publicSearchApiVersion:1,emailAuthConfigured:false,googleAuthConfigured:googleAuth.ready,googleConfigValid:googleAuth.configured,googleSdkInstalled:googleAuth.dependencyReady,googleConfigurationFields:googleAuth.configurationFields});
  if(path==='/api/auth/session'&&req.method==='GET'){
   const raw=readCookie(req),current=session(req),account=verifiedAccount(state,current);if(raw&&!current)setSessionCookie(res,'',secureCookie(req));
   const sessions=current?Object.values(state.sessions).filter(s=>s.expiresAt>Date.now()&&!s.revokedAt&&(account?s.accountId===account.id:s.id===current.id)).map(s=>({id:s.id,createdAt:s.createdAt,expiresAt:s.expiresAt,current:s.id===current.id})):[];
   return respond(res,200,{authenticated:!!current,csrf:current?csrfFor(raw):null,expiresAt:current?.expiresAt||null,user:account?{id:account.id,email:account.email,emailVerified:true,displayName:account.displayName}:null,sessions,events:myEvents(current),emailAuthConfigured:false,googleAuthConfigured:googleAuth.ready,googleConfigValid:googleAuth.configured,googleSdkInstalled:googleAuth.dependencyReady,googleConfigurationFields:googleAuth.configurationFields});
  }
  if(path==='/api/auth/login'&&req.method==='POST'){
   if(!rateLimit(req,res,'google-login',10,600000))return;const body=await readBody(req),current=session(req);let bindEventId=null;
   if(body.bindEventId){const ev=db[body.bindEventId],actor=ev&&actorFor(state,ev,current);if(!actor||actor.status==='rejected')throw securityError('Existing membership required to bind an activity');bindEventId=ev.id;}
   const started=await googleAuth.begin(req,body,{previousHash:current?digest(readCookie(req)):null,bindEventId});res.setHeader('Set-Cookie',started.cookie);return respond(res,200,{url:started.url});
  }
  if(path==='/api/auth/callback'&&req.method==='GET'){
   try{
    const result=await googleAuth.complete(req);const previous=result.previousHash?state.sessions[result.previousHash]:null;
    if(result.previousHash&&(!previous||previous.revokedAt||previous.expiresAt<=Date.now()||previous.accountId&&!verifiedAccount(state,previous)))throw securityError('The original session expired or was revoked.',401,'GOOGLE_ORIGINAL_SESSION_LOST');
    const next=structuredClone(state),accountId=acceptVerifiedIdentity(next,result.identity);if(next.accounts[accountId].disabled)throw securityError('Account disabled');
    if(result.bindEventId){const ev=next.events[result.bindEventId],actor=ev&&actorFor(next,ev,previous);if(!actor||actor.status==='rejected'||actor.accountId&&actor.accountId!==accountId||previous.accountId&&previous.accountId!==accountId)throw securityError('This activity belongs to another identity.',403,'GOOGLE_BINDING_DENIED');actor.accountId=accountId;}
    const issued=issueSession(next,previous,accountId);if(previous)delete next.sessions[result.previousHash];commitState(next);
    let header;setSessionCookie({setHeader(k,v){header=v}},issued.raw,secureCookie(req),issued.value.expiresAt);res.setHeader('Set-Cookie',[header,googleAuth.clearCookie]);res.setHeader('Location',result.returnTo);res.writeHead(303);return res.end('');
   }catch(err){res.setHeader('Set-Cookie',googleAuth.clearCookie);const allowed=['GOOGLE_FLOW_INVALID','GOOGLE_CANCELLED','GOOGLE_VERIFY_FAILED','GOOGLE_IDENTITY_INVALID','GOOGLE_ORIGINAL_SESSION_LOST','GOOGLE_BINDING_DENIED','SAVE_FAILED'];const code=allowed.includes(err.code)?err.code:'GOOGLE_CALLBACK_FAILED';res.setHeader('Location','/?authError='+code);res.writeHead(303);return res.end('');}
  }
  if(path==='/api/auth/verify')return respond(res,501,{code:'EMAIL_AUTH_NOT_CONFIGURED',error:'Email OTP is not configured. Use Google login.'});
  if(path==='/api/auth/logout'&&req.method==='POST'){
   const current=session(req);if(current){const next=structuredClone(state);delete next.sessions[digest(readCookie(req))];commitState(next);}let header;setSessionCookie({setHeader(k,v){header=v}},'',secureCookie(req));res.setHeader('Set-Cookie',googleAuth.cancel(req)?[header,googleAuth.clearCookie]:header);return respond(res,200,{ok:true});
  }
  if(path==='/api/auth/revoke'&&req.method==='POST'){
   const body=await readBody(req);const current=session(req);if(!current)throw securityError('Login required',401);const target=Object.entries(state.sessions).find(([,s])=>s.id===body.sessionId);if(!target||!(target[1].id===current.id||(current.accountId&&target[1].accountId===current.accountId)))throw securityError('Session not available');const next=structuredClone(state);delete next.sessions[target[0]];commitState(next);if(target[1].id===current.id)setSessionCookie(res,'',secureCookie(req));return respond(res,200,{ok:true});
  }
  if(path==='/api/auth/link-event'&&req.method==='POST'){
   const body=await readBody(req),current=session(req),account=verifiedAccount(state,current),ev=typeof body.eventId==='string'&&Object.hasOwn(db,body.eventId)?db[body.eventId]:null;if(!account||!ev)throw securityError('Verified account and existing membership required');const actor=actorFor(state,ev,current);if(!actor||actor.status==='rejected'||actor.accountId&&actor.accountId!==account.id)throw securityError('Membership not available');const next=structuredClone(state);next.events[ev.id].people.find(p=>p.id===actor.id).accountId=account.id;commitState(next);return respond(res,200,{ok:true});
  }
  if(path==='/api/auth/profile'&&req.method==='POST'){
   const body=await readBody(req),current=session(req),account=verifiedAccount(state,current);if(!account)throw securityError('Verified account required',403,'VERIFIED_ACCOUNT_REQUIRED');const displayName=String(body.displayName||'').trim().slice(0,35);if(!displayName)throw securityError('Display name required',400);const next=structuredClone(state);next.accounts[account.id].displayName=displayName;next.accounts[account.id].updatedAt=Date.now();commitState(next);return respond(res,200,{ok:true,displayName});
  }
  if(path==='/api/auth/migrate'&&req.method==='POST'){
   if(!rateLimit(req,res,'migrate',20,600000))return;const body=await readBody(req);if(typeof body.eventId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(body.eventId)||typeof body.token!=='string'||body.token.length>512)throw securityError('Invalid old credential',401);const original=Object.hasOwn(db,body.eventId)?db[body.eventId]:null;if(!original)throw securityError('Invalid old credential',401);const ev=scrubEvent(original),actor=ev.people.find(p=>p.status!=='rejected'&&equalSecret(p.legacyCredentialHash,digest(body.token)));if(!actor)throw securityError('Invalid or already migrated credential',401);const next=structuredClone(state),old=session(req);if(actor.accountId&&actor.accountId!==old?.accountId)throw securityError('Account mismatch');const issued=issueSession(next,old);if(old)delete next.sessions[digest(readCookie(req))];issued.value.memberships[ev.id]=actor.id;if(old?.accountId)actor.accountId=old.accountId;delete actor.legacyCredentialHash;next.events[ev.id]=ev;commitState(next);finishSession(req,res,issued);return respond(res,200,{ok:true,event:memberView(ev,actor),actorId:actor.id});
  }
  if(path==='/api/public-events'&&req.method==='GET'){
   const params=new URL(req.url,'http://localhost').searchParams;const query=k=>String(params.get(k)||'').trim().slice(0,120).toLocaleLowerCase();const date=String(params.get('date')||'').trim().replaceAll('/','-');if(date&&(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date))throw securityError('Invalid date filter',400,'INVALID_FILTER');const offset=Number(params.get('offset')||0),limitCount=Number(params.get('limit')||50);if(!Number.isInteger(offset)||offset<0||!Number.isInteger(limitCount)||limitCount<1||limitCount>50)throw securityError('Invalid page',400,'INVALID_FILTER');
   const account=verifiedAccount(state,session(req));const matches=Object.values(db).filter(ev=>isPublicRecruiting(ev)).map(normalizeEvent).filter(ev=>(!query('place')||(ev.area+' '+ev.station).toLocaleLowerCase().includes(query('place')))&&(!(query('area')||query('region'))||ev.area.toLocaleLowerCase().includes(query('area')||query('region')))&&(!query('station')||ev.station.toLocaleLowerCase().includes(query('station')))&&(!(query('theme')||query('cuisineTheme'))||ev.cuisineTheme.toLocaleLowerCase().includes(query('theme')||query('cuisineTheme')))&&(!date||ev.datetime.slice(0,10)===date)&&(!query('language')||ev.languages.includes(query('language')))).sort((a,b)=>a.datetime.localeCompare(b.datetime)||a.id.localeCompare(b.id));
   const items=matches.slice(offset,offset+limitCount).map(ev=>publicRecruitmentView(ev,account));return respond(res,200,{publicSearchApiVersion:1,items,total:matches.length,nextOffset:offset+limitCount<matches.length?offset+limitCount:null});
  }
  const publicMatch=path.match(/^\/api\/public-events\/([a-zA-Z0-9_-]+)$/);
  if(publicMatch&&req.method==='GET'){const stored=Object.hasOwn(db,publicMatch[1])?db[publicMatch[1]]:null;if(!stored||!isPublicRecruiting(stored))return respond(res,404,{error:'Activity is not recruiting',code:'NOT_RECRUITING'});return respond(res,200,{activity:publicRecruitmentView(normalizeEvent(stored),verifiedAccount(state,session(req)))});}
  if(path==='/api/events'&&req.method==='POST'){
   if(!rateLimit(req,res,'create',20,600000))return;const data=await readBody(req);requireEnrollment(state,session(req),data);const account=verifiedAccount(state,session(req));const ev=newEvent({...data,hostName:account?.displayName||data.hostName});delete ev.hostToken;delete ev.people[0].token;if(account)ev.people[0].accountId=account.id;const inviteToken=rotateInvite(ev);const {next,issued}=withSession(req,ev,'host');next.events[ev.id]=ev;commitState(next);finishSession(req,res,issued);return respond(res,201,{event:memberView(ev,ev.people[0]),actorId:ev.hostId,inviteToken});
  }
  const translationMatch=path.match(/^\/api\/events\/([a-zA-Z0-9_-]+)\/translate$/);
  if(translationMatch&&req.method==='POST'){
   if(!rateLimit(req,res,'translations',30,60000))return;
   const body=await readBody(req),id=translationMatch[1];
   const permitted=()=>{const ev=db[id];if(!ev)throw securityError('Translation unavailable',404);const actor=actorFor(state,ev,session(req));if(!(actor?.status==='approved')&&!(body.scope==='event'&&isPublicRecruiting(ev)))throw securityError('Approved participation required',403);return ev;};
   const ev=permitted(),text=translationTarget(ev,body.scope,body.id,body.field);if(body.original!==text)throw securityError('Text changed',409,'TRANSLATION_STALE');
   const user=verifiedAccount(state,session(req));const result=await translationService.translate({eventId:id,text,target:body.target,userKey:user?.id||session(req)?.id||req.socket?.remoteAddress||'anonymous'});
   const latest=permitted();if(translationTarget(latest,body.scope,body.id,body.field)!==text)throw securityError('Text changed',409,'TRANSLATION_STALE');
   return respond(res,200,{translation:result});
  }
  const aiAdviceMatch=path.match(/^\/api\/events\/([a-zA-Z0-9_-]+)\/assistant\/explain$/);
  if(aiAdviceMatch&&req.method==='POST'){
   if(!rateLimit(req,res,'assistant-ai',10,60000))return;
   const body=await readBody(req);if(Object.keys(body).some(k=>k!=='language')||!['ja','zh','en'].includes(body.language))throw securityError('Use only language ja/zh/en',400,'ASSISTANT_INVALID_REQUEST');
   const id=aiAdviceMatch[1];
   const permitted=()=>{const ev=db[id];if(!ev)throw securityError('Event not found',404);const actor=actorFor(state,ev,session(req));if(actor?.status!=='approved')throw securityError('Approved participation required',403);return {ev,actor};};
   const {ev}=permitted(),context=assistantContext(ev),current=session(req),account=verifiedAccount(state,current);
   assistantLogContext={facts:context.facts,startedAt:Date.now()};
   const result=await translationService.analyze({eventId:id,facts:context.facts,target:body.language,userKey:account?.id||current.id});
   const latest=permitted();if(assistantContext(latest.ev).sourceHash!==context.sourceHash)throw securityError('Activity changed; analyze again',409,'ASSISTANT_STALE');
   return respond(res,200,{advice:assistantView(result,context)});
  }
  const assistantMatch=path.match(/^\/api\/events\/([a-zA-Z0-9_-]+)\/assistant$/);
  if(assistantMatch&&req.method==='GET'){
   const ev=db[assistantMatch[1]];if(!ev)return respond(res,404,{error:'Event not found'});
   const actor=actorFor(state,ev,session(req));if(!actor||actor.status!=='approved')return respond(res,403,{error:'Approved participation required'});
   return respond(res,200,ruleAssistantProvider.generate(memberView(ev,actor)));
  }
  const aiMatch=path.match(/^\/api\/events\/([a-zA-Z0-9_-]+)\/ai\/(ingredients|budget|steps)$/);
  if(aiMatch&&req.method==='POST'){
   const body=await readBody(req),stored=db[aiMatch[1]];if(!stored)return respond(res,404,{error:'Event not found'});
   const ev=normalizeEvent(stored),actor=actorFor(state,ev,session(req));if(!actor||actor.status!=='approved')return respond(res,403,{error:'Approved participation required'});
   const context=aiRequestContext(ev,body.dishId,aiMatch[2]);
   return respond(res,501,{code:'AI_NOT_CONFIGURED',configured:false,kind:context.kind,dishId:context.dishId,baseVersion:context.baseVersion,suggestions:null,error:'AI is not connected. Use manual editing.'});
  }
  const match=path.match(/^\/api\/events\/([a-zA-Z0-9_-]+)(?:\/(join|action|invite))?$/);
  if(match){let ev=Object.hasOwn(db,match[1])?db[match[1]]:null;if(!ev)return respond(res,404,{error:'Event not found'});ev=normalizeEvent(ev);
   if(match[2]==='invite'&&req.method==='POST'){
    const body=await readBody(req);ev=normalizeEvent(db[match[1]]);const actor=actorFor(state,ev,session(req));if(actor?.id!==ev.hostId||actor.status!=='approved')throw securityError('Organizer required');if(body.expectedVersion!==(ev.inviteVersion||0))throw securityError('Invite version conflict',409,'VERSION_CONFLICT');const inviteToken=rotateInvite(ev);logAction(ev,actor,'Replaced invitation');commitEvent(ev);return respond(res,200,{event:memberView(ev,actor),inviteToken});
   }
   if(match[2]==='join'&&req.method==='POST'){
    if(!rateLimit(req,res,'join',40,600000))return;const body=await readBody(req);ev=normalizeEvent(db[match[1]]);const current=session(req),existing=actorFor(state,ev,current);if(existing)return respond(res,200,{event:memberView(ev,existing),actorId:existing.id});requireEnrollment(state,current,ev);if(ev.publicationStatus==='cancelled'||ev.visibility==='public'&&!isPublicRecruiting(ev))throw securityError('Activity is not recruiting',403,'NOT_RECRUITING');if(eventPolicy(ev).visibility==='invite'&&!validInvite(ev,inviteOf(req)))throw securityError('Invalid or expired invitation');const account=verifiedAccount(state,current);if(account&&ev.people.some(p=>p.accountId===account.id&&p.status==='rejected'))throw securityError('Membership removed');const name=String(account?.displayName||body.name||'').trim().slice(0,35);if(!name)throw securityError('Name required',400);assertJoinAvailable(ev);const p={id:uid(),avatar:validateAvatar(body.avatar,name),name,lang:['zh','en','ja'].includes(body.lang)?body.lang:'zh',allergies:String(body.allergies||'').slice(0,250),avoid:String(body.avoid||'').slice(0,250),likes:String(body.likes||'').slice(0,250),status:eventPolicy(ev).reviewRequired?'pending':'approved',joined:nowISO()};if(account)p.accountId=account.id;ev.people.push(p);logAction(ev,p,`Joined as ${p.status}`);const next=structuredClone(state),issued=issueSession(next,current,null,Date.now(),'guest');if(current)delete next.sessions[digest(readCookie(req))];issued.value.memberships[ev.id]=p.id;next.events[ev.id]=ev;commitState(next);finishSession(req,res,issued);return respond(res,201,{event:memberView(ev,p),actorId:p.id});
   }
   const actor=actorFor(state,ev,session(req));
   if(req.method==='GET'&&!match[2]){
    if(!actor&&eventPolicy(ev).visibility!=='invite')return respond(res,403,{error:'Verified account required',code:'VERIFIED_ACCOUNT_REQUIRED'});
    if(!actor&&eventPolicy(ev).visibility==='invite'&&!validInvite(ev,inviteOf(req)))throw securityError('Invalid or expired invitation',404);
    if(!actor)return respond(res,200,{guestWelcome:true,id:ev.id,title:ev.title,datetime:ev.datetime,area:ev.area,inviteMode:ev.inviteMode,capacity:ev.capacity,occupied:occupiedSeats(ev),full:occupiedSeats(ev)>=ev.capacity});
    return respond(res,200,{event:publicView(ev,actor),actorId:actor.id,pending:actor.status!=='approved'});
   }
   if(match[2]==='action'&&req.method==='POST'){
    if(!actor)return respond(res,401,{error:'Please join the event first'});
    const body=await readBody(req);ev=normalizeEvent(db[match[1]]);const currentActor=actorFor(state,ev,session(req));if(!currentActor)return respond(res,401,{error:'Please join the event first'});const oldVisibility=ev.visibility;const payload=body.payload||{};if(body.type==='setEvent'&&(payload.visibility??ev.visibility)!=='invite'){requireEnrollment(state,session(req),{visibility:payload.visibility??ev.visibility});const account=verifiedAccount(state,session(req));if(currentActor.id!==ev.hostId||currentActor.accountId!==account?.id)throw securityError('Link the organizer membership to your account before publishing',403,'ACCOUNT_LINK_REQUIRED');}if(actionVersion(ev,body.type,payload)!==null&&payload.expectedVersion===undefined)return respond(res,409,{error:'Please reload this page before editing.',code:'VERSION_CONFLICT'});applyAction(ev,currentActor.id,body.type,payload);if(body.type==='setEvent'&&ev.visibility==='public'&&ev.publicationStatus==='published'&&ev.people.some(p=>['approved','pending'].includes(p.status)&&!verifiedAccount(state,{accountId:p.accountId})))throw securityError('Existing participants must link verified accounts before public publication',403,'PUBLIC_MEMBER_VERIFICATION_REQUIRED');const inviteToken=body.type==='setEvent'&&oldVisibility!==ev.visibility&&ev.visibility==='invite'?rotateInvite(ev):null;const next=structuredClone(state);next.events[ev.id]=ev;if(body.type==='rejectMember'){removeMemberSessions(next,ev.id,payload.id);for(const p of ev.people)if(p.id===payload.id)delete p.legacyCredentialHash;}commitState(next);return respond(res,200,{event:publicView(ev,currentActor),actorId:currentActor.id,...(inviteToken?{inviteToken}:{})});
   }
  }
  if(req.method==='GET'){
   const filename=path==='/'? 'index.html':path.slice(1);
   const allowed=['index.html','styles.css','app.js','logic.js','avatars.js','manifest.webmanifest','icon.svg','sw.js'];
   if(!allowed.includes(filename))return respond(res,404,{error:'Not found'});
   const file=join(root,filename);const contents=readFileSync(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'text/plain','Cache-Control':filename==='index.html'||filename.endsWith('.js')?'no-cache':'public,max-age=900'});return res.end(contents);
  }
  return respond(res,404,{error:'Not found'});
 }catch(e){if(assistantRequest&&assistantLogContext)assistantFailureLogger(e,assistantLogContext);return respond(res,e.status||400,{error:assistantRequest&&e.code==='ASSISTANT_INVALID_OUTPUT'?'AI advice unavailable. Rule reminders remain available.':e.message||'Unknown error',...(e.code?{code:e.code}:{}),...(e.diagnostics&&!assistantRequest?{diagnostics:safeAiFailure(e,e.diagnostics).diagnostics}:{})});}
});
const port=Number(process.env.PORT||3000);server.listen(port,'0.0.0.0',()=>{console.log(`Minna Kitchen running at http://localhost:${port}`);if(assistantFailureLogger.enabled)console.log('E2 development diagnostics enabled: validation errors are logged to this terminal; not returned to browsers.');console.log(googleAuth.ready?'Google OAuth ready':googleAuth.configured?'Google OAuth: install dependencies with npm install, then restart.':'Google OAuth configuration needs: '+googleAuth.configurationFields.join(', '));});
