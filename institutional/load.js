// Isolated localhost only. Never point this at a tenant or a public service.
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {Agent,request} from "node:http";
import {once} from "node:events";
import {server} from "./server.js";
import {connect,enroll,transaction} from "./store.js";

const dir=mkdtempSync(join(tmpdir(),"campus-load-"));
const db=connect(join(dir,"load.sqlite"));
const large=process.argv.includes("--large");
const population=large?50000:10000, total=large?100000:25000, concurrency=large?400:200;
const sockets=process.argv.includes("--unbounded") ? concurrency : Math.min(128,concurrency);
const agent=new Agent({keepAlive:true,maxSockets:sockets,maxFreeSockets:sockets,scheduling:"fifo"});
function send(url,{body,...options}) {
  if(process.argv.includes("--fetch")) return fetch(url,{...options,body});
  return new Promise((resolve,reject)=>{
    const req=request(url,{...options,agent},res=>{
      let text="";
      res.setEncoding("utf8");
      res.on("data",chunk=>text+=chunk);
      res.on("error",reject);
      res.on("end",()=>resolve({ok:res.statusCode===200,status:res.statusCode,json:()=>JSON.parse(text)}));
    });
    req.on("error",reject);
    req.end(body);
  });
}
const origin="https://campus.invalid";
const app=server(db,origin);
try {
  enroll(db,Array.from({length:population},(_,n)=>({
    name:"Student "+n,role:"student",enrollment:"S"+n,email:n+"@example.invalid",fee:5000+n
  })));
  db.exec("UPDATE people SET subject=enrollment");
  const add=db.prepare("INSERT INTO roll VALUES('Data Structures',?,1,?)");
  transaction(db,()=>{
    for(let i=1;i<=population;i++)
      for(let j=1;j<=20;j++) add.run("2026-01-"+String(j).padStart(2,"0"),i);
  });
  if(large) transaction(db,()=>{
    const task=db.prepare("INSERT INTO tasks VALUES(?, 'Data Structures', ?, '2099-01-01', 'Complete the exercises')");
    const work=db.prepare("INSERT INTO work VALUES(?,'Submitted',88,?)");
    for(let i=1;i<=8;i++){
      task.run(i,"Coursework "+i);
      for(let j=1;j<=population;j++) work.run(i,j);
    }
  });
  app.listen(0,"127.0.0.1");
  await once(app,"listening");
  const url="http://127.0.0.1:"+app.address().port+"/api/";
  const latency=[];
  let failed=0;
  const errors={};
  const fault=key=>{failed++;errors[key]=(errors[key]||0)+1;};
  const start=performance.now();
  await Promise.all(Array.from({length:concurrency},async(_,worker)=>{
    for(let i=worker;i<total;i+=concurrency) {
      const before=performance.now();
      const n=i%population, write=i%10===0;
      try {
        const response=await send(url+(write?"ticket":"state"),{
          method:write?"POST":"GET",signal:AbortSignal.timeout(15000),
          headers:{origin,"content-type":"application/json","x-campus-subject":"S"+n,
            "x-campus-email":n+"@example.invalid","x-campus-verified":"true"},
          body:write?JSON.stringify({context:"student:"+(n+1),title:"Request",body:"Test "+i}):undefined
        });
        if(!response.ok) throw Error("HTTP "+response.status);
        const data=await response.json();
        if((large && (data.tasks.length!==8 || data.tasks[0].score!==88)) || !response.ok || data.student!==n+1 || data.fee!==5000+n || data.roll.length!==20 ||
           (write && data.tickets[0]?.body!=="Test "+i)) fault("content mismatch");
      } catch (e) { fault(e.cause?.name==="TimeoutError"?"timeout":e.cause?.code || e.name + ": " + e.message); }
      latency.push(performance.now()-before);
    }
  }));
  const seconds=(performance.now()-start)/1000;
  latency.sort((a,b)=>a-b);
  const percentile=p=>Math.ceil(latency[Math.ceil(p*total)-1]);
  const writes=db.prepare("SELECT count(*) AS n FROM tickets").get().n;
  console.log({population,total,concurrency,sockets,writes,failed,errors,seconds,rps:Math.round(total/seconds),
    p50:percentile(.5),p95:percentile(.95),p99:percentile(.99)});
  if(failed || writes!==total/10) process.exitCode=1;
  if(large){
    const {snapshot}=await import("./store.js");
    const backup=join(dir,"backup.sqlite"), restore=join(dir,"restore.sqlite");
    const before=performance.now();
    await snapshot(join(dir,"load.sqlite"),backup);
    const saved=performance.now();
    await snapshot(backup,restore);
    const recovered=connect(restore);
    try {
      const counts={people:population,roll:population*20,work:population*8,tickets:writes,activity:writes};
      for(const [table,n] of Object.entries(counts)){
        if(recovered.prepare("SELECT count(*) n FROM "+table).get().n!==n)
          throw Error("Restore count mismatch for "+table);
      }
      console.log({counts,backupMs:Math.round(saved-before),restoreAndCheckMs:Math.round(performance.now()-saved)});
    } finally { recovered.close(); }
  }
} finally {
  agent.destroy();
  app.close();
  db.close();
  rmSync(dir,{recursive:true,force:true});
}
