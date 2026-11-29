// Development terminal only. Explicit metadata selection, never raw exceptions,
// request/response objects, identities, URLs or activity text.
import {safeAiFailure} from './translation.js';
export function createAssistantFailureLogger({env={},logger=console,clock=Date.now}={}){
 const enabled=env.NODE_ENV==='development';
 function log(error,{facts,startedAt}={}){
  if(!enabled||error?.code!=='ASSISTANT_INVALID_OUTPUT')return false;
  try{
   const d=safeAiFailure(error,{...error.diagnostics,stage:error.diagnostics?.stage||'model_schema',elapsedMs:error.diagnostics?.elapsedMs??Math.max(0,clock()-(startedAt||clock()))}).diagnostics;
   const count=key=>Array.isArray(facts?.[key])?facts[key].length:null;
   const record={event:'e2_validation_failed',logVersion:1,timestamp:new Date(clock()).toISOString(),code:'ASSISTANT_INVALID_OUTPUT',
    stage:d.stage,validationReason:d.validationReason??null,validationField:d.validationField??null,
    explanationIndex:d.explanationIndex??null,suggestionIndex:d.suggestionIndex??null,
    numericReason:d.numericReason??null,numericRole:d.numericRole??null,
    finishReason:d.finishReason??null,completionTokens:d.completionTokens??null,
    httpStatus:d.httpStatus,elapsedMs:d.elapsedMs,
    factCounts:{participants:count('participants'),dishes:count('menu'),shoppingItems:count('shopping'),requirements:count('requirements'),rules:count('rules')}};
   logger.warn(JSON.stringify(record));return true;
  }catch{return false;} // Logging must never change business/error behavior.
 }
 return Object.assign(log,{enabled});
}
