// ニュースの見出しと短い説明を集めて news.json に書く（GitHub が自動で動かします）
const fs=require('fs');
const M='マーケティング',K='経済',A='AI';
// 配信元を足したいときは、ここに1行増やします
const FEEDS=[
  {cat:M,src:'MarkeZine',url:'https://markezine.jp/rss/new/20/index.xml'},
  {cat:M,src:'Web担当者Forum',url:'https://webtan.impress.co.jp/rss.xml'},
  {cat:M,src:'ITmedia マーケティング',url:'https://rss.itmedia.co.jp/rss/2.0/marketing.xml'},
  {cat:K,src:'Yahoo!ニュース',url:'https://news.yahoo.co.jp/rss/topics/business.xml'},
  {cat:K,src:'東洋経済オンライン',url:'https://toyokeizai.net/list/feed/rss',only:/経済|ビジネス/},
  {cat:K,src:'財経新聞',url:'https://www.zaikei.co.jp/rss/sections/economy.xml'},
  {cat:A,src:'ITmedia AI＋',url:'https://rss.itmedia.co.jp/rss/2.0/aiplus.xml'},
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
    let url=raw(x,'link'),c=raw(x,'comments');
    if(/news\.yahoo\.co\.jp\/articles\/\w+\/comments/.test(c))url=c.replace(/\/comments.*$/,'');
    url=url.replace(/[?&](utm_[^&]*|source=rss)(?=&|$)/g,'').replace(/[?&]$/,'').replace(/^([^?]*)&/,'$1?');
    const d=new Date(raw(x,'pubDate')||raw(x,'dc:date'));
    let desc=raw(x,'description');
    const b=/field--name-field-brief-desc">([\s\S]*?)<\/div>/.exec(desc);if(b)desc=b[1];else if(/field--name-body">/.test(desc))desc=desc.split('field--name-body">')[1];
    const title=text(raw(x,'title')).replace(/\s*\|[^|]*\|\s*東洋経済オンライン$/,'');
    if(!title||!/^https:\/\//.test(url)||isNaN(d))return null;
    return{id:hash(url),cat:f.cat,title:cut(title,140),desc:cut(text(desc),160),src:f.src,url,date:d.toISOString()};
  }).filter(Boolean).slice(0,PER_FEED);
}
async function main(){
  let old=[];try{old=JSON.parse(fs.readFileSync('news.json','utf8')).items||[]}catch{}
  const got=[];let ok=0;
  for(const f of FEEDS)try{
    const r=await fetch(f.url,{headers:{'user-agent':'Mozilla/5.0 (compatible; my-news personal reader)'},signal:AbortSignal.timeout(20000)});
    if(!r.ok)throw Error('HTTP '+r.status);
    const l=parse(await r.text(),f);if(!l.length)throw Error('記事が見つかりません');
    got.push(...l);ok++;console.log('OK',f.src,l.length);
  }catch(e){console.log('NG',f.src,e.message)}
  if(!ok){console.error('どの配信元からも取れませんでした');process.exit(1)}
  const now=Date.now(),m=new Map();
  for(const a of[...old,...got])if(new Date(a.date)>now-DAYS*864e5&&new Date(a.date)<now+36e5)m.set(a.id,a);
  const items=[];
  for(const c of[M,K,A])items.push(...[...m.values()].filter(a=>a.cat===c).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,100));
  fs.writeFileSync('news.json',JSON.stringify({updated:new Date().toISOString(),items}));
  console.log('合計',items.length);
}
main();
