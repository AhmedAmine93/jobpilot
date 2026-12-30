// Only the public application shell is cached. Never intercept or cache API responses.
const CACHE="jobpilot-companion-shell-v23";
const ASSETS=["/","/app.mjs","/watcher.mjs","/team.mjs","/reporting.mjs","/public/voice-call.mjs","/voice-capture.js","/style.css","/room.css","/public/room-ui.mjs","/manifest.webmanifest","/icon-192.png","/icon-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("jobpilot-companion-shell-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
 const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==self.location.origin||!ASSETS.includes(u.pathname)||u.search)return;
 e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));
});

// The encrypted push is deliberately only a wake-up hint: no private payload or URL.
self.addEventListener("push",e=>{let v;try{v=e.data?.json();}catch{return;}if(v?.kind!=="jobpilot.activity"||v.version!==1)return;
 e.waitUntil(self.registration.showNotification("JobPilot",{body:"Une nouvelle activité est disponible. Ouvre JobPilot pour consulter le journal.",icon:"/icon-192.png",tag:"jobpilot-activity",renotify:false}));});
self.addEventListener("notificationclick",e=>{e.notification.close();e.waitUntil((async()=>{const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});const existing=windows.find(c=>new URL(c.url).origin===self.location.origin);if(existing){await existing.focus();return;}await self.clients.openWindow("/");})());});
