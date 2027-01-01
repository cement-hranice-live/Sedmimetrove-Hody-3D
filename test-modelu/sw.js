/* Sedmimetrové hody 3D – cache pro rychlý start a hraní bez internetu. */
const CACHE='sedmimetrove-hody-3d-pwa-v12-__BUILD_VERSION__';
const ASSETS='handball3d-content-v1';
const BASE=new URL('./',self.location.href);
const SHELL=new URL('./',BASE).href;
const CDN='https://cdn.jsdelivr.net/npm/three@0.160.0/';
const local=p=>new URL(p,BASE).href;
const MAIN=[
 './cement-athlete.js?v=__ATHLETE_HASH__',
 './match-player-index.js?v=__BUILD_VERSION__',
 '../test-postav/cement-player.glb?v=__MODEL_HASH__',
 './kit-blue.webp?v=__BLUE_HASH__',
 './kit-red.webp?v=__RED_HASH__'
].map(local);
const FALLBACK=local('../assets/man-athletic.glb?v=__LEGACY_HASH__');
const MODULES=[CDN+'build/three.module.js',CDN+'examples/jsm/loaders/GLTFLoader.js',CDN+'examples/jsm/utils/BufferGeometryUtils.js'];
const EXTRAS=['./manifest.webmanifest','./icon-192.png','./icon-512.png','./audio/court-effects.mp3','./audio/hall-crowd.mp3','./audio/credits.txt'].map(local);
const CREST=new URL('/Cement-Hranice-Live/znak-tj-cement-hranice-1.png?v=3',BASE).href;
const ASSET_PATHS=new Set([...MAIN,FALLBACK].map(p=>new URL(p).pathname));
const inflight=new Map();
async function content(request){
 const cache=await caches.open(ASSETS);
 const saved=await cache.match(request,{ignoreVary:true});
 if(saved)return saved;
 const key=request.url;
 if(!inflight.has(key)){
   const pending=(async()=>{
     const r=await fetch(request);
     if(r.ok){try{await cache.put(request,r.clone());}catch(e){}}
     return r;
   })();
   inflight.set(key,pending);
   pending.then(()=>inflight.delete(key),()=>inflight.delete(key));
 }
 return (await inflight.get(key)).clone();
}
function requestFor(url,cache='default'){
 return new Request(url,{cache,mode:'cors',credentials:new URL(url).origin===BASE.origin?'same-origin':'omit'});
}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
   const cache=await caches.open(CACHE);
   // The foreground game has already started normally; reuse its browser cache.
   const shell=await fetch(requestFor(SHELL,'no-cache'));
   if(!shell.ok)throw new Error('Shell '+shell.status);
   await cache.put(SHELL,shell);
   // Keep the content cache across deployments: URLs include file hashes.
   await Promise.all([...MAIN,...MODULES].map(async url=>{
     const response=await content(requestFor(url,'force-cache'));
     if(!response.ok)throw new Error(url+' '+response.status);
   }));
   // Extras are small/optional, and a failed logo or audio must not block installation.
   await Promise.all([...EXTRAS,CREST].map(async url=>{
     try{const response=await fetch(requestFor(url,'force-cache'));if(response.ok)await cache.put(url,response);}catch(e){}
   }));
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
 const cache=await caches.open(CACHE),saved=await cache.match(SHELL);
 const controller=new AbortController();
 const timeout=saved?setTimeout(()=>controller.abort(),1800):null;
 try{
   const response=await fetch(request,{signal:controller.signal,cache:'no-cache'});
   if(response.ok){try{await cache.put(SHELL,response.clone());}catch(e){}return response;}
   return saved||response;
 }catch(e){return saved||Response.error();}
 finally{if(timeout!==null)clearTimeout(timeout);}
}
async function extra(request,event){
 const cache=await caches.open(CACHE),saved=await cache.match(request,{ignoreVary:true});
 if(saved)return saved;
 try{
   const response=await fetch(request);
   if(response.ok){try{await cache.put(request,response.clone());}catch(e){}}
   return response;
 }catch(e){return Response.error();}
}
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||request.headers.has('range'))return;
 const url=new URL(request.url);
 if(request.mode==='navigate'&&isShell(url)){event.respondWith(shellOnlineFirst(request));return;}
 if(request.url.startsWith(CDN)||(url.origin===BASE.origin&&ASSET_PATHS.has(url.pathname)&&url.searchParams.has('v'))){
   event.respondWith(content(request).catch(()=>Response.error()));return;
 }
 if(EXTRAS.includes(request.url)||request.url===CREST)event.respondWith(extra(request,event));
});
