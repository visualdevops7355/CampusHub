import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { fail, today } from "../core.js";
import { transaction } from "./store.js";

export function paymentConfig(env) {
  const mode=env.PAYMENT_MODE;
  if (!mode || mode==="off") return null;
  if (!["test","live"].includes(mode) || !env.STRIPE_SECRET?.startsWith("sk_"+mode+"_") ||
      !env.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_") ||
      (mode==="live" && env.ENABLE_LIVE_CHARGES!=="YES"))
    throw Error("Incomplete payment configuration");
  return {mode,key:env.STRIPE_SECRET,secret:env.STRIPE_WEBHOOK_SECRET};
}
function balance(db,id) {
  return db.prepare("SELECT fee - COALESCE((SELECT SUM(amount) FROM ledger WHERE student=?),0) AS due FROM people WHERE id=?").get(id,id).due;
}
export async function checkout(db,person,origin,config,send=fetch) {
  if (!config || person.role!=="student") fail(403,"Checkout unavailable.");
  const order=transaction(db,()=>{
    const due=balance(db,person.id);
    if (due<=0) fail(409,"No outstanding balance.");
    const existing=db.prepare("SELECT * FROM orders WHERE student=? AND status='pending'").get(person.id);
    if (existing) {
      if(existing.mode!==config.mode || existing.amount!==due || Date.now()-existing.created>23*3600000)
        fail(409,"Pending payment needs reconciliation. Contact the bursar.");
      return existing;
    }
    const ref=randomUUID();
    db.prepare("INSERT INTO orders(ref,student,amount,mode,created) VALUES(?,?,?,?,?)")
      .run(ref,person.id,due,config.mode,Date.now());
    return {ref,amount:due};
  });
  const response=await send("https://api.stripe.com/v1/checkout/sessions",{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
    headers:{Authorization:"Bearer "+config.key,"Idempotency-Key":order.ref},
    body:new URLSearchParams({
      mode:"payment","payment_method_types[0]":"card","metadata[ref]":order.ref,
      "line_items[0][price_data][currency]":"inr",
      "line_items[0][price_data][unit_amount]":String(order.amount*100),
      "line_items[0][price_data][product_data][name]":"College tuition",
      "line_items[0][quantity]":"1",success_url:origin+"/#Fees",cancel_url:origin+"/#Fees"
    })
  });
  if (!response.ok) fail(502,"Checkout unavailable. Retry later.");
  const session=await response.json();
  if (session.livemode!==(config.mode==="live") || !session.id?.startsWith("cs_"+config.mode+"_") ||
      !session.url?.startsWith("https://checkout.stripe.com/")) fail(502,"Invalid checkout response.");
  if(!db.prepare("UPDATE orders SET checkout=? WHERE ref=? AND status='pending' AND (checkout IS NULL OR checkout=?)")
    .run(session.id,order.ref,session.id).changes) fail(409,"Refresh your statement.");
  return {url:session.url};
}

export function webhook(db,raw,signature,config) {
  if(!config) fail(404,"Payments disabled.");
  const fields=(signature||"").split(",");
  const timestamp=fields.find(x=>x.startsWith("t="))?.slice(2);
  if(!/^\d{10}$/.test(timestamp) || Math.abs(Date.now()/1000-Number(timestamp))>300)
    fail(400,"Invalid timestamp.");
  const digest=createHmac("sha256",config.secret).update(timestamp+".").update(raw).digest();
  if (!fields.some(f=>/^v1=[a-f0-9]{64}$/.test(f) && timingSafeEqual(digest,Buffer.from(f.slice(3),"hex"))))
    fail(400,"Invalid event signature.");
  const event=JSON.parse(raw.toString());
  if(!["checkout.session.completed","checkout.session.expired"].includes(event.type)) return;
  const s=event.data.object;
  if(!s.metadata?.ref) return;
  transaction(db,()=>{
    const order=db.prepare("SELECT * FROM orders WHERE ref=?").get(s.metadata.ref);
    if(!order || config.mode!==order.mode || event.livemode!==(order.mode==="live") ||
       s.livemode!==event.livemode || s.mode!=="payment" || !s.id?.startsWith("cs_"+order.mode+"_") ||
       (order.checkout && order.checkout!==s.id) || s.currency!=="inr" || s.amount_total!==order.amount*100)
      fail(400,"Payment mismatch.");
    const expired=event.type==="checkout.session.expired";
    if (expired ? s.status!=="expired" : s.payment_status!=="paid") fail(409,"Unconfirmed payment.");
    const status=expired?"expired":"paid";
    if(order.status===status) return;
    if(order.status!=="pending" || (!expired && balance(db,order.student)!==order.amount))
      fail(409,"Reconciliation required.");
    if(!expired) db.prepare("INSERT INTO ledger(amount,day,student,checkout) VALUES(?,?,?,?)")
      .run(order.amount,today(),order.student,s.id);
    db.prepare("UPDATE orders SET status=?,checkout=? WHERE ref=?").run(status,s.id,order.ref);
    db.prepare("INSERT INTO activity(actor,action,student) VALUES('stripe',?,?)").run(status,order.student);
  });
}
