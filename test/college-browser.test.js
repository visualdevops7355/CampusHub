// CI smoke test for our own loopback fixture. No external identity or payment service.
import {test} from "node:test";
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {once} from "node:events";
import {existsSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {server} from "../institutional/server.js";
import {connect,enroll} from "../institutional/store.js";

test("Chrome renders first-time college activation and the assigned fee statement",async t=>{
  const chrome=["/usr/bin/google-chrome","/usr/bin/chromium-browser"].find(p=>existsSync(p));
  if(!chrome && !process.env.GITHUB_ACTIONS) return t.skip("Requires Chrome");
  assert.ok(chrome,"Install Chrome on the CI runner");
  const dir=mkdtempSync(join(tmpdir(),"campushub-browser-"));
  const db=connect(":memory:");
  enroll(db,[{enrollment:"S1",name:"Campus Tester",role:"student",fee:12500,email:"demo@example.invalid"}]);
  const app=server(db,"https://test.invalid");
  app.prependListener("request",req=>{
    req.headers["x-campus-email"]="demo@example.invalid";
    req.headers["x-campus-verified"]="true";
    req.headers["x-campus-subject"]="student-fixture";
  });
  t.after(()=>{app.close();db.close();rmSync(dir,{force:true,recursive:true});});
  app.listen(0,"127.0.0.1");
  await once(app,"listening");
  const url="http://127.0.0.1:"+app.address().port;
  const render=async(hash,width)=>{
    const {stdout}=await promisify(execFile)(chrome,[
      "--headless","--disable-gpu","--disable-background-networking","--no-first-run",
      "--user-data-dir="+join(dir,String(width)),"--window-size="+width+",850",
      "--virtual-time-budget=5000","--dump-dom",url+"/"+hash
    ],{timeout:30000});
    return stdout;
  };
  assert.match(await render("",390),/Activate college account/);
  const response=await fetch(url+"/api/register",{
    method:"POST",headers:{origin:"https://test.invalid","content-type":"application/json"},
    body:JSON.stringify({enrollment:"S1"})
  });
  assert.equal(response.status,200);
  const html=await render("#Fees",1280);
  assert.match(html,/Campus Tester/);
  assert.match(html,/12,500 due/);
  assert.match(html,/Online payments disabled/);
  assert.doesNotMatch(html,/data-checkout|Sample fee ledger/);
});
