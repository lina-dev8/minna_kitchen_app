/* F2-7 in-memory draft only. No production imports, storage or network. */
(function(root){
 'use strict';
 const clone=x=>JSON.parse(JSON.stringify(x));
 function initial(){return {title:'',description:'',start:'',end:'',region:'',city:'',station:'',venue:'',capacity:'4',visibility:'invite',enrollment:'review',languages:['ja'],sharedCooking:false,feeKind:'unknown',fixedFee:'',budget:'',split:'aa',splitNote:'',cancellation:'',participation:'',privacy:'公開ページには地域・駅名のみを表示します。詳しい住所は参加承認だけでは公開せず、主催者が対象メンバーへの共有を許可します。食事情報は必要な範囲で本人と主催者が確認します。',privacyRead:false,visibilityConfirmed:false,cancellationConfirmed:false,cover:null};}
 const textKeys=['title','description','start','end','region','city','station','venue','capacity','visibility','enrollment','feeKind','fixedFee','budget','split','splitNote','cancellation','participation','privacy'];
 const booleanKeys=['sharedCooking','privacyRead','visibilityConfirmed','cancellationConfirmed'];
 function date(value){return /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)&&Number.isFinite(Date.parse(value+'Z'))&&new Date(value+'Z').toISOString().slice(0,16)===value;}
 const fixedFee=d=>d.split==='host'?0:d.fixedFee===''?null:Number(d.fixedFee);
 function validate(d,step,{regions=[],reference='2026-11-28T00:00:00+09:00'}={}){
  const e={};const required=(k,msg)=>{if(!String(d[k]||'').trim())e[k]=msg;};
  if(step===1){required('title','料理会の名前を入力してください。');required('description','どんな料理会か紹介してください。');if(!date(d.start)||Date.parse(d.start+'+09:00')<=Date.parse(reference))e.start='開始日時を選んでください（サンプル基準日より後）。';if(!date(d.end)||date(d.start)&&Date.parse(d.end+'+09:00')<=Date.parse(d.start+'+09:00'))e.end='終了日時は開始日時より後にしてください。';if(!regions.includes(d.region))e.region='都道府県を選択してください。';required('city','公開する市区町村を入力してください。');if(!['publicVenue','privateHome'].includes(d.venue))e.venue='会場のタイプを選択してください。';const n=Number(d.capacity);if(!Number.isInteger(n)||n<1||n>70)e.capacity='人数は主催者を含め1〜70名で入力してください。';}
  if(step===2){if(!['invite','public'].includes(d.visibility))e.visibility='この公開範囲は現在選択できません。';if(!['review','direct'].includes(d.enrollment))e.enrollment='参加方法を選択してください。';if(d.venue==='privateHome'&&d.enrollment!=='review')e.enrollment='個人宅では主催者の承認が必要です。';if(!d.languages.length||d.languages.some(l=>!['ja','zh','en'].includes(l)))e.languages='交流に使える言語を1つ以上選んでください。';if(d.visibility==='public'&&!d.sharedCooking)e.sharedCooking='公開募集には一緒に調理する内容が必要です。';if(d.visibility==='public'&&Number(d.capacity)<2)e.capacity='公開料理会は主催者を含め2名以上にしてください。';}
  if(step===3){if(!['fixed','estimate','unknown'].includes(d.feeKind))e.feeKind='費用の表示方法を選んでください。';if(!['aa','host','custom'].includes(d.split))e.split='費用の負担方法を選んでください。';if(d.feeKind==='fixed'&&(fixedFee(d)===null||!Number.isInteger(fixedFee(d))||fixedFee(d)<0||fixedFee(d)>1000000))e.fixedFee='固定参加費を0円以上の整数で入力してください。';if(d.feeKind==='estimate'&&(d.budget===''||!Number.isInteger(Number(d.budget))||Number(d.budget)<0||Number(d.budget)>10000000))e.budget='活動全体の予算を0円以上の整数で入力してください。';if(d.split==='custom')required('splitNote','負担するメンバーの決め方・合意方法を説明してください。');required('cancellation','キャンセルと費用負担の規則を入力してください。');required('participation','参加前に伝えることを入力してください。');required('privacy','情報共有とプライバシーの説明を確認してください。');if(!d.privacyRead)e.privacyRead='情報共有の範囲を確認してください。';}
  if(step===4){if(!d.visibilityConfirmed)e.visibilityConfirmed='公開範囲と参加方法を確認してください。';if(!d.cancellationConfirmed)e.cancellationConfirmed='キャンセル・費用負担の規則を確認してください。';}
  return e;
 }
 function coverError(file){if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type))return 'JPEG・PNG・WebPの画像を選んでください。';if(file.size<1||file.size>5*1024*1024)return '画像は5MiB以下で選んでください。';return '';}
 function create(options={}){let data=initial(),saved=null,published=null;let savedSignature=JSON.stringify(data),step=1,revision=0;
  const dirty=()=>JSON.stringify(data)!==savedSignature;
  function update(patch){const next=clone(data);for(const k of textKeys)if(Object.hasOwn(patch,k))next[k]=String(patch[k]??'').slice(0,k==='description'?1200:['cancellation','participation','privacy','splitNote'].includes(k)?1000:120);for(const k of booleanKeys)if(Object.hasOwn(patch,k))next[k]=patch[k]===true;if(Object.hasOwn(patch,'languages'))next.languages=[...new Set(Array.isArray(patch.languages)?patch.languages:[])];if(Object.hasOwn(patch,'cover'))next.cover=patch.cover?clone(patch.cover):null;if(next.venue==='privateHome')next.enrollment='review';if(JSON.stringify(next)!==JSON.stringify(data)){if(!Object.keys(patch).every(k=>['visibilityConfirmed','cancellationConfirmed'].includes(k))){next.visibilityConfirmed=false;next.cancellationConfirmed=false;}data=next;revision++;}return clone(data);}
  const errors=s=>validate(data,s,options);
  function firstInvalid(until=4){for(let s=1;s<=until;s++)if(Object.keys(errors(s)).length)return s;return null;}
  function go(to){const target=Math.max(1,Math.min(4,Math.floor(Number(to)||1)));if(target>step){const invalid=firstInvalid(target-1);if(invalid)return {ok:false,step:invalid,errors:errors(invalid)};}step=target;return {ok:true,step};}
  function saveDraft(){saved={data:clone(data),step,revision};savedSignature=JSON.stringify(data);return {status:'draft',scope:'page-memory-only',revision};}
  function discard(){data=saved?clone(saved.data):initial();step=saved?.step||1;savedSignature=JSON.stringify(data);revision++;return clone(data);}
  function publish(){const invalid=firstInvalid();if(invalid)return {ok:false,step:invalid,errors:errors(invalid)};published={id:'prototype-created',status:'published-simulation',data:clone(data),revision};saved=null;savedSignature=JSON.stringify(data);return {ok:true,published:clone(published)};}
  return {get:()=>clone(data),errors,firstInvalid,go,update,dirty,saveDraft,discard,publish,get step(){return step;},get hasDraft(){return !!saved;},get saved(){return saved?clone(saved):null;},get published(){return published?clone(published):null;},get revision(){return revision;},newDraft(){data=initial();saved=null;published=null;step=1;savedSignature=JSON.stringify(data);revision++;}};
 }
 root.MinnaCreateModel={initial,validate,coverError,fixedFee,create};
})(globalThis);
