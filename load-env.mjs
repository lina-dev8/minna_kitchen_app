// Shared server-only bootstrap; npm start and `node server.js` load the same file.
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
if(Number(process.versions.node.split('.')[0])<22)throw Error('Node.js 22 or newer is required.');
const file=fileURLToPath(new URL('./.env.local',import.meta.url));
if(existsSync(file)){
 if(typeof process.loadEnvFile!=='function')throw Error('Node.js 22 or newer is required.');
 try{process.loadEnvFile(file);}catch{throw Error('Unable to load .env.local. Check its syntax locally.');}
}
