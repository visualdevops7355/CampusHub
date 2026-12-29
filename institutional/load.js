// Isolated localhost only. Never point this at a tenant or a public service.
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {once} from "node:events";
import {server} from "./server.js";
import {connect,enroll,transaction} from "./store.js";

const dir=mkdtempSync(join(tmpdir(),"campus-load-"));
const db=connect(join(dir,"load.sqlite"));
const population=10000, total=25000, concurrency=200;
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
  app.listen(0,"127.0.0.1");
  await once(app,"listening");
  const url="http://127.0.0.1:"+app.address().port+"/api/";
  const latency=[];
  let failed=0;
  const start=performance.now();
  await Promise.all(Array.from({length:concurrency},async(_,worker)=>{
    for(let i=worker;i<total;i+=concurrency) {
      const before=performance.now();
      const n=i%population, write=i%10===0;
      try {
        const response=await fetch(url+(write?"ticket":"state"),{
          method:write?"POST":"GET",signal:AbortSignal.timeout(15000),
          headers:{origin,"content-type":"application/json","x-campus-subject":"S"+n,
            "x-campus-email":n+"@example.invalid","x-campus-verified":"true"},
          body:write?JSON.stringify({context:"student:"+(n+1),title:"Request",body:"Test "+i}):undefined
        });
        const data=await response.json();
        if(!response.ok || data.student!==n+1 || data.fee!==5000+n || data.roll.length!==20 ||
           (write && data.tickets[0]?.body!=="Test "+i)) failed++;
      } catch { failed++; }
      latency.push(performance.now()-before);
    }
  }));
  const seconds=(performance.now()-start)/1000;
  latency.sort((a,b)=>a-b);
  const percentile=p=>Math.ceil(latency[Math.ceil(p*total)-1]);
  const writes=db.prepare("SELECT count(*) AS n FROM tickets").get().n;
  console.log({population,total,concurrency,writes,failed,seconds,rps:Math.round(total/seconds),
    p50:percentile(.5),p95:percentile(.95),p99:percentile(.99)});
  if(failed || writes!==total/10) process.exitCode=1;
} finally {
  app.close();
  db.close();
  rmSync(dir,{recursive:true,force:true});
}
