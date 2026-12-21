// Only the public application shell is cached. Never intercept or cache API responses.
const CACHE="jobpilot-companion-shell-v1";
const ASSETS=["/","/app.mjs","/style.css","/manifest.webmanifest","/icon-192.png","/icon-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("jobpilot-companion-shell-")&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener("fetch",e=>{
 const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==self.location.origin||!ASSETS.includes(u.pathname)||u.search)return;
 e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));
});
