// Explicit optional offline migration. Does not modify or overwrite the source.
import {readFileSync,writeFileSync,existsSync,mkdirSync,linkSync,unlinkSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {migrateDocument} from './session-security.js';
const args=process.argv.slice(2),option=k=>args[args.indexOf(k)+1];
if(!args.includes('--source')||!args.includes('--target'))throw Error('Usage: node migrate-security-store.mjs --source data/events.json --target data/secure-store.json [--write]');
const source=resolve(option('--source')),target=resolve(option('--target'));
if(source===target)throw Error('Source and target must differ');
if(existsSync(target))throw Error('Target already exists; refusing to overwrite');
const before=readFileSync(source),data=migrateDocument(JSON.parse(before.toString('utf8')));
console.log(`Validated ${Object.keys(data.events).length} events. ${args.includes('--write')?'Writing new security store.':'Dry run only; add --write to create target.'}`);
if(args.includes('--write')){mkdirSync(dirname(target),{recursive:true});const temp=target+'.migration-'+process.pid;try{writeFileSync(temp,JSON.stringify(data,null,2),{flag:'wx',mode:0o600});linkSync(temp,target);}finally{if(existsSync(temp))unlinkSync(temp);}if(!before.equals(readFileSync(source)))throw Error('Source changed during migration; investigate before use');}
