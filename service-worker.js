const CACHE_NAME = "dma-shell-v10";
const APP_SHELL = ["./","./index.html","./style.css?v=251225u","./app.js?v=251225w","./firebase-config.js","./manifest.json?v=251225u","./assets/dma-logo.webp","./assets/dma-icon.svg"];
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)));self.skipWaiting();});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE_NAME).map(k=>caches.delete(k)))));self.clients.claim();});
self.addEventListener("fetch",event=>{const req=event.request,url=new URL(req.url);if(req.method!=="GET"||url.origin!==self.location.origin)return;if(req.mode==="navigate"){event.respondWith(fetch(req).then(res=>{const copy=res.clone();caches.open(CACHE_NAME).then(c=>c.put("./index.html",copy));return res;}).catch(()=>caches.match("./index.html")));return;}event.respondWith(caches.match(req).then(cached=>cached||fetch(req)));});
