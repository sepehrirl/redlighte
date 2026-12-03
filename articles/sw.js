const CACHE='redlighte-articles-v6';
const APP_SHELL=['/articles/','/articles/index.html','/articles/articles.css?v=20261203-unified-theme-1','/articles/articles.js','/articles/feed-core.mjs','/articles/font.css','/articles/manifest.webmanifest','/articles/articles-icon.svg','/ecosystem-theme.js?v=3'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(APP_SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',event=>{const req=event.request;if(req.method!=='GET')return;event.respondWith(fetch(req).then(res=>{const copy=res.clone();caches.open(CACHE).then(cache=>cache.put(req,copy));return res}).catch(()=>caches.match(req).then(cached=>cached||caches.match('/articles/'))))});
