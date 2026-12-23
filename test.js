// node test.js — dva uređaja na istoj listi, lažni server
const assert=require("assert"),vm=require("vm"),src=require("fs").readFileSync(__dirname+"/sync.js","utf8");
let server={},offline=false;
const rpc=async(_,{p_ops})=>{
  if(offline)return{error:new Error("offline")};
  p_ops.forEach(([k,v])=>v===null?delete server[k]:server[k]=v);
  return{data:Object.entries(server)};
};
function device(){
  const store={},ch={on:()=>ch,subscribe:()=>ch,send(){}};
  const c=vm.createContext({URLSearchParams,location:{search:"?k=ABCD2345"},console:{warn(){}},
    localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},
    document:{getElementById:()=>null,addEventListener(){}},addEventListener(){},setInterval(){},
    render(){},check(){},window:{supabase:{createClient:()=>({schema:()=>({rpc}),channel:()=>ch})}}});
  vm.runInContext("var S={list:[],done:{},extra:{},cats:[]};"+src,c);
  return{run:js=>vm.runInContext(js,c),sync:async()=>{await vm.runInContext("sync()",c);await new Promise(setImmediate)},
    get S(){return JSON.parse(vm.runInContext("JSON.stringify(S)",c))}};
}
(async()=>{
  const a=device(),b=device();a.run("startSync()");b.run("startSync()");await new Promise(setImmediate);
  a.run('S.cats.push(["c1","PIĆA"]);S.extra.c1=["Cola: 2l"];S.list.push("Cola: 2l","Sol")');await a.sync();await b.sync();
  assert.deepStrictEqual(b.S,a.S);
  // istovremene izmjene različitih stvari se ne gube
  a.run('S.list.push("Ulje")');b.run('S.done.Sol=true');await a.sync();await b.sync();await a.sync();
  assert.deepStrictEqual(a.S.list,["Cola: 2l","Sol","Ulje"]);assert(a.S.done.Sol&&b.S.list.includes("Ulje"));
  // bez veze: izmjena čeka i šalje se kasnije
  offline=true;a.run('S.list=S.list.filter(x=>x!=="Sol");delete S.done.Sol');await a.sync();
  offline=false;b.run('S.list.push("Kruh")');await b.sync();await a.sync();await b.sync();
  assert.deepStrictEqual(b.S.list,["Cola: 2l","Ulje","Kruh"]);assert.deepStrictEqual(a.S,b.S);
  console.log("sync ok");
  // uređivanje: ugrađeno i vlastito, i na drugom mobitelu
  const html=require("fs").readFileSync(__dirname+"/index.html","utf8");
  const edit=html.slice(html.indexOf("const PAGES="),html.indexOf("const KEY="))+html.slice(html.indexOf("const builtin="),html.indexOf("const save="));
  a.run(edit);b.run(edit);
  const items=(d,id)=>JSON.parse(d.run(`JSON.stringify(allPages().flat().find(b=>b[0]==="${id}")?.[2]??null)`));
  a.run('S.list=["Sol","Jaja","Tofu"];S.done={Jaja:true};change("pr","Jaja","tu","Jaja M");change("c1","Cola: 2l","c1","Fanta");rename("pr","MESO");drop("vp","Limun")');
  await a.sync();await b.sync();
  assert.deepStrictEqual(a.S.list,["Sol","Jaja M","Tofu"]);assert.deepStrictEqual(a.S.done,{"Jaja M":true});
  assert(!items(b,"pr").includes("Jaja")&&items(b,"tu").includes("Jaja M")&&!items(b,"vp").includes("Limun"));
  assert.deepStrictEqual(items(b,"c1"),["Fanta"]);
  assert.strictEqual(b.run('allPages().flat().find(b=>b[0]==="pr")[1]'),"MESO");
  a.run('change("tu","Jaja M","pr","Jaja")');assert(items(a,"pr").includes("Jaja"));
  a.run('dropCat("pr");dropCat("c1")');await a.sync();await b.sync();
  assert.strictEqual(items(b,"pr"),null);assert.strictEqual(items(b,"c1"),null);assert.deepStrictEqual(b.S.list,["Sol"]);
  console.log("uređivanje ok");
  // liste: isto ime u dvije, preimenovanje, brisanje, i da ih stari mobitel (samo flat/unflat) ne obriše
  a.run('setList("l1","Čišćenje: dom",210);S.cats.push(["c9_l1","KUPAONICA"]);put("c9_l1","Sol");put("c9_l1","Spužva");S.list=["Sol","Spužva"]');await a.sync();await b.sync();
  assert.strictEqual(b.run('JSON.stringify(lists().map(l=>l.name))'),'["Hrana","Čišćenje: dom"]');
  assert(!items(b,"c9_l1").includes("Jaja")&&b.run('allPages("h").flat().every(b=>b[0]!=="c9_l1")&&allPages("l1").length===1'));
  const old=device();old.run("startSync()");await old.sync();old.run('S.list.push("Kruh")');await old.sync();await a.sync();
  assert.strictEqual(a.run('lists()[1].name'),"Čišćenje: dom");
  a.run('dropList("l1")');await a.sync();await b.sync();
  assert.strictEqual(b.run('lists().length'),1);assert.deepStrictEqual(b.S.list,["Sol","Kruh"]);
  console.log("liste ok");
})();
