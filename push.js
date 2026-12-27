// 朝8時・夕方6時（日本時間）に、自分のiPhoneへ通知を1つ送る（GitHub が自動で動かします）
const {createPrivateKey,sign}=require('crypto');
const TIMES=[8,18]; // 日本時間
const b64=v=>Buffer.from(v).toString('base64url');
(async()=>{
  if(!process.env.PUSH){console.log('合言葉（PUSH）がまだ登録されていません');return}
  let e,k;try{({e,k}=JSON.parse(Buffer.from(process.env.PUSH.trim(),'base64url')))}catch{console.error('合言葉の形が違います。アプリでもう一度コピーして登録し直してください');process.exit(1)}
  if(!process.env.NOW){ // GitHubの開始は遅れることがあるので、早めに始めて時間まで待つ
    const m=(Date.now()/6e4+540)%1440,w=Math.min(...TIMES.map(h=>(h*60-m+1440)%1440));
    if(w<100){console.log(Math.round(w)+'分待ちます');await new Promise(r=>setTimeout(r,w*6e4+2000))}
  }
  const u=new URL(e),key=createPrivateKey({key:{kty:'EC',crv:'P-256',...k},format:'jwk'});
  const [o]=(process.env.GITHUB_REPOSITORY||'example/x').split('/');
  const body=b64('{"typ":"JWT","alg":"ES256"}')+'.'+b64(JSON.stringify({aud:u.origin,exp:Math.floor(Date.now()/1e3)+43200,sub:`https://${o}.github.io`}));
  const jwt=body+'.'+sign('sha256',Buffer.from(body),{key,dsaEncoding:'ieee-p1363'}).toString('base64url');
  const pub=Buffer.concat([Buffer.from([4]),Buffer.from(k.x,'base64url'),Buffer.from(k.y,'base64url')]).toString('base64url');
  const r=await fetch(e,{method:'POST',headers:{TTL:'10800',Urgency:'high',Authorization:`vapid t=${jwt}, k=${pub}`}});
  if(r.ok)console.log('通知を送りました');
  else{console.error('送れませんでした',r.status,(await r.text()).slice(0,200));if(r.status===404||r.status===410)console.error('アプリの設定で「通知を設定する」からやり直してください');process.exit(1)}
})();
