import assert from 'node:assert/strict';
import {newEvent, applyAction, actionVersion, publicView, normalizeEvent} from './logic.js';

const event = newEvent({title:'みんなの年越し',hostName:'木村',capacity:6});
const kimura = event.hostId;
const ri = 'demo-ri';
const su = 'demo-su';
event.people.push(
  {id:ri,name:'リさん',status:'approved',lang:'zh'},
  {id:su,name:'スーさん',status:'approved',lang:'ja'}
);
applyAction(event,kimura,'addDish',{name:'中国の手作り水餃子',dishType:'dish',qty:1,unit:'皿'});
const dishId = event.dishes[0].id;
const current = ()=>event.dishes.find(d=>d.id===dishId);
const write = (actor,type,details={})=>{
  const payload={id:dishId,...details};
  const ver=actionVersion(event,type,payload);
  if(ver!==null)payload.expectedVersion=ver;
  return applyAction(event,actor,type,payload);
};
assert.deepEqual(normalizeEvent(event).dishes[0].volunteerRequests,[],'new dish has application storage');

// Applying is not an assignment; the host must approve.
write(ri,'volunteerDish',{note:'中国の水餃子を作れます。担当したいです。'});
assert.equal(current().ownerId,null);
assert.equal(current().volunteerRequests[0].status,'pending');
assert.throws(()=>write(ri,'volunteerDish',{note:'申請を繰り返す'}),/already submitted/);
assert.throws(()=>write(ri,'reviewDishVolunteer',{memberId:ri,decision:'approve'}),/Only the organizer/);
assert.throws(()=>write(kimura,'volunteerDish',{note:'Host bypass'}),/organizer/);
write(su,'volunteerDish',{note:'私も作れます。'});
const riView=publicView(event,event.people.find(p=>p.id===ri));
assert.equal(riView.dishes[0].volunteerRequests.length,1,'other applications are private');
assert.equal(riView.dishes[0].volunteerRequests[0].memberId,ri);
assert.equal(publicView(event,event.people[0]).dishes[0].volunteerRequests.length,2,'host sees both');
assert.throws(()=>write(ri,'reviewDishVolunteer',{memberId:su,decision:'reject'}),/Only the organizer/);
write(kimura,'reviewDishVolunteer',{memberId:ri,decision:'approve'});
assert.equal(current().ownerId,ri);
assert.equal(current().taskStatus,'accepted','volunteered person already accepted the role');
assert.equal(current().cookingAbility,'can');
assert.equal(current().volunteerRequests.find(r=>r.memberId===ri).status,'approved');
assert.equal(current().volunteerRequests.find(r=>r.memberId===su).status,'rejected');
assert.throws(()=>write(su,'volunteerDish',{note:'After assigned'}),/already assigned/);

// Pending application can be withdrawn. Another dish can be rejected by host.
write(kimura,'addDish',{name:'年越しサラダ',dishType:'dish'});
const otherId=event.dishes.at(-1).id;
const writeOther=(actor,type,details={})=>{
  const payload={id:otherId,...details,expectedVersion:actionVersion(event,type,{id:otherId})};
  applyAction(event,actor,type,payload);
};
writeOther(ri,'volunteerDish',{note:'手伝えます'});
writeOther(ri,'withdrawDishVolunteer');
assert.equal(event.dishes.at(-1).volunteerRequests[0].status,'withdrawn');
writeOther(ri,'volunteerDish',{note:'やっぱり作れます'});
writeOther(kimura,'reviewDishVolunteer',{memberId:ri,decision:'reject'});
assert.equal(event.dishes.at(-1).ownerId,null);
assert.equal(event.dishes.at(-1).volunteerRequests[0].status,'rejected');

// A removed member cannot be left as an approved owner.
write(kimura,'rejectMember',{id:ri});
assert.equal(current().ownerId,null);
assert.equal(current().volunteerRequests.find(r=>r.memberId===ri).status,'withdrawn');
assert.throws(()=>write(ri,'volunteerDish',{note:'No access'}),/Participation is not yet approved/);
console.log('✅ Volunteer: request, privacy, approval, withdrawal, rejection, reassignment and access checks passed.');
