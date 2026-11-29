import assert from 'node:assert/strict';
import {newEvent,collaborationAdvice,expenseLedger} from './logic.js';
const event=newEvent({budget:500});
event.expenses.push({id:'misc',title:'Shared expense',payerId:event.hostId,amount:400});
event.pantry.push({id:'charged-stock',name:'Existing food',unit:'g',qty:1,charged:true,price:200});
const before=JSON.stringify(event),warning=collaborationAdvice(event).warnings.find(w=>w.code==='overBudget');
assert.equal(warning.amount,600);assert.equal(warning.budget,500);assert.equal(expenseLedger(event).reduce((n,x)=>n+x.amount,0),600);assert.equal(JSON.stringify(event),before);
console.log('✅ Budget regression: miscellaneous expenses and charged pantry join actual spending in warnings, with zero ledger mutations.');
