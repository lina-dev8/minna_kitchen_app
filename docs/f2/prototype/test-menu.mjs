import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
const c=createContext({URL,URLSearchParams,Date});
for(const f of ['model.js','menu-model.js'])runInContext(readFileSync(new URL(f,import.meta.url),'utf8'),c);
const create=c.MinnaMenuModel.create;let n=0;
const eq=(a,b)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)));n++};
const fails=(f,code)=>{assert.throws(f,e=>e.code===code);n++};
const raw={name:'架空の野菜料理',servings:4,language:'zh',description:'匿名の料理の説明',recipeUrl:'https://example.org/recipe'};
const m=create();eq(m.snapshot().dishes.length,3);eq(m.snapshot().dishes.filter(d=>d.selected).length,0);
let before=m.snapshot();fails(()=>m.toggleVote('dish-1','visitor'),'NO_PERMISSION');eq(m.snapshot(),before);
eq(m.toggleVote('dish-1','participant'),2);eq(m.toggleVote('dish-1','participant'),1);m.toggleVote('dish-1','participant');m.toggleVote('dish-2','participant');eq(m.snapshot().dishes.find(d=>d.id==='dish-1').votes.filter(x=>x==='participant').length,1);
for(const bad of [{...raw,name:''},{...raw,servings:0},{...raw,servings:'NaN'},{...raw,recipeUrl:'javascript:alert(1)'},{...raw,recipeUrl:'http://example.org'}]){before=m.snapshot();fails(()=>m.save(bad,'participant'),'INVALID_FORM');eq(m.snapshot(),before);}
const d=m.save(raw,'participant');eq(d.ingredients,[]);eq(d.steps,'');eq(d.originalName,raw.name);eq(d.originalLanguage,'zh');eq(d.names,{});
before=m.snapshot();fails(()=>m.save(raw,'host',d.id,1),'NOT_OWNER');eq(m.snapshot(),before);fails(()=>m.save(raw,'participant',d.id,0),'VERSION_CONFLICT');eq(m.snapshot(),before);
m.save({...raw,name:'新しい原文'},'participant',d.id,1);eq(m.snapshot().dishes.find(x=>x.id===d.id).version,2);
fails(()=>m.preview(['dish-1'],'participant'),'HOST_ONLY');fails(()=>m.preview([],'host'),'EMPTY_SELECTION');const p=m.preview(['dish-1','dish-2','dish-1'],'host');eq(p.ids.length,2);eq(m.snapshot().finalized,false);
before=m.snapshot();fails(()=>m.confirm(p,'participant',true),'HOST_ONLY');eq(m.snapshot(),before);fails(()=>m.confirm(p,'host',false),'REVIEW_REQUIRED');eq(m.snapshot(),before);
m.save({...raw,name:'別の候補'},'host');before=m.snapshot();fails(()=>m.confirm(p,'host',true),'VERSION_CONFLICT');eq(m.snapshot(),before);
const latest=m.preview(['dish-1','dish-2'],'host');m.confirm(latest,'host',true);eq(m.snapshot().finalized,true);eq(m.snapshot().needsShoppingUpdate,true);eq(m.snapshot().dishes.filter(x=>x.selected).map(x=>x.id),['dish-1','dish-2']);
eq(m.requirements().find(x=>x.name==='白菜').qty,500);eq(m.requirements().find(x=>x.name==='白菜').sources.length,2);
before=m.snapshot();fails(()=>m.confirm(latest,'host',true),'CHANGE_REQUEST_REQUIRED');fails(()=>m.save(raw,'host'),'CHANGE_REQUEST_REQUIRED');eq(m.snapshot(),before);
fails(()=>m.request('','participant'),'REASON_REQUIRED');eq(m.snapshot(),before);m.request('材料変更を相談したい','participant');eq(m.snapshot().dishes,before.dishes);eq(m.snapshot().requests[0].status,'pending');
const empty=create(true);eq(empty.snapshot().dishes,[]);empty.save(raw,'host');eq(empty.snapshot().dishes.length,1);
for(const state of ['loading','empty','error','denied']){const s=c.MinnaPrototypeModel.parse('?page=room&activity=sample-01&roomTab=menu&menuState='+state);eq(c.MinnaPrototypeModel.parse(c.MinnaPrototypeModel.serialize(s)).menuState,state);}
// F2-BROWSER: canonical approved-member roster replaces the legacy two-person allowlist.
const rosterMenu=create(true);rosterMenu.setParticipants([{id:'host',nickname:'主催者A'},{id:'participant',nickname:'参加者B'},{id:'c',nickname:'参加者C'},{id:'self',nickname:'申請者D'},{id:'guest-1',nickname:'ゲストE'}]);const cDish=rosterMenu.save(raw,'c');eq(cDish.proposedBy,'c');eq(cDish.proposer,'参加者C');eq(rosterMenu.toggleVote(cDish.id,'c'),1);eq(rosterMenu.toggleVote(cDish.id,'c'),0);eq(rosterMenu.toggleVote(cDish.id,'self'),1);eq(rosterMenu.toggleVote(cDish.id,'guest-1'),2);fails(()=>rosterMenu.preview([cDish.id],'c'),'HOST_ONLY');rosterMenu.setParticipants([{id:'host',nickname:'主催者A'}]);const beforeRemoved=rosterMenu.snapshot();fails(()=>rosterMenu.toggleVote(cDish.id,'c'),'NO_PERMISSION');eq(rosterMenu.snapshot(),beforeRemoved);fails(()=>rosterMenu.save(raw,'anonymous'),'NO_PERMISSION');
console.log(`PASS: ${n} F2-10 menu-model assertions. Fixtures only, not production/browser validation.`);
// Device preview resizes the same iframe rather than reloading its document.
const buttons=['390','1440'].map(device=>({dataset:{device},attrs:{},setAttribute(k,v){this.attrs[k]=v;},addEventListener(t,fn){this.click=fn;}}));
const frame={},direct={},status={};const doc={querySelector:s=>({'#deviceFrame':frame,'#deviceDirect':direct,'#deviceStatus':status}[s]),querySelectorAll:()=>buttons};
const device=createContext({document:doc,location:{search:'?page=room&activity=sample-01&viewer=host&roomTab=menu'},MinnaPrototypeModel:c.MinnaPrototypeModel});runInContext(readFileSync(new URL('device.js',import.meta.url),'utf8'),device);const src=frame.src;buttons[1].click();eq(frame.width,'1440');eq(frame.src,src);eq(buttons[1].attrs['aria-pressed'],'true');buttons[0].click();eq(frame.width,'390');eq(frame.src,src);eq(direct.href,src);
console.log('PASS: 6 device-preview assertions; no browser rendering verified.');
