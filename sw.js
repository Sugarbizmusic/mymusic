const CACHE="mymusic-shell-v1-9-47";
const ART_CACHE="hifi45-art"; // 1.9.47: cover art for the lock screen / car, put here by the page, served as a real https URL
const FILES=["./","./index.html","./styles.css?v=1.9.47","./app.js?v=1.9.47","./manifest.webmanifest","./logo-192.png","./logo-512.png","./apple-touch-icon.png","./vinyl-overlay.jpg","./no-art.jpg","./btn-off.webp","./btn-on.webp","./btn-press-off.webp","./btn-press-on.webp","./knob.png","./vu-meter.png"];
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE&&key!==ART_CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
  const req=event.request,url=new URL(req.url);
  if(url.origin!==self.location.origin||req.method!=="GET")return;
  if(url.pathname.includes("/__art/")){
    event.respondWith(caches.open(ART_CACHE).then(c=>c.match(req,{ignoreSearch:true})).then(r=>r||new Response("",{status:404})));
    return;
  }
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    try{
      const fresh=await fetch(req,{cache:"no-store"});
      if(fresh&&fresh.ok)cache.put(req,fresh.clone());
      return fresh;
    }catch(err){
      const cached=await cache.match(req);
      if(cached)return cached;
      throw err;
    }
  })());
});
