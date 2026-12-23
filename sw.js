const C="shopping-v3",FILES=["./","index.html","sync.js","manifest.json","icon-192.png","icon-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>// briše stare verzije; samo naše, jer origin mogu dijeliti i druge stranice
 e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("shopping-")&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// prvo mreža (da se vide izmjene), bez signala iz spremljene kopije
self.addEventListener("fetch",e=>{if(e.request.method!=="GET")return;
 e.respondWith(fetch(e.request).then(r=>{if(r.ok||r.type==="opaque"){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:e.request.mode==="navigate"})))});
