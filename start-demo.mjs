// A fresh, isolated store per launch; never copies or overwrites production data.
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export function createDemoEnvironment(){
 const folder=mkdtempSync(join(tmpdir(),'minna-competition-'));
 return {DB_FILE:join(folder,'legacy.json'),SECURE_DB_FILE:join(folder,'secure-store.json'),PORT:'3000',APP_ORIGIN:'http://localhost:3000'};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 await import('./load-env.mjs');
 Object.assign(process.env,createDemoEnvironment());
 console.log('Isolated competition demo: fresh temporary data, http://localhost:3000/. Use separate private browser sessions. Restarting this command starts a fresh demo.');
 await import('./server.js');
}
