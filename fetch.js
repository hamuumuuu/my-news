// 本文を最後まで保存できる記事だけを選び、見出しと短い説明を news.json に書く（GitHub が自動で動かします）
// 本文はここには保存しません
const fs=require('fs');
const M='マーケティング',K='経済',A='AI';
// 配信元を足したいときは、ここに1行増やします
const FEEDS=[
  {cat:M,src:'Web担当者Forum',url:'https://webtan.impress.co.jp/rss.xml'},
  {cat:M,src:'アドタイ',url:'https://www.advertimes.com/feed/'},
  {cat:M,src:'ITmedia マーケティング',url:'https://rss.itmedia.co.jp/rss/2.0/marketing.xml'},
  {cat:K,src:'ITmedia ビジネス',url:'https://rss.itmedia.co.jp/rss/2.0/business.xml'},
  {cat:K,src:'財経新聞',url:'https://www.zaikei.co.jp/rss/sections/economy.xml'},
  {cat:A,src:'ITmedia AI＋',url:'https://rss.itmedia.co.jp/rss/2.0/aiplus.xml'},
  {cat:A,src:'SHIFT AI',url:'https://shift-ai.co.jp/blog/feed/'},
  {cat:A,src:'FASTCODING BLOG',url:'https://fastcoding.jp/blog/feed/'},
];
const DAYS=30,PER_FEED=30;
const ent=s=>s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(lt|gt|quot|apos|nbsp|amp));/gi,(m,h,d,n)=>h?String.fromCodePoint(parseInt(h,16)):d?String.fromCodePoint(+d):{lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',amp:'&'}[n.toLowerCase()]);
const raw=(x,t)=>{const m=new RegExp('<'+t+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+t+'>','i').exec(x);if(!m)return'';const c=/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(m[1]);return(c?c[1]:ent(m[1])).trim()};
const text=h=>ent(h.replace(/<(script|style)[\s\S]*?<\/\1>/gi,'').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
const cut=(s,n)=>[...s].length>n?[...s].slice(0,n).join('')+'…':s;
const hash=s=>{let h=5381n;for(const c of s)h=(h*33n^BigInt(c.codePointAt(0)))&0xffffffffffffffn;return h.toString(36)};
function parse(xml,f){
  return(xml.match(/<item[\s>][\s\S]*?<\/item>/gi)||[]).map(x=>{
    if(f.only&&!f.only.test(raw(x,'category')))return null;
    let url=raw(x,'link');
    url=url.replace(/[?&](utm_[^&]*|source=rss)(?=&|$)/g,'').replace(/[?&]$/,'').replace(/^([^?]*)&/,'$1?');
    const d=new Date(raw(x,'pubDate')||raw(x,'dc:date'));
    let desc=raw(x,'description');
    const b=/field--name-field-brief-desc">([\s\S]*?)<\/div>/.exec(desc);if(b)desc=b[1];else if(/field--name-body">/.test(desc))desc=desc.split('field--name-body">')[1];
    desc=desc.split(/<p>The post /)[0];
    const title=text(raw(x,'title'));
    if(!title||!/^https:\/\//.test(url)||isNaN(d))return null;
    return{id:hash(url),cat:f.cat,title:cut(title,140),desc:cut(text(desc).replace(/\s*\[…\]$/,'…'),160),src:f.src,url,date:d.toISOString()};
  }).filter(Boolean).slice(0,PER_FEED);
}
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

const wait=ms=>new Promise(r=>setTimeout(r,ms));
let last=0;
async function reader(u){ // 1分20回までに抑えて読む
  await wait(Math.max(0,last+GAP-Date.now()));last=Date.now();
  const r=await fetch('https://r.jina.ai/'+u,{signal:AbortSignal.timeout(45000)});
  if(!r.ok){const e=Error('HTTP '+r.status);e.status=r.status;throw e}
  return r.text();
}
const GAP=+(process.env.GAP||3500),MAX_MS=15*60e3,MAX_CHECK=90;
async function main(){
  const t0=Date.now();
  let prev={};try{prev=JSON.parse(fs.readFileSync('news.json','utf8'))}catch{}
  const srcs=new Set(FEEDS.map(f=>f.src)),ok=new Map(),ng=new Set(prev.ng||[]),got=[];
  if(prev.checked)for(const a of prev.items||[])if(srcs.has(a.src))ok.set(a.id,a);
  let feeds=0;
  for(const f of FEEDS)try{
    const r=await fetch(f.url,{headers:{'user-agent':'Mozilla/5.0 (compatible; my-news personal reader)'},signal:AbortSignal.timeout(20000)});
    if(!r.ok)throw Error('HTTP '+r.status);
    const l=parse(await r.text(),f);if(!l.length)throw Error('記事が見つかりません');
    got.push(...l);feeds++;console.log('OK',f.src,l.length);
  }catch(e){console.log('NG',f.src,e.message)}
  if(!feeds){console.error('どの配信元からも取れませんでした');process.exit(1)}
  const now=Date.now(),fresh=a=>new Date(a.date)>now-DAYS*864e5&&new Date(a.date)<now+36e5;
  const seen=new Set(),by=[M,K,A].map(c=>got.filter(a=>a.cat===c&&fresh(a)&&!ok.has(a.id)&&!ng.has(a.id)&&!seen.has(a.url)&&seen.add(a.url)).sort((a,b)=>b.date.localeCompare(a.date)));
  const queue=[];for(let i=0;by.some(l=>i<l.length);i++)for(const l of by)if(l[i])queue.push(l[i]);
  const tally={};let miss=0,n=0;
  for(const a of queue.slice(0,MAX_CHECK)){
    if(Date.now()-t0>MAX_MS||miss>=5)break;
    const t=tally[a.src]??=[0,0];n++;
    try{
      if(await readArticle(a.url,reader)){ok.set(a.id,a);t[0]++}else{ng.add(a.id);t[1]++}
      miss=0;
    }catch(e){ // 混雑などは不合格にせず、次の回にもう一度確かめる
      if(e.status&&e.status!==429&&e.status<500){ng.add(a.id);t[1]++}else{miss++;if(e.status===429)await wait(GAP*6)}
    }
  }
  for(const[s,[y,x]]of Object.entries(tally))console.log(s,'保存できる',y,'/ 外した',x);
  if(miss>=5)console.log('本文の確認サービスが混んでいるため、残りは次の回に確かめます');
  const items=[];
  for(const c of[M,K,A])items.push(...[...ok.values()].filter(a=>a.cat===c&&fresh(a)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,100));
  fs.writeFileSync('news.json',JSON.stringify({updated:new Date().toISOString(),checked:1,ng:[...ng].slice(-600),items}));
  console.log('確かめた記事',n,'/ 掲載',items.length);
}
main();
