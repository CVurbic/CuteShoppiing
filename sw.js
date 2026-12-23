const CDN="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js",C="shopping-v8",FILES=["./","index.html","sync.js","manifest.json","icon-192.png","icon-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:"reload"}))).then(()=>c.add(CDN).catch(()=>{}))).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>// briše stare verzije; samo naše, jer origin mogu dijeliti i druge stranice
 e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("shopping-")&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// prvo spremljena kopija (odmah i uz slab signal), mreža je osvježi za sljedeće otvaranje
self.addEventListener("fetch",e=>{if(e.request.method!=="GET")return;
 const nav=e.request.mode==="navigate",key=nav?e.request.url.split("?")[0]:e.request;
 const fresh=fetch(e.request).then(async r=>{if(r.ok||r.type==="opaque")await(await caches.open(C)).put(key,r.clone());return r});
 e.waitUntil(fresh.catch(()=>{}));
 e.respondWith(caches.match(key).then(hit=>hit||fresh))});
