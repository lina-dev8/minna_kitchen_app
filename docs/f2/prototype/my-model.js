/* F2-8 anonymous identity/profile/activity fixtures. Not real accounts or sessions. */
(function(root){
 'use strict';
 const clone=x=>JSON.parse(JSON.stringify(x));
 const tabs=['upcoming','hosted','joined','applications','drafts'];
 const profiles={a:{nickname:'サンプル A',bio:'料理を通じて、いろいろな文化に出会いたいです。',avatar:'sage',languages:['ja','en'],ui:'ja',bioShared:false,activityPrivate:true},b:{nickname:'サンプル B',bio:'',avatar:'clay',languages:['zh'],ui:'ja',bioShared:false,activityPrivate:true}};
 const fixtures=[{id:'mine-host',title:'みんなで包む、週末の餃子',start:'2026-12-05T11:00',region:'埼玉県',city:'志木市',role:'host',activityStatus:'recruiting',membership:'host'},
 {id:'mine-joined',title:'季節の野菜で、ゆっくり和ごはん',start:'2026-12-12T17:00',region:'東京都',city:'中野区',role:'participant',activityStatus:'recruiting',membership:'approved'},
 {id:'mine-pending',title:'一緒につくる、冬のスープ',start:'2026-12-13T11:00',region:'福岡県',city:'福岡市中央区',role:'participant',activityStatus:'recruiting',membership:'pending'},
 {id:'mine-rejected',title:'週末の小さなお菓子会',start:'2026-12-19T14:00',region:'京都府',city:'京都市左京区',role:'participant',activityStatus:'recruiting',membership:'rejected'},
 {id:'mine-withdrawn',title:'クリスマスの多国籍ごはん',start:'2026-12-24T17:00',region:'大阪府',city:'大阪市北区',role:'participant',activityStatus:'recruiting',membership:'withdrawn'},
 {id:'mine-ended',title:'秋のおにぎり交流会',start:'2026-11-08T11:00',region:'北海道',city:'札幌市',role:'host',activityStatus:'ended',membership:'host'},
 {id:'mine-cancelled',title:'冬野菜と手づくりパスタ',start:'2026-12-20T12:00',region:'愛知県',city:'名古屋市',role:'participant',activityStatus:'cancelled',membership:'approved'}];
 function profileErrors(p){const e={};if(!String(p.nickname||'').trim())e.nickname='表示ニックネームを入力してください。';if(!Array.isArray(p.languages)||!p.languages.length||p.languages.some(l=>!['ja','zh','en'].includes(l)))e.languages='交流言語を1つ以上選んでください。';if(!['ja','zh','en'].includes(p.ui))e.ui='表示言語を選んでください。';return e;}
 function action(row){if(row.role==='draft')return 'edit';if(row.activityStatus==='cancelled')return 'cancelled';if(row.activityStatus==='ended')return 'history';if(row.role==='host')return 'room';if(row.membership==='approved')return 'room';return 'application';}
 function project(row){const keys=['id','title','start','region','city','role','activityStatus','membership','source','createdId','eventId','step'];return Object.fromEntries(keys.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]));}
 function filter(rows,tab){return rows.filter(r=>tab==='hosted'?r.role==='host':tab==='joined'?r.role==='participant'&&r.membership==='approved':tab==='applications'?['pending','rejected','withdrawn'].includes(r.membership):tab==='drafts'?r.role==='draft':r.role!=='draft'&&Date.parse((r.start||'')+'+09:00')>Date.parse('2026-11-28T00:00:00+09:00')&&['recruiting','invite'].includes(r.activityStatus)&&(r.role==='host'||r.membership==='approved')).sort((a,b)=>(a.start||'9999').localeCompare(b.start||'9999'));}
 function create(){const state=clone(profiles);return {profile(id){return state[id]?clone(state[id]):null;},save(id,p){if(!state[id])throw Error('NO_MOCK_ACCOUNT');const e=profileErrors(p);if(Object.keys(e).length)return {ok:false,errors:e};state[id]={nickname:String(p.nickname).trim().slice(0,35),bio:String(p.bio||'').slice(0,200),avatar:['sage','clay','oat'].includes(p.avatar)?p.avatar:'sage',languages:[...new Set(p.languages)],ui:p.ui,bioShared:p.bioShared===true,activityPrivate:true};return {ok:true,profile:clone(state[id])};},rows(id){return id==='a'?clone(fixtures):[];}};}
 root.MinnaMyModel={tabs,profileErrors,action,project,filter,create};
})(globalThis);
