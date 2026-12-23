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
})();
