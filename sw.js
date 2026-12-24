// 電波がなくてもアプリを開けるようにする係
const C='mynews-shell-v1',F=['./','./index.html','./manifest.json','./icon.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('mynews-shell')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.endsWith('news.json'))return;
  e.respondWith((async()=>{
    const c=await caches.open(C),hit=await c.match(e.request,{ignoreSearch:true})||(e.request.mode==='navigate'?await c.match('./index.html'):null);
    const net=fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r});
    if(!hit)return net;
    net.catch(()=>{});
    return Promise.race([net.catch(()=>hit),new Promise(r=>setTimeout(()=>r(hit),2500))]);
  })());
});
