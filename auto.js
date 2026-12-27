// アプリ画面と、裏側の係（sw.js）の両方で使う部品
const HEAD=/^#+\s*[【\[]?(関連記事|関連リンク|関連キーワード|あわせて読みたい|こんな記事も|こちらもおすすめ|おすすめ(の)?(記事|コラム|連載|特集|動画|コンテンツ)?\s*[】\]]?\s*$|この記事の筆者|この記事のキーワード|筆者の人気記事|アクセスランキング|人気記事|新着記事|最新記事)/;
const WALL=/(有料会員|会員)限定(です|記事)|残り\s*[\d,]+\s*文字|(続き|全文)(を読む|は|を見る).{0,20}(会員|ログイン|登録)|I'm not a robot|requiring CAPTCHA|returned error [45]\d\d/i;
function readPage(md){
  const title=(/^Title:\s*(.*)$/m.exec(md)||[])[1]||'';
  const top=md.split('Markdown Content:')[0];let ls=md.slice(top.length).split('\n');
  const key=title.replace(/\s/g,'').slice(0,12);
  if(key)for(let i=ls.length-1;i>=0;i--)if(/^#\s/.test(ls[i])&&ls[i].replace(/[\s\[\]]/g,'').includes(key)){ls=ls.slice(i+1);break}
  const o=[],zone=[top];let keep=[]; // keep：見出し・箇条書き・表。次の段落が来たら本文に入れる
  for(let l of ls){
    l=l.trim();
    if(o.length&&(HEAD.test(l)||/^Copyright\s*(©|\(c\))/i.test(l)))break;
    zone.push(l);
    l=l.replace(/!\[[^\]]*\]\([^)]*\)/g,'');
    const h=/^(#+)\s+(.+)$/.exec(l),kind=h?'■ ':/^(\*|-|\d+\.)\s+\S/.test(l)||/^\|.*\|$/.test(l)?'・':'';
    if(/^\|[\s|:-]*\|$/.test(l))continue;
    const links=(l.match(/\[[^\]]*\]\([^)]*\)/g)||[]).join('').replace(/\]\([^)]*\)/g,'').length;
    l=l.replace(/\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/^\s*(?:(?:>|\*|-|\d+\.)\s+)+/,'').replace(/[*_`]{1,3}/g,'').trim();
    if(h||l.length<25||!l.includes('。')||links>l.length/2){
      if(!o.length||!kind||links>l.length/2)continue;
      l=l.replace(/^#+\s*/,'').replace(/^\||\|$/g,'').split('|').map(x=>x.trim()).filter(Boolean).join('：');
      if(!l||l==='目次')continue;
      if(h)while(keep.length&&keep[keep.length-1].n>=h[1].length)keep.pop(); // 中身のない見出しは残さない
      keep.push({n:h?h[1].length:0,t:kind+l});continue;
    }
    if(/ログイン|会員登録|利用規約|メールマガジン|メルマガ|Cookie|JavaScript|無断転載|Google 検索の|All Rights Reserved/i.test(l)&&l.length<160)continue;
    if(/^\|.*\|$/.test(l))l=l.slice(1,-1).split('|').map(x=>x.trim()).filter(Boolean).join('：');
    if(!o.includes(l)){o.push(...keep.map(k=>k.t),(kind&&!h?'・':'')+l);keep=[]}
  }
  return{title,text:o,wall:WALL.test(zone.join('\n'))};
}
function nextPages(url,md,title){
  const base=url.replace(/\.html$|\/$/,''),esc=base.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),s=new Map();
  for(const m of md.matchAll(new RegExp('\\((' + esc + '(?:\\.html|/)?(?:_|/|\\?(?:page|p)=)([2-9])(?:\\.html|/)?)\\)','g')))s.set(+m[2],m[1]);
  const n=+((/[（(]1\/(\d+)\s*ページ[）)]/.exec(title)||[])[1]||0);
  if(/\.itmedia\.co\.jp\//.test(url))for(let i=2;i<=Math.min(n,9);i++)if(!s.has(i))s.set(i,/\.html$/.test(url)?base+'_'+i+'.html':base+'/'+i);
  return[...s].sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
}
// 最後のページまで読めたときだけ本文を返す。読めない記事は null
async function readArticle(url,get){
  const md=await get(url),a=readPage(md);
  if(a.wall||a.text.join('').length<200)return null;
  for(const u of nextPages(url,md,a.title)){const b=readPage(await get(u));if(b.wall||!b.text.length)return null;for(const t of b.text)if(/^[・■]/.test(t)||!a.text.includes(t))a.text.push(t)}
  return a.text;
}
const jina=async u=>{const r=await fetch('https://r.jina.ai/'+u,{signal:AbortSignal.timeout?.(45000)});if(!r.ok)throw 0;return r.text()};
async function getNews(){
  const o=location.hostname.split('.')[0],p=location.pathname.split('/')[1]||'my-news',t='?t='+Date.now();
  for(const u of[`https://raw.githubusercontent.com/${o}/${p}/main/news.json${t}`,'news.json'+t])try{const r=await fetch(u,{cache:'no-store',signal:AbortSignal.timeout?.(12000)});if(r.ok){const j=await r.json();if(Array.isArray(j.items))return j}}catch{}
  return null;
}
// ---- 朝8時・夕方6時の自動保存 ----
const TIMES=[8,18],EACH=2; // 時刻と、1回に保存する本数
// iPhoneの裏側では普通の保存場所（IndexedDB）が使えないことがあるため、いったん「キャッシュ」に置く
const box=()=>caches.open('mynews-auto');
const aGet=async k=>{const r=await(await box()).match('./auto/'+k);return r?r.json():null};
const aPut=async(k,v)=>(await box()).put('./auto/'+k,new Response(JSON.stringify(v)));
const aDel=async id=>(await box()).delete('./auto/a/'+id);
const aAll=async()=>{const c=await box(),o=[];for(const q of await c.keys())if(q.url.includes('/auto/a/'))o.push(await(await c.match(q)).json());return o};
function slotNow(){ // いまの時刻から見て、いちばん最近の「朝8時」か「夕方6時」
  const n=new Date(Date.now()+12e4),d=new Date(n);let h=[...TIMES].reverse().find(h=>h<=n.getHours());
  if(h===undefined){d.setDate(d.getDate()-1);h=TIMES[TIMES.length-1]}
  return`${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}-${h}`;
}
async function autoWork(){
  const slot=slotNow();let s=await aGet('state')||{};
  if(s.slot!==slot)s={slot,n:0,ids:(s.ids||[]).slice(-300)};
  if(s.n>=EACH)return 0;
  const news=await getNews();if(!news)return 0;
  const skip=new Set([...(await aGet('known')||[]),...s.ids]),pool=news.items.filter(a=>!skip.has(a.id));
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}
  const k=pool.findIndex(a=>a.cat!==pool[0].cat);if(k>1)pool.splice(1,0,...pool.splice(k,1)); // 2本はなるべく別のジャンルから
  let got=0,tries=0;
  while(s.n<EACH&&pool.length&&tries<6){
    const now=pool.splice(0,EACH-s.n);tries+=now.length;
    await Promise.all(now.map(async a=>{try{
      const text=await readArticle(a.url,jina);if(!text)return;
      await aPut('a/'+a.id,{...a,text,at:Date.now(),auto:1});s.n++;got++;s.ids.push(a.id);await aPut('state',s);
    }catch{}}));
  }
  return got;
}
// 画面と裏側が同時に動いても、二重に保存しない
const runAuto=()=>self.navigator.locks?navigator.locks.request('mynews-auto',autoWork):autoWork();
