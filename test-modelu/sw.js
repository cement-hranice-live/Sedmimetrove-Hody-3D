/* Sedmimetrové hody 3D – offline cache omezená na tuto hru. */
const CACHE='sedmimetrove-hody-3d-pwa-v11';
const BASE=new URL('./',self.location.href);
const SHELL=new URL('./',BASE).href;
const CDN='https://cdn.jsdelivr.net/npm/three@0.160.0/';
const CORE=['./','./manifest.webmanifest','./icon-192.png','./icon-512.png','../assets/man-athletic.glb','../test-postav/cement-player.glb','./cement-athlete.js','./kit-blue.webp','./kit-red.webp','./audio/court-effects.mp3','./audio/hall-crowd.mp3','./audio/credits.txt'].map(p=>new URL(p,BASE).href).concat([CDN+'build/three.module.js',CDN+'examples/jsm/loaders/GLTFLoader.js',CDN+'examples/jsm/utils/BufferGeometryUtils.js']);
const CREST=new URL('/Cement-Hranice-Live/znak-tj-cement-hranice-1.png?v=3',BASE).href;
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
   const cache=await caches.open(CACHE);
   await cache.addAll(CORE.map(url=>new Request(url,{cache:'reload',mode:'cors',credentials:new URL(url).origin===BASE.origin?'same-origin':'omit'})));
   try{await cache.add(CREST);}catch(e){/* logo is optional, gameplay is not */}
   await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
   for(const key of await caches.keys())if(key.startsWith('sedmimetrove-hody-3d-pwa-')&&key!==CACHE)await caches.delete(key);
   await self.clients.claim();
 })());
});
function isShell(url){return url.origin===BASE.origin&&(url.pathname===BASE.pathname||url.pathname===BASE.pathname+'index.html');}
async function shellOnlineFirst(request){
 const cache=await caches.open(CACHE);
 try{
   const response=await fetch(request);
   if(response.ok){try{await cache.put(SHELL,response.clone());}catch(e){}return response;}
   return await cache.match(SHELL)||response;
 }catch(e){return await cache.match(SHELL)||Response.error();}
}
async function asset(request,immutable){
 const cache=await caches.open(CACHE),saved=await cache.match(request,{ignoreVary:true});
 if(immutable&&saved)return saved;
 try{
   const response=await fetch(request);
   if(response.ok){try{await cache.put(request,response.clone());}catch(e){}return response;}
   return saved||response;
 }catch(e){return saved||Response.error();}
}
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||request.headers.has('range'))return;
 const url=new URL(request.url);
 if(request.mode==='navigate'&&isShell(url)){event.respondWith(shellOnlineFirst(request));return;}
 if(request.url.startsWith(CDN)){event.respondWith(asset(request,true));return;}
 if(CORE.includes(request.url)||request.url===CREST){event.respondWith(asset(request,false));}
});
