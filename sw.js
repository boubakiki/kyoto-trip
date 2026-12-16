const slug='travel:'+new URL(self.registration.scope).pathname+':'
const version=slug+'16626f97aec6170e'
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
 evt.respondWith((async()=>{
  const cache=await caches.open(version)
  const cached=await cache.match('./'+rel)
  if(rel!=='data.js'&&rel!=='app.js')return cached||fetch(evt.request)
  const ac=new AbortController()
  const timer=setTimeout(()=>ac.abort(),4800)
  try{
   const response=await fetch(evt.request,{cache:'no-cache',signal:ac.signal})
   if(response.ok&&!response.redirected&&/javascript/.test(response.headers.get('content-type')||'')){
    const copy=response.clone()
    await cache.put('./'+rel,copy)
    return response
   }
   return cached||response
  }catch(err){if(cached)return cached;throw err}
  finally{clearTimeout(timer)}
 })())
})
