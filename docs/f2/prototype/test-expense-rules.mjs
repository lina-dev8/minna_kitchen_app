// F2-only shared expense-rule contract; fixtures/VM, never real payments or API.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
const c=createContext({URL,URLSearchParams,Date});
for(const file of ['model.js','shopping-model.js','finance-model.js'])runInContext(readFileSync(new URL(file,import.meta.url),'utf8'),c);
let n=0;
const eq=(a,b)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)));n++;};
const fails=(fn,code)=>{assert.throws(fn,e=>e.code===code);n++;};
function unchanged(m,fn,code){const before=m.snapshot();fails(fn,code);eq(m.snapshot(),before);}
const shopping=c.MinnaShoppingModel.create(false,true),original=shopping.snapshot(),rows=original.records;
const create=()=>{const m=c.MinnaFinanceModel.create(original.members);m.enableRuleWorkflow();return m;};
function approve(m,p,records=rows){for(const id of p.required.filter(id=>id!=='host'))m.respondRule(p.id,true,id,records);}
const m=create(),aa={host:1000,participant:1000,c:1000,d:1000};
eq(m.calculate(rows).share,aa);
const proposal=m.proposeRule('host',{},'host',rows);
eq(m.snapshot().mode,'aa');eq(m.calculate(rows).share,aa);eq(m.ruleState(rows).pending.next.mode,'host');
unchanged(m,()=>m.activateRule(proposal.id,'host',rows),'MEMBER_CONFIRMATION_REQUIRED');
unchanged(m,()=>m.setRule('host',{},'host',rows),'USE_RULE_WORKFLOW');
unchanged(m,()=>m.respondRule(proposal.id,true,'anonymous',rows),'NO_PERMISSION');
unchanged(m,()=>m.activateRule(proposal.id,'c',rows),'HOST_ONLY');
unchanged(m,()=>m.proposeRule('aa',{},'host',rows),'RULE_PENDING');
m.respondRule(proposal.id,false,'participant',rows);eq(m.ruleState(rows).pending,null);eq(m.calculate(rows).share,aa);eq(m.snapshot().ruleProposals[0].status,'rejected');
const hostProposal=m.proposeRule('host',{},'host',rows);approve(m,hostProposal);eq(m.snapshot().mode,'aa');m.activateRule(hostProposal.id,'host',rows);
eq(m.calculate(rows).share,{host:4000,participant:0,c:0,d:0});eq(m.ruleState(rows).active.version,2);eq(m.snapshot().ruleVersions[1].before.share,aa);eq(m.snapshot().ruleVersions[1].confirmedBy.length,4);
unchanged(m,()=>m.activateRule(hostProposal.id,'host',rows),'NO_PENDING_RULE');
const aaProposal=m.proposeRule('aa',{},'host',rows);approve(m,aaProposal);eq(m.snapshot().mode,'host');m.activateRule(aaProposal.id,'host',rows);eq(m.calculate(rows).share,aa);eq(m.ruleState(rows).active.version,3);
const custom={host:0,participant:0,c:2000,d:2000};
unchanged(m,()=>m.proposeRule('custom',{...custom,c:1999},'host',rows),'SHARE_MISMATCH');
unchanged(m,()=>m.proposeRule('custom',{...custom,unknown:1},'host',rows),'INVALID_MEMBER');
unchanged(m,()=>m.proposeRule('custom',{...custom,c:''},'host',rows),'INVALID_AMOUNT');
const customProposal=m.proposeRule('custom',custom,'host',rows);approve(m,customProposal);eq(m.calculate(rows).share,aa);m.activateRule(customProposal.id,'host',rows);eq(m.calculate(rows).share,custom);eq(m.calculate(rows).allocated,4000);eq(m.snapshot().ruleVersions.length,4);eq(shopping.snapshot(),original);
// Confirmed transfers survive a rule version change, including original history.
const paid=create(),edge=paid.calculate(rows).transfers.find(t=>t.from==='c');paid.report(edge.key,'c',rows);paid.confirm('payment-1',edge.to,rows);const payments=paid.snapshot().payments;
const paidProposal=paid.proposeRule('host',{},'host',rows);approve(paid,paidProposal);paid.activateRule(paidProposal.id,'host',rows);eq(paid.snapshot().payments,payments);eq(paid.snapshot().ruleVersions.at(-1).before.payments,payments);eq(paid.calculate(rows).total,4000);eq(Object.values(paid.calculate(rows).net).reduce((a,b)=>a+b,0),0);eq(shopping.snapshot().records,rows);
// Ledger, membership or payment changes invalidate the consent basis.
const stale=create(),staleProposal=stale.proposeRule('host',{},'host',rows);approve(stale,staleProposal);const changed=JSON.parse(JSON.stringify(rows));changed[0].total++;eq(stale.ruleState(changed).pending.stale,true);unchanged(stale,()=>stale.activateRule(staleProposal.id,'host',changed),'VERSION_CONFLICT');stale.cancelRule(staleProposal.id,'host');eq(stale.snapshot().mode,'aa');
const moved=create(),movedProposal=moved.proposeRule('host',{},'host',rows);approve(moved,movedProposal);const altered=moved.snapshot();altered.members.push({id:'new',name:'匿名追加',active:true});moved.restoreForPrototype(altered);unchanged(moved,()=>moved.activateRule(movedProposal.id,'host',rows),'VERSION_CONFLICT');
const payChanged=create(),payProposal=payChanged.proposeRule('host',{},'host',rows);approve(payChanged,payProposal);const e=payChanged.calculate(rows).transfers[0];payChanged.report(e.key,e.from,rows);unchanged(payChanged,()=>payChanged.activateRule(payProposal.id,'host',rows),'VERSION_CONFLICT');
// Failed saves must not submit a proposal, acknowledgement or rule activation.
const failure=create();failure.failNextSave();unchanged(failure,()=>failure.proposeRule('host',{},'host',rows),'SAVE_FAILED');const f=failure.proposeRule('host',{},'host',rows);failure.failNextSave();unchanged(failure,()=>failure.respondRule(f.id,true,'participant',rows),'SAVE_FAILED');approve(failure,f);failure.failNextSave();unchanged(failure,()=>failure.activateRule(f.id,'host',rows),'SAVE_FAILED');eq(failure.snapshot().mode,'aa');
const former=create();former.removeMember('d','host',rows);unchanged(former,()=>former.proposeRule('host',{},'host',rows),'FORMER_MEMBER_LIABILITY');eq(former.calculate(rows).share.d,1000);
const duplicate=create(),dp=duplicate.proposeRule('host',{},'host',rows);duplicate.respondRule(dp.id,true,'participant',rows);unchanged(duplicate,()=>duplicate.respondRule(dp.id,true,'participant',rows),'ALREADY_CONFIRMED');const unchangedRule=create();unchanged(unchangedRule,()=>unchangedRule.proposeRule('aa',{},'host',rows),'NO_RULE_CHANGE');
console.log(`PASS: ${n} F2-P0 expense-rule lifecycle assertions. Model fixtures only; no browser or real settlement verification.`);
