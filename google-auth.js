// Node-only Supabase OAuth adapter. Browser input never supplies an identity.
import {createRequire} from 'node:module';
import {digest,secret,securityError} from './session-security.js';
const require=createRequire(import.meta.url);
export function googleConfiguration(env={}){
 const missing=['APP_ORIGIN','SUPABASE_URL'].filter(k=>!env[k]);if(!env.SUPABASE_PUBLISHABLE_KEY&&!env.SUPABASE_ANON_KEY)missing.push('SUPABASE_PUBLISHABLE_KEY');
 if(missing.length)return {configured:false,reason:'GOOGLE_NOT_CONFIGURED',fields:missing};
 const invalid=[];let origin,supabase,key=env.SUPABASE_PUBLISHABLE_KEY||env.SUPABASE_ANON_KEY;
 try{origin=new URL(env.APP_ORIGIN);const local=['localhost','127.0.0.1','[::1]'].includes(origin.hostname);if(origin.origin!==String(env.APP_ORIGIN).replace(/\/$/,'')||origin.username||origin.password||!(origin.protocol==='https:'||origin.protocol==='http:'&&local))throw Error();}catch{invalid.push('APP_ORIGIN');}
 try{supabase=new URL(env.SUPABASE_URL);const projectHost=/^[a-z0-9-]+\.supabase\.(co|in)$/.test(supabase.hostname);const knownRest=projectHost&&['/rest/v1','/rest/v1/'].includes(supabase.pathname);if(supabase.protocol!=='https:'||supabase.username||supabase.password||supabase.search||supabase.hash||supabase.pathname!=='/'&&!knownRest)throw Error();}catch{invalid.push('SUPABASE_URL');}
 try{if(key.startsWith('sb_secret_'))throw Error();if(!key.startsWith('sb_publishable_')){const claim=JSON.parse(Buffer.from(key.split('.')[1]||'','base64url').toString());if(claim.role!=='anon')throw Error();}}catch{invalid.push(env.SUPABASE_PUBLISHABLE_KEY?'SUPABASE_PUBLISHABLE_KEY':'SUPABASE_ANON_KEY');}
 if(invalid.length)return {configured:false,reason:'GOOGLE_CONFIG_INVALID',fields:invalid};
 // Dashboard REST examples include /rest/v1. The SDK needs the same project's root.
 return {configured:true,origin:origin.origin,supabase:supabase.origin,key,secure:origin.protocol==='https:',callback:origin.origin+'/api/auth/callback'};
}

