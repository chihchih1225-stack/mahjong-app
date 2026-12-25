/* 誰與爭鋒 V202 Service Worker */
const CACHE_NAME='mahjong-pwa-V202.11-throne-live-ticker';
const APP_SHELL=['/','/manifest.webmanifest','/icons/pink-fa-animals-180.png','/icons/pink-fa-animals-32.png'];


self.addEventListener('install',event=>{
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)).catch(()=>{})
  );
});


self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k!==CACHE_NAME && k.startsWith('mahjong-pwa-')).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});


self.addEventListener('message',event=>{
  if(event.data && event.data.type==='SKIP_WAITING') self.skipWaiting();
  if(event.data && event.data.type==='CHECK_PRACTICE_NETWORK') event.ports?.[0]?.postMessage('PRACTICE_NETWORK_READY');
});


self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET') return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin) return;
  // Practice is live-only. Its HTML, scripts and responses must never enter the recorded-games PWA cache.
  if(url.pathname==='/practice'||url.pathname==='/practice-health'||url.pathname==='/room-practice-entry.js'
    ||url.pathname.startsWith('/practice-ui/')||url.pathname.startsWith('/practice-assets/')||url.pathname.startsWith('/practice-api/')) return;



  // HTML / navigation：永遠先拿 Vercel 最新版，離線時才用快取。
  if(req.mode==='navigate' && url.pathname.startsWith('/avatar/')){
    // The editor must never overwrite the offline main application shell.
    event.respondWith((async()=>{
      const key=url.origin+url.pathname;
      try{
        const fresh=await fetch(req,{cache:'no-store'});
        if(fresh.ok){
          const cache=await caches.open(CACHE_NAME);
          await cache.put(key,fresh.clone()).catch(()=>{});
        }
        return fresh;
      }catch{
        return await caches.match(key)||Response.error();
      }
    })());
    return;
  }
  if(req.mode==='navigate'){
    event.respondWith((async()=>{
      try{
        const fresh=await fetch(req,{cache:'no-store'});
        if(fresh && fresh.ok){
          const cache=await caches.open(CACHE_NAME);
          cache.put('/',fresh.clone()).catch(()=>{});
        }
        return fresh;
      }catch(e){
        return (await caches.match(req)) || (await caches.match('/')) || Response.error();
      }
    })());
    return;
  }


  // manifest / icons 等靜態檔：先回快取，同時背景更新。sw.js 本身不攔截。
  if(url.pathname==='/sw.js') return;
  event.respondWith((async()=>{
    const cached=await caches.match(req);
    const network=fetch(req).then(async res=>{
      if(res && res.ok){
        const cache=await caches.open(CACHE_NAME);
        cache.put(req,res.clone()).catch(()=>{});
      }
      return res;
    }).catch(()=>null);
    return cached || (await network) || Response.error();
  })());
});
