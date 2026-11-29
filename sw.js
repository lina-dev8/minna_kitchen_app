// Network-first: production updates take precedence over cached demo assets.
const CACHE='minna-kitchen-v19';
const CORE=['/','/entry.js','/styles.css','/app.js','/logic.js','/avatars.js','/icon.svg','/manifest.webmanifest'];
self.addEventListener('install',e=>{
 e.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)));
 self.skipWaiting();
});
self.addEventListener('activate',e=>{
 e.waitUntil((async()=>{
  const names=await caches.keys();
  await Promise.all(names.filter(name=>name.startsWith('minna-kitchen-')&&name!==CACHE).map(name=>caches.delete(name)));
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).pathname.startsWith('/api/'))return;
 e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));
});
