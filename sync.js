// Dijeljenje liste po kodu. Učitava se prije glavne skripte; S, save, render i check su iz index.html.
// publishable ključ je javan po namjeni; pristup štite funkcije iz supabase.sql
const SB_URL="https://fgllmnemukhouwyebfop.supabase.co",SB_KEY="sb_publishable_TM5hyGtUvXFuuljv8oKcBg_8HJCdpyB";
const ABC="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const cleanCode=s=>{const c=String(s||"").toUpperCase().replace(/[^A-Z0-9]/g,"");return c.length===8?c:null};
const newCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>ABC[x%32]).join("");

const readKod=()=>{try{return localStorage.getItem("shopping-kod")}catch(e){return null}};
const writeKod=c=>{try{c?localStorage.setItem("shopping-kod",c):localStorage.removeItem("shopping-kod")}catch(e){}};
const linked=cleanCode(new URLSearchParams(location.search).get("k"));
const CODE=linked||cleanCode(readKod());
if(linked)writeKod(linked);

// stanje kao ravna mapa: svaka namirnica zaseban zapis, pa se tuđe izmjene ne prebrišu
function flat(s){
  const m={};
  s.cats.forEach(([id,t])=>m["c:"+id]=t);
  Object.entries(s.extra).forEach(([id,a])=>a.forEach(n=>m["e:"+id+":"+n]=true));
  s.list.forEach(n=>m["l:"+n]={d:!!s.done[n]});
  return m;
}
function unflat(m){
  const s={list:[],done:{},extra:{},cats:[]};
  for(const [k,v] of Object.entries(m)){
    const r=k.slice(2);
    if(k[0]==="c")s.cats.push([r,v]);
    else if(k[0]==="l"){s.list.push(r);if(v.d)s.done[r]=true}
    else{const i=r.indexOf(":");(s.extra[r.slice(0,i)]||=[]).push(r.slice(i+1))}
  }
  return s;
}
function diff(a,b){
  const ops=Object.keys(b).filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k])).map(k=>[k,b[k]]);
  return ops.concat(Object.keys(a).filter(k=>!(k in b)).map(k=>[k,null]));
}
const patch=(m,ops)=>{ops.forEach(([k,v])=>v===null?delete m[k]:m[k]=v);return m};

const BASE="shopping-base:"+CODE;
let db,channel,busy=false,again=false,base={};
try{base=JSON.parse(localStorage.getItem(BASE))||{}}catch(e){}

// ikonica je diskretna; "!" se vidi samo kad lista nije sinkronizirana
const status=t=>{const b=document.getElementById("share");if(!b||!CODE)return;b.title="Lista "+CODE+": "+t;b.setAttribute("aria-label",b.title);b.classList.toggle("off",t==="nije spojeno"||t==="kod ne postoji")};

async function sync(){
  if(!CODE||!db)return;
  if(busy){again=true;return}
  busy=true;
  try{
    const sent=flat(S),ops=diff(base,sent);
    const {data,error}=await db.rpc("sync",{p_code:CODE,p_ops:ops});
    if(error)throw error;
    if(data===null){writeKod(null);status("kod ne postoji")}
    else{
      const server=Object.fromEntries(data),now=flat(S);
      // izmjene nastale dok je zahtjev trajao ostaju i šalju se u sljedećem krugu
      const next=patch({...server},diff(sent,now));
      base=server;
      try{localStorage.setItem(BASE,JSON.stringify(base))}catch(e){}
      status("spojeno");
      if(diff(now,next).length){S=unflat(next);render();check()}
      if(diff(base,next).length)again=true;
      if(ops.length)channel?.send({type:"broadcast",event:"x",payload:{}});
    }
  }catch(e){console.warn("sync",e.message);status("nije spojeno")}
  busy=false;
  if(again){again=false;sync()}
}
// save() zove ovo nakon svake izmjene
const pushSoon=()=>{if(CODE&&diff(base,flat(S)).length)sync()};

function startSync(){
  status("spajam…");
  if(!window.supabase){if(CODE)status("nije spojeno");return}
  const sb=window.supabase.createClient(SB_URL,SB_KEY);
  db=sb.schema("cuteshopping");
  if(!CODE)return;
  channel=sb.channel("cs-"+CODE).on("broadcast",{event:"x"},sync).subscribe(s=>{if(s==="SUBSCRIBED")sync()});
  sync();
  addEventListener("online",sync);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)sync()});
  setInterval(()=>{if(!document.hidden)sync()},30000); // rezerva ako live veza pukne
}

function shareUI(){
  const $=id=>document.getElementById(id),d=$("dlg"),msg=$("msg");
  const open=c=>{writeKod(c);location.href="?k="+c};
  const leave=()=>confirm(CODE?"Napuštaš listu s kodom "+CODE+". Zapiši kod ako se želiš vratiti. Nastaviti?":"Lista s ovog mobitela više se neće prikazivati. Nastaviti?");
  $("share").onclick=()=>{msg.textContent="";$("mine").hidden=!CODE;$("code").textContent=CODE||"";$("make").textContent=CODE?"Nova prazna lista":"Podijeli ovu listu";d.showModal()};
  $("copy").onclick=async()=>{
    const link=location.origin+location.pathname+"?k="+CODE;
    try{if(navigator.share)await navigator.share({url:link});else{await navigator.clipboard.writeText(link);msg.textContent="Link je kopiran ♡"}}
    catch(e){if(e.name!=="AbortError")msg.textContent=link}
  };
  $("join").onsubmit=e=>{e.preventDefault();const c=cleanCode($("joincode").value);if(!c)msg.textContent="Kod ima 8 znakova.";else if(c===CODE||(!CODE&&!S.list.length&&!S.cats.length&&!Object.keys(S.extra).length)||leave())open(c)};
  $("make").onclick=async()=>{
    if(CODE&&!leave())return;
    const c=newCode(),r=db&&await db.rpc("create_list",{p_code:c});
    if(!r||r.error){msg.textContent="Nije uspjelo. Provjeri vezu.";return}
    // prva podjela: lista s ovog uređaja seli pod novi kod
    if(!CODE)try{localStorage.setItem("shopping-lista-v1:"+c,JSON.stringify(S))}catch(e){}
    open(c);
  };
}

if(typeof module!=="undefined")module.exports={flat,unflat,diff};
