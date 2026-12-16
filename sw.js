const slug='travel:'+new URL(self.registration.scope).pathname+':'
const version=slug+'02c0f506a547a9fe'
const files=["./app.css","./app.js","./assets.js","./brand.svg","./data.js","./facade.webp","./haruka.webp","./hero.webp","./icon.png","./index.html","./kiyomizu.webp","./leaflet.css","./leaflet.js","./license.txt","./manifest.webmanifest","./map-data.js","./nanzen.webp","./ninna.webp","./path.webp","./rock.webp","./serif.woff2","./silver.webp","./station.webp","./type.woff2"]
self.addEventListener('install',evt=>evt.waitUntil((async()=>{
 const cache=await caches.open(version)
 await cache.addAll(files.map(u=>new Request(u,{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',evt=>evt.waitUntil((async()=>{
 await Promise.all((await caches.keys()).filter(k=>k.startsWith(slug)&&k!==version).map(k=>caches.delete(k)))
 await self.clients.claim()
})()))
self.addEventListener('fetch',evt=>{
 const u=new URL(evt.request.url)
 if(evt.request.method!=='GET'||!u.href.startsWith(self.registration.scope))return
 const rel=u.pathname.slice(new URL(self.registration.scope).pathname.length)||'index.html'
 if(!files.includes('./'+rel))return
 evt.respondWith(caches.open(version).then(cache=>cache.match('./'+rel)).then(c=>c||fetch(evt.request)))
})
