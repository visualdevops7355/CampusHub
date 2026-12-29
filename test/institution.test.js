import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,writeFileSync,statSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {once} from "node:events";
import {execFileSync} from "node:child_process";
import {createHmac} from "node:crypto";
import {server} from "../institutional/server.js";
import {connect,enroll,snapshot} from "../institutional/store.js";
import {checkout,paymentConfig,webhook} from "../institutional/payments.js";

const origin="https://campus.invalid";
const people=["student","student","faculty","admin"].map((role,i)=>({
  name:"Person "+i,email:i+"@example.invalid",enrollment:"ID"+i,role,fee:i<2?12000:0
}));
function database(t) {
  const dir=mkdtempSync(join(tmpdir(),"hub-test-"));
  const file=join(dir,"original.sqlite");
  const db=connect(file);
  enroll(db,people);
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  return {db,dir,file};
}
async function client(t,db) {
  const app=server(db,origin);
  app.listen(0,"127.0.0.1");
  await once(app,"listening");
  t.after(()=>app.close());
  return async(n,action,input,status=200,extra={})=>{
    const res=await fetch("http://127.0.0.1:"+app.address().port+"/api/"+action,{
      headers:{origin,"content-type":"application/json","x-campus-verified":"true",
        "x-campus-email":n+"@example.invalid","x-campus-subject":"user"+n,...extra},
      method:input===undefined?"GET":"POST",body:JSON.stringify(input)
    });
    const value=await res.json();
    assert.equal(res.status,status,JSON.stringify(value));
    assert.equal(res.headers.get("cache-control"),"no-store");
    return value;
  };
}
test("Registrar import rolls back duplicate rows and rejects unknown roles",t=>{
  const {db}=database(t);
  const next={...people[0],email:"x@example.invalid",enrollment:"X"};
  assert.throws(()=>enroll(db,[next,people[0]]));
  assert.throws(()=>enroll(db,[{...next,role:"other",fee:0}]));
  assert.equal(db.prepare("SELECT COUNT(*) n FROM people").get().n,4);
});
test("Activation requires SSO and registrar match, binds subject and respects disable",async t=>{
  const {db}=database(t),call=await client(t,db);
  await call(0,"state",undefined,401,{"x-campus-verified":"false"});
  await call(8,"state",undefined,403);
  assert.equal((await call(0,"state")).register,true);
  await call(0,"register",{enrollment:"ID1"},403);
  await call(0,"register",{enrollment:"ID0"},403,{origin:"https://other.invalid"});
  const user=await call(0,"register",{enrollment:"ID0",role:"admin"});
  assert.equal(user.role,"student");
  assert.equal(user.roster,undefined);
  assert.equal(user.payments,false);
  await call(0,"state",undefined,403,{"x-campus-subject":"changed"});
  db.exec("UPDATE people SET active=0 WHERE id=1");
  await call(0,"state",undefined,403);
});
test("Authorized workflow across roles with independent student records",async t=>{
  const {db}=database(t),call=await client(t,db);
  for(const [i,p] of people.entries()) await call(i,"register",{enrollment:p.enrollment});
  const record={"x-record":"ID0"};
  const context="student:1";
  await call(0,"select",{enrollment:"ID1"},403);
  await call(0,"receipt",{context,amount:"100"},403);
  await call(0,"checkout",{context},403);
  await call(0,"notice",{context},403);
  await call(0,"ticket",{context:"student:2"},409);
  await call(0,"ticket",{context,title:"Library",body:"Access"});
  assert.equal((await call(1,"state",undefined,200,record)).tickets.length,0);
  assert.equal((await call(3,"select",{enrollment:"ID0"})).tickets.length,1);
  await call(2,"task",{context:"faculty:1",title:"Task",body:"Queue",due:"2099-01-01",subject:"Data Structures"},200,record);
  await call(0,"submit",{context,id:"1",body:"FIFO"});
  await call(2,"grade",{context:"faculty:1",id:"1",score:"92"},200,record);
  assert.equal((await call(0,"state")).tasks[0].score,92);
  assert.equal((await call(1,"state")).tasks[0].score,null);
});
const config=paymentConfig({PAYMENT_MODE:"test",STRIPE_SECRET:"sk_test_fixture",STRIPE_WEBHOOK_SECRET:"whsec_fixture"});
test("Live activation fails closed; checkout retries reuse a single amount and order",async t=>{
  const {db}=database(t);
  assert.throws(()=>paymentConfig({PAYMENT_MODE:"live",STRIPE_SECRET:"sk_live_fixture",STRIPE_WEBHOOK_SECRET:"whsec_fixture"}));
  const refs=new Set();
  const send=async(url,options)=>{
    refs.add(options.headers["Idempotency-Key"]);
    assert.equal(options.body.get("line_items[0][price_data][unit_amount]"),"1200000");
    return Response.json({livemode:false,id:"cs_test_demo",url:"https://checkout.stripe.com/example"});
  };
  const pay=()=>checkout(db,{id:1,role:"student"},origin,config,send);
  await Promise.all([pay(),pay()]);
  assert.equal(refs.size,1);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ledger").get().n,0);
});
test("Signed events check amount, freshness, mode and replay before credit",t=>{
  const {db}=database(t);
  db.exec("INSERT INTO orders VALUES('x',1,12000,'test',1,'pending','cs_test_demo')");
  const send=(changes={},age=0,bad=false)=>{
    const ts=Math.floor(Date.now()/1000)-age;
    const raw=Buffer.from(JSON.stringify({type:"checkout.session.completed",livemode:false,
      data:{object:{metadata:{ref:"x"},id:"cs_test_demo",mode:"payment",payment_status:"paid",
        amount_total:1200000,currency:"inr",livemode:false,...changes}}}));
    const mac=createHmac("sha256",bad?"invalid":config.secret).update(ts+".").update(raw).digest("hex");
    webhook(db,raw,"t="+ts+",v1="+mac,config);
  };
  assert.throws(()=>send({},0,true));
  assert.throws(()=>send({},601));
  for(const record of [{amount_total:1},{livemode:true},{payment_status:"unpaid"},{currency:"usd"},{id:"cs_test_other"}])
    assert.throws(()=>send(record));
  assert.equal(db.prepare("SELECT count(*) n FROM ledger").get().n,0);
  send(); send();
  assert.equal(db.prepare("SELECT sum(amount) n FROM ledger").get().n,12000);
});
test("Restore to a fresh database preserves identity, work, ledger, orders and audit",async t=>{
  const {db,dir,file}=database(t);
  db.exec(`UPDATE people SET subject='one' WHERE id=1;
    INSERT INTO tasks VALUES(1,'Web Technology','Task','2099-01-01','Test');
    INSERT INTO work VALUES(1,'Answer',99,1);
    INSERT INTO ledger VALUES(1,12000,'2026-01-01',1,'cs_test_x');
    INSERT INTO orders VALUES('x',1,12000,'test',1,'paid','cs_test_x');
    INSERT INTO activity(actor,action,student) VALUES('stripe','paid',1);`);
  const archive=join(dir,"backup.sqlite"),out=join(dir,"new.sqlite");
  const digest=await snapshot(file,archive);
  assert.equal(statSync(archive).mode&0o777,0o600);
  const recover=()=>execFileSync(process.execPath,["institutional/manage.js","restore",archive,digest],
    {env:{...process.env,CAMPUS_DB:out},stdio:"pipe"});
  recover();
  assert.throws(recover);
  const restored=connect(out);
  for(const {name} of db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all())
    assert.deepEqual(restored.prepare("SELECT * FROM "+name).all(),db.prepare("SELECT * FROM "+name).all());
  restored.close();
  rmSync(out);
  writeFileSync(archive,"damaged");
  assert.throws(recover);
});
test("Institution screens show registrar data and omit demo-only menus and fees",async t=>{
  const {db}=database(t),call=await client(t,db);
  const {readFileSync}=await import("node:fs");
  const {runInNewContext}=await import("node:vm");
  const source=readFileSync("public/app.js","utf8").split('try {\n  await request("state");')[0];
  const screen=(initial,hash="")=>{
    const root={setAttribute(){},addEventListener(){}};
    const document={documentElement:{classList:{contains:()=>false}},
      querySelector:()=>root,getElementById:()=>null,addEventListener(){}};
    runInNewContext(source+"\ndata=initial;render();",{initial,document,location:{hash},window:{scrollTo(){}}});
    return root.innerHTML;
  };
  assert.match(screen(await call(0,"state")),/Activate college account/);
  db.exec("UPDATE people SET name='Ada <example>' WHERE id=1");
  for (const i of [0,2,3]) {
    let data=await call(i,"register",{enrollment:"ID"+i});
    if(i) {
      assert.match(screen(data),/Find a student/);
      data=await call(i,"select",{enrollment:"ID0"});
    }
    const home=screen(data);
    assert.match(home,/Ada &lt;example&gt;/);
    assert.doesNotMatch(home,/January 2027|Timetable|#Applications|NaN|<example>/);
    for(const [,page] of home.matchAll(/<a class="(?:active)?" href="#([a-zA-Z]+)"/g)) {
      const html=screen(data,"#"+page);
      assert.doesNotMatch(html,/NaN|Sample fee ledger|data-action="receipt"/);
      if(page==="Fees") assert.match(html,/12,000/);
    }
  }
});
test("Institution CLI starts only on a private socket and serves the activation page", async t=>{
  const {dir,file}=database(t);
  const {spawn}=await import("node:child_process");
  const {get}=await import("node:http");
  const {chmodSync,existsSync}=await import("node:fs");
  const {setTimeout:delay}=await import("node:timers/promises");
  chmodSync(file,0o600);
  const socketPath=join(dir,"portal.sock");
  const child=spawn(process.execPath,["institutional/server.js"],{
    env:{CAMPUS_DB:file,CAMPUS_ORIGIN:origin,CAMPUS_SOCKET:socketPath}
  });
  let error="";
  child.stderr.on("data",chunk=>error+=chunk);
  t.after(()=>child.kill());
  for(let i=0;i<200 && child.exitCode===null && !existsSync(socketPath);i++) await delay(25);
  if(!process.env.CI && /listen EPERM/.test(error)) return t.skip("This environment disallows Unix socket binding");
  assert.ok(existsSync(socketPath),error);
  const response=await new Promise((resolve,reject)=>get({socketPath,path:"/api/state",headers:{
    "x-campus-email":"0@example.invalid","x-campus-subject":"user","x-campus-verified":"true"
  }},resolve).on("error",reject));
  let text="";
  for await(const chunk of response) text+=chunk;
  assert.equal(JSON.parse(text).register,true);
  child.kill();
  await once(child,"exit");
});
test("A verified expiry releases a checkout without crediting tuition",async t=>{
  const {db}=database(t);
  const keys=[];
  const pay=()=>checkout(db,{id:1,role:"student"},origin,config,async (_,options)=>{
    keys.push(options.headers["Idempotency-Key"]);
    return Response.json({id:"cs_test_"+keys.length,livemode:false,url:"https://checkout.stripe.com/example"});
  });
  await pay();
  const raw=Buffer.from(JSON.stringify({type:"checkout.session.expired",livemode:false,
    data:{object:{metadata:{ref:keys[0]},id:"cs_test_1",mode:"payment",payment_status:"unpaid",
      status:"expired",amount_total:1200000,currency:"inr",livemode:false}}}));
  const ts=Math.floor(Date.now()/1000);
  const mac=createHmac("sha256",config.secret).update(ts+".").update(raw).digest("hex");
  const expire=()=>webhook(db,raw,"t="+ts+",v1="+mac,config);
  expire();
  await pay();
  expire();
  assert.notEqual(keys[0],keys[1]);
  assert.equal(db.prepare("SELECT count(*) n FROM ledger").get().n,0);
  assert.equal(db.prepare("SELECT ref FROM orders WHERE status='pending'").get().ref,keys[1]);
});
