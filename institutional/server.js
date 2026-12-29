import {createServer} from "node:http";
import {readFileSync,statSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {portal,fail} from "../core.js";
import {identify,connect,transaction} from "./store.js";
import {checkout,webhook,paymentConfig} from "./payments.js";

const assets=new Map(["index.html","app.js","style.css","campus.webp"].map(name=>[
  name==="index.html"?"/":"/"+name,[
    {html:"text/html",js:"text/javascript",css:"text/css",webp:"image/webp"}[name.split(".")[1]],
    readFileSync(new URL("../public/"+name,import.meta.url))
  ]
]));
assets.get("/")[1]=assets.get("/")[1].toString().replace("Northfield College","College workspace");

async function body(req,max) {
  let length=0;
  const chunks=[];
  for await (const chunk of req) {
    length+=chunk.length;
    if(length>max) fail(413,"Payload too large.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
export function server(db,origin,config=null) {
  if(new URL(origin).origin!==origin || !origin.startsWith("https://")) throw Error("Set HTTPS CAMPUS_ORIGIN");
  const statements=new Map();
  function sql(q) {
    if (!statements.has(q)) statements.set(q,db.prepare(q));
    return statements.get(q);
  }
  async function api(req) {
    if(req.url==="/stripe/events" && req.method==="POST") {
      webhook(db,await body(req,262144),req.headers["stripe-signature"],config);
      return {received:true};
    }
    if(!/^\/api\/[a-z]+$/.test(req.url)) fail(404,"Unknown endpoint.");
    const action=req.url.slice(5);
    const read=action==="state";
    if (req.method!==(read?"GET":"POST")) fail(405,"Invalid method.");
    if (!read && (req.headers.origin!==origin || req.headers["content-type"]!=="application/json"))
      fail(403,"Invalid request origin or type.");
    const input=read?{}:JSON.parse((await body(req,30000)).toString());
    if (!input || typeof input!=="object" || Array.isArray(input)) fail(400,"Expected an object.");
    const actor=identify(db,req.headers,action==="register"?input.enrollment:null);
    const base={institution:true, name:actor.name,role:actor.role,staff:actor.role!=="student"};
    if(!actor.subject) {
      if(!read) fail(403,"Complete registration first.");
      return {institution:true,register:true};
    }
    let target=actor;
    if(base.staff) {
      const record=action==="select"?input.enrollment:req.headers["x-record"];
      if(!record && (read || action==="register")) return {...base,choose:true};
      if(typeof record!=="string") fail(400,"Choose a student.");
      target=sql("SELECT * FROM people WHERE enrollment=? AND role='student' AND active=1").get(record);
      if(!target) fail(404,"No active record.");
    }
    const student=target.id;
    const role=actor.role;
    if(!read && action!=="register" && action!=="select") {
      if(input.context!==role+":"+student) fail(409,"Refresh your workspace.");
      if(action==="checkout") return checkout(db,actor,origin,config);
      if(!["notice","reply","resource","task","roll","grade","ticket","submit"].includes(action))
        fail(403,"Action unavailable.");
    } else if(action==="select" && !base.staff) fail(403,"Staff only.");
    const {change,state}=portal({
      all:(q,...args)=>sql(q).all(...args),
      run:(q,...args)=>transaction(db,()=>{
        const result=sql(q).run(...args);
        if(!result.changes) fail(409,"Record unchanged or closed.");
        sql("INSERT INTO activity(actor,action,student) VALUES(?,?,?)").run(String(actor.id),action,student);
        return result;
      })
    });
    if(!read && !["register","select"].includes(action)) await change(action,role,input,student);
    const result=await state(role,student);
    delete result.roster;
    delete result.applications;
    if(result.ledger) result.ledger=result.ledger.map(({id,day,amount})=>({id,day,amount}));
    return {...result,...base,studentName:target.name,enrollment:target.enrollment,fee:target.fee,
      payments:role==="student" && Boolean(config),paymentMode:config?.mode||"off"};
  }
  return createServer({requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
    res.setHeader("Cache-Control","no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Content-Security-Policy","default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("Content-Type","application/json");
    try {
      if(req.method==="GET" && assets.has(req.url)){
        const [mime,file]=assets.get(req.url);
        res.setHeader("Content-Type",mime);
        return res.end(file);
      }
      res.end(JSON.stringify(await api(req)));
    } catch(e) {
      res.statusCode=e.status || (e instanceof SyntaxError?400:500);
      res.end(JSON.stringify({error:e.status?e.message:"Request could not be processed."}));
    }
  });
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const {CAMPUS_SOCKET,CAMPUS_DB,CAMPUS_ORIGIN}=process.env;
  if(!CAMPUS_SOCKET?.startsWith("/") || !CAMPUS_DB?.startsWith("/")) throw Error("Private absolute paths required");
  process.umask(0o077);
  for (const path of [CAMPUS_DB, new URL(".",pathToFileURL(CAMPUS_SOCKET))]) {
    const info=statSync(path);
    if ((info.mode & 0o077) || info.uid!==process.getuid()) throw Error("Use private, owner-only database and socket directory");
  }
  const app=server(connect(CAMPUS_DB),CAMPUS_ORIGIN,paymentConfig(process.env));
  app.listen(CAMPUS_SOCKET);
  for(const signal of ["SIGTERM","SIGINT"]) process.on(signal,()=>app.close());
}