export function safeReturnPath(value,origin){try{const u=new URL(value||'/',origin);if(u.origin!==origin||!['/','/index.html'].includes(u.pathname))return '/?account=1';const params=new URLSearchParams();for(const key of ['e','page','invite','activity'])if(u.searchParams.has(key))params.set(key,u.searchParams.get(key));params.set('account','1');return u.pathname+'?'+params;}catch{return '/?account=1';}}
export function providerIdentity(user,config){
 if(!user||typeof user.id!=='string'||!user.id||typeof user.email!=='string'||!user.email.includes('@')||!Number.isFinite(Date.parse(user.email_confirmed_at))||user.is_anonymous||!user.identities?.some(i=>i.provider==='google'))throw securityError('Google identity could not be verified.',403,'GOOGLE_IDENTITY_INVALID');
 return {issuer:'verified-provider-adapter',provider:'supabase:'+config.supabase,subject:user.id,email:user.email,emailVerified:true,displayName:String(user.user_metadata?.full_name||user.user_metadata?.name||'').slice(0,35)};
}
export function createGoogleAuth({env=process.env,clientFactory=null,clock=()=>Date.now()}={}){
 const config=googleConfiguration(env),flows=new Map();let dependencyReady=!!clientFactory;
 if(!dependencyReady)try{require.resolve('@supabase/supabase-js');dependencyReady=true}catch{}
 const clearCookie=`mk_oauth=; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=0${config.secure?'; Secure':''}`;
 const flowCookie=req=>{const matches=String(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith('mk_oauth='));return matches.length===1&&/^flow_[a-f0-9]{64}$/.test(matches[0].slice(9))?matches[0].slice(9):'';};
 function checkHost(req){if(!config.configured)throw securityError('Check server configuration: '+config.fields.join(', '),501,config.reason);if(req.headers.host!==new URL(config.origin).host)throw securityError('Open the configured App address before logging in.',403,'GOOGLE_ORIGIN_MISMATCH');}
 function cleanup(){for(const [key,f]of flows)if(f.until<=clock())flows.delete(key);}
 async function makeClient(){if(!dependencyReady)throw securityError('Google login dependency is missing. Run npm install and restart.',503,'GOOGLE_SDK_MISSING');try{const createClient=clientFactory||(await import('@supabase/supabase-js')).createClient;return createClient(config.supabase,config.key,{auth:{flowType:'pkce',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(url,init={})=>fetch(url,{...init,redirect:'error',signal:init.signal?AbortSignal.any([init.signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000)})}});}catch(e){if(e.code==='GOOGLE_SDK_MISSING')throw e;throw securityError('Unable to initialize Google login.',503,'GOOGLE_SDK_UNAVAILABLE');}}
 return {
  configured:config.configured,ready:config.configured&&dependencyReady,reason:config.reason,configurationFields:config.fields||[],dependencyReady,origin:config.origin,clearCookie,
  async begin(req,body,{previousHash=null,bindEventId=null}={}){
   checkHost(req);cleanup();if(flows.size>=200)throw securityError('Too many login attempts. Try again later.',503,'GOOGLE_FLOW_CAPACITY');
   // A new login in this browser invalidates the earlier pending attempt.
   const previous=flowCookie(req);if(previous)flows.delete(digest(previous));
   const raw=secret('flow'),key=digest(raw);const pending={previousHash,bindEventId,returnTo:safeReturnPath(body.returnTo,config.origin),until:clock()+5*60000};flows.set(key,pending);
   let client,data;
   try{client=await makeClient();const reply=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:config.callback,skipBrowserRedirect:true,queryParams:{prompt:'select_account'}}});if(reply.error||!reply.data?.url)throw Error();data=reply.data;const target=new URL(data.url);if(target.origin!==config.supabase||target.pathname!=='/auth/v1/authorize'||target.searchParams.get('provider')!=='google')throw Error();}
   catch(e){flows.delete(key);if(e.code==='GOOGLE_SDK_MISSING'||e.code==='GOOGLE_SDK_UNAVAILABLE')throw e;throw securityError('Unable to start Google login. Check the provider configuration.',502,'GOOGLE_START_FAILED');}
   flows.set(key,{...pending,client,flowId:data.flowId});
   return {url:data.url,cookie:`mk_oauth=${raw}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=300${config.secure?'; Secure':''}`};
  },
  async complete(req){
   checkHost(req);cleanup();const raw=flowCookie(req),flow=raw&&flows.get(digest(raw));if(!flow)throw securityError('Login expired or was already used. Start again.',401,'GOOGLE_FLOW_INVALID');flows.delete(digest(raw));
   const params=new URL(req.url,config.origin).searchParams,code=params.get('code');if(params.has('error')||!code||code.length>4096)throw securityError('Google login was cancelled or rejected.',401,'GOOGLE_CANCELLED');
   try{
    const result=await flow.client.auth.exchangeCodeForSession(code,flow.flowId?{flowId:flow.flowId}:undefined);
    if(result.error||!result.data?.session?.access_token)throw Error();
    const checked=await flow.client.auth.getUser(result.data.session.access_token);
    if(checked.error)throw Error();
    const identity=providerIdentity(checked.data?.user,config);
    return {identity,previousHash:flow.previousHash,bindEventId:flow.bindEventId,returnTo:flow.returnTo};
   }catch(e){if(e.code==='GOOGLE_IDENTITY_INVALID')throw e;throw securityError('Google login verification failed. Start again.',401,'GOOGLE_VERIFY_FAILED');}
   finally{try{await flow.client.auth.stopAutoRefresh?.();}catch{}}
  },
  cancel(req){const raw=flowCookie(req);if(raw)flows.delete(digest(raw));return !!raw;}
 };
}
