import { portal, subjects, roster, roles, fail, today } from "../core.js";
import { assets } from "./assets.js";
const tables = [
  "notices",
  "applications",
  "tasks",
  "work",
  "roll",
  "tickets",
  "resources",
  "ledger",
  "activity",
];
const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'",
};
const json = (obj, status = 200) => Response.json(obj, { headers, status });
async function init(db) {
  if (await db.prepare("SELECT id FROM initialized WHERE id=1").first()) return;
  const batch = [];
  const put = (q, ...values) => batch.push(db.prepare(q).bind(...values));
  put(
    "INSERT OR IGNORE INTO notices VALUES(1,?,?,?),(2,?,?,?),(3,?,?,?)",
    "Innovation week registrations",
    "Bring a prototype to the incubation centre on 18 January at 10 AM.",
    "Events",
    "Semester III examinations",
    "Exams start on 10 January. Collect your admit card by 8 January.",
    "Exams",
    "Applications open for 2027–28",
    "Explore programmes and register your interest.",
    "Admissions",
  );
  put(
    "INSERT OR IGNORE INTO tasks VALUES(1,?,?,?,?),(2,?,?,?,?)",
    subjects[0],
    "Build a circular queue",
    today(4),
    "Describe enqueue and dequeue in pseudocode. Include one overflow case.",
    subjects[1],
    "Trace an instruction cycle",
    today(7),
    "Explain fetch, decode and execute using an ADD instruction.",
  );
  put(
    "INSERT OR IGNORE INTO resources VALUES(1,?,?,?),(2,?,?,?)",
    subjects[0],
    "Revision • Stacks and queues",
    "Stacks are LIFO. Queues are FIFO. Trace push(4), push(7), pop().",
    subjects[1],
    "Practice paper • CPU design",
    "Compare direct and indirect addressing with examples.",
  );
  for (let i = 0; i < roster.length; i++) {
    put(
      "INSERT OR IGNORE INTO ledger(id,amount,day,student) VALUES(?,?,?,?)",
      i + 1,
      [15000, 32000, 20000][i],
      today(-8),
      i,
    );
    for (const [j, s] of subjects.entries()) {
      const args = Array.from({ length: 12 }, (_, n) => [
        s,
        today(-1 - n),
        Number(n >= j + 1 || i === 1),
        i,
      ]);
      put(
        "INSERT OR IGNORE INTO roll VALUES " +
          args.map(() => "(?,?,?,?)").join(","),
        ...args.flat(),
      );
    }
  }
  put("INSERT OR IGNORE INTO initialized VALUES(?)", 1);
  await db.batch(batch);
}
async function handle(req, env) {
  const url = new URL(req.url),
    path = url.pathname;
  const uid = req.headers.get("oai-authenticated-user-id");
  const email = req.headers.get("oai-authenticated-user-email")?.toLowerCase();
  const owner = !!email && email === env.PORTAL_OWNER?.toLowerCase();
  const members = JSON.parse(env.PORTAL_MEMBERS || "{}");
  const member = email && Object.hasOwn(members, email) ? members[email] : null;
  const faculty = member === "faculty";
  const learner = Number.isInteger(member) && Boolean(roster[member]);
  const demo =
    path === "/demo" ||
    (path === "/" && !(uid && (owner || faculty || learner)));
  if (demo && assets.has("/demo"))
    return new Response(assets.get("/demo")[1], {
      headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
    });
  if (assets.has(path)) {
    const [type, body] = assets.get(path);
    return new Response(
      type === "image/webp"
        ? Uint8Array.from(atob(body), (x) => x.charCodeAt(0))
        : body,
      { headers: { ...headers, "Content-Type": type } },
    );
  }
  if (!path.startsWith("/api/")) fail(404, "Unknown route");
  if (!uid || !email) fail(401, "Please sign in with ChatGPT.");
  if (!owner && !faculty && !learner)
    fail(403, "No workspace is assigned to this account.");
  const allowedRoles = owner
    ? Object.keys(roles)
    : [faculty ? "faculty" : "student"];
  const db = env.DB;
  await init(db);
  const query = (q, ...args) =>
    args.length ? db.prepare(q).bind(...args) : db.prepare(q);
  const all = async (...args) => (await query(...args).all()).results;
  let session = await query(
    "SELECT * FROM sessions WHERE user=? AND expires>?",
    uid,
    Date.now(),
  ).first();
  if (
    session &&
    (!allowedRoles.includes(session.role) ||
      (learner && session.student !== member))
  )
    session = null;
  const action = path.slice(5);
  const run = async (...args) => {
    const [result] = await db.batch([
      query(...args),
      query(
        "INSERT INTO activity(actor,action,student) SELECT ?,?,? WHERE changes()>0",
        uid,
        action,
        session?.student ?? null,
      ),
    ]);
    return result.meta;
  };
  const { state, change } = portal({ run, all });
  if (
    req.method === "GET" &&
    action === "export" &&
    owner &&
    session?.role === "admin"
  ) {
    const snapshot = await db.batch(
      tables.map((t) => query("SELECT * FROM " + t)),
    );
    return new Response(
      JSON.stringify(
        Object.fromEntries(tables.map((t, i) => [t, snapshot[i].results])),
      ),
      {
        headers: {
          ...headers,
          "Content-Type": "application/json",
          "Content-Disposition": "attachment; filename=CampusHub-backup.json",
        },
      },
    );
  }
  const payments = env.STRIPE_TEST_KEY?.startsWith("sk_test_") === true;
  const mailEnabled = Boolean(env.RESEND_KEY && env.MAIL_FROM);
  const stripe = async (suffix, params) => {
    if (!payments || session?.role !== "student")
      fail(403, "Test checkout unavailable.");
    const result = await fetch(
      "https://api.stripe.com/v1/checkout/sessions" + suffix,
      {
        method: params ? "POST" : "GET",
        headers: { Authorization: "Bearer " + env.STRIPE_TEST_KEY },
        body: params ? new URLSearchParams(params) : undefined,
      },
    );
    if (!result.ok) fail(502, "Unable to verify the test checkout.");
    return result.json();
  };
  if (req.method === "POST") {
    if (
      req.headers.get("Origin") !== url.origin ||
      req.headers.get("Content-Type") !== "application/json"
    )
      fail(403, "Invalid origin or content type");
    const raw = await req.text();
    if (raw.length > 30000) fail(413, "Request too large");
    const input = JSON.parse(raw);
    if (action === "notify") {
      if (!mailEnabled || !owner || session?.role !== "admin")
        fail(403, "Email is unavailable.");
      const reply = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.RESEND_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: env.MAIL_FROM,
          to: [email],
          subject: "CampusHub activity summary",
          text:
            "Your sample campus has " +
            (await all("SELECT id FROM applications")).length +
            " applications and " +
            (await all("SELECT id FROM tickets WHERE reply IS NULL")).length +
            " unresolved requests. Visit " +
            url.origin +
            " for details.",
        }),
      });
      if (!reply.ok) fail(502, "Email provider did not accept the message.");
      return json({ accepted: true });
    }
    if (action === "checkout" || action === "confirm") {
      if (
        session?.role !== "student" ||
        input.context !== "student:" + session.student
      )
        fail(403, "Open the student workspace.");
      const student = session.student;
      const remaining = (
        await query(
          "SELECT 32000-coalesce(sum(amount),0) AS balance FROM ledger WHERE student=?",
          student,
        ).first()
      ).balance;
      if (action === "checkout") {
        if (remaining <= 0) fail(409, "Fees are already settled.");
        const pay = await stripe("", {
          mode: "payment",
          "line_items[0][price_data][currency]": "inr",
          "line_items[0][price_data][unit_amount]": String(remaining * 100),
          "line_items[0][quantity]": "1",
          "line_items[0][price_data][product_data][name]":
            "CampusHub test tuition",
          "metadata[student]": String(student),
          "metadata[actor]": uid,
          success_url: url.origin + "/?paid={CHECKOUT_SESSION_ID}#Fees",
          cancel_url: url.origin + "/#Fees",
        });
        if (!pay.url?.startsWith("https://checkout.stripe.com/"))
          fail(502, "Checkout could not start.");
        return json({ url: pay.url });
      }
      if (!/^cs_test_[A-Za-z0-9]+$/.test(input.id))
        fail(400, "Invalid checkout reference.");
      const payment = await stripe("/" + input.id);
      if (
        payment.livemode !== false ||
        payment.id !== input.id ||
        payment.payment_status !== "paid" ||
        payment.currency !== "inr" ||
        payment.metadata?.actor !== uid ||
        payment.metadata?.student !== String(student)
      )
        fail(400, "Test payment not verified.");
      if (
        !(await query(
          "SELECT id FROM ledger WHERE checkout=?",
          input.id,
        ).first())
      ) {
        if (remaining <= 0 || payment.amount_total !== remaining * 100)
          fail(409, "The fee balance has changed.");
        const result = await run(
          "INSERT OR IGNORE INTO ledger(amount,day,student,checkout) SELECT ?,?,?,? WHERE 32000-coalesce((SELECT sum(amount) FROM ledger WHERE student=?),0)=?",
          remaining,
          today(),
          student,
          input.id,
          student,
          remaining,
        );
        if (!result.changes) fail(409, "Refresh to check your balance.");
      }
    } else if (action === "demo") {
      const { role, student } = input;
      if (
        !allowedRoles.includes(role) ||
        !Number.isInteger(student) ||
        !roster[student] ||
        (learner && student !== member)
      )
        fail(403, "Workspace unavailable");
      await query(
        "INSERT OR REPLACE INTO sessions VALUES(?,?,?,?)",
        uid,
        role,
        student,
        Date.now() + 28800000,
      ).run();
      session = { role, student };
    } else if (action === "logout") {
      await query("DELETE FROM sessions WHERE user=?", uid).run();
      session = null;
    } else {
      if (
        action !== "apply" &&
        (!session || input.context !== session.role + ":" + session.student)
      )
        fail(409, "Refresh to reopen your workspace.");
      const result = await change(
        action,
        session?.role,
        input,
        session?.student,
      );
      if (!result.changes)
        fail(409, "Already registered, closed or outside the allowed balance.");
    }
  } else if (req.method !== "GET" || action !== "state")
    fail(404, "Unknown route");
  const data = await state(
    session?.role ?? null,
    session?.student ?? (learner ? member : 0),
  );
  if (learner) data.roster = roster.map((v, i) => (i === member ? v : null));
  return json({
    ...data,
    allowedRoles,
    hosted: true,
    payments,
    mailEnabled: owner && mailEnabled,
    canExport: owner,
  });
}
export default {
  async fetch(req, env) {
    try {
      return await handle(req, env);
    } catch (e) {
      if (!e.status) console.error(e.message);
      return json(
        {
          error: e.status
            ? e.message
            : "The portal could not complete the request. Refresh and try again.",
        },
        e.status || 500,
      );
    }
  },
};
