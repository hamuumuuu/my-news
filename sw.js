// 電波がなくてもアプリを開けるようにする係
importScripts('auto.js');
const C='mynews-shell-v2',F=['./','./index.html','./auto.js','./manifest.json','./icon.png'];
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
// 朝と夕方の通知。すぐ通知を出してから、裏側で2本保存する
self.addEventListener('push',e=>e.waitUntil((async()=>{
  const am=new Date().getHours()<13;
  try{await self.registration.showNotification(am?'朝のニュース':'夕方のニュース',{body:'2本を保存しています。電波があるうちにタップすると確実です。',icon:'icon.png',tag:'auto'})}catch{}
  try{await runAuto()}catch{}
})()));
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{
  const l=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  return l.length?l[0].focus():self.clients.openWindow('./?saved');
})())});
