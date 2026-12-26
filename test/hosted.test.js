import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../hosted/worker.js";

function database() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("hosted/schema.sql", "utf8"));
  db.exec(readFileSync("hosted/payments.sql", "utf8"));
  return {
    prepare(sql) {
      const stmt = db.prepare(sql);
      let args = [];
      return {
        bind(...v) {
          args = v;
          return this;
        },
        first: () => stmt.get(...args),
        all: () => ({ results: stmt.all(...args) }),
        run: () => ({ meta: stmt.run(...args) }),
        exec: () =>
          sql.startsWith("SELECT")
            ? { results: stmt.all(...args) }
            : { meta: stmt.run(...args) },
      };
    },
    batch: (batch) => batch.map((s) => s.exec()),
  };
}
const env = {
  DB: database(),
  PORTAL_OWNER: "owner@example.test",
  PORTAL_MEMBERS: JSON.stringify({
    "learner@example.test": 1,
    "teacher@example.test": "faculty",
  }),
};
async function call(who, action, input, status = 200) {
  const origin = "https://campus.example";
  const headers = { origin, "content-type": "application/json" };
  if (who)
    Object.assign(headers, {
      "oai-authenticated-user-id": who,
      "oai-authenticated-user-email": who + "@example.test",
    });
  const res = await worker.fetch(
    new Request(origin + "/api/" + action, {
      method: input ? "POST" : "GET",
      body: input ? JSON.stringify(input) : undefined,
      headers,
    }),
    env,
  );
  const result = await res.json();
  assert.equal(res.status, status, JSON.stringify(result.error));
  return result;
}
test("Hosted identity and member restrictions", async () => {
  await call(null, "state", null, 401);
  await call("unknown", "state", null, 403);
  await call("learner", "demo", { role: "admin", student: 1 }, 403);
  await call("learner", "demo", { role: "student", student: 0 }, 403);
  const state = await call("learner", "demo", { role: "student", student: 1 });
  assert.deepEqual(state.roster, [null, "Riya Sharma", null]);
  assert.equal(state.roll.length, 48);
  await call("learner", "export", null, 404);
  await call("learner", "submit", {
    id: "1",
    body: "FIFO",
    context: "student:1",
  });
  await call("teacher", "demo", { role: "faculty", student: 1 });
  await call("teacher", "grade", {
    context: "faculty:1",
    id: "1",
    score: "90",
  });
  assert.equal((await call("learner", "state")).tasks[0].score, 90);
  await call("owner", "demo", { role: "admin", student: 0 });
  const backup = await call("owner", "export");
  assert.equal(backup.work[0].score, 90);
  assert.equal(backup.activity.length, 2);
  assert.equal(backup.sessions, undefined);
  await call("owner", "logout", {});
  await call("owner", "export", null, 404);
});
test("Checkout requires a verified test session and credits only once", async (t) => {
  const student = { role: "student", student: 0 },
    context = "student:0";
  const id = "cs_test_sample";
  await call("owner", "demo", student);
  await call("owner", "checkout", { context }, 403);
  env.STRIPE_TEST_KEY = "sk_test_fixture";
  let verified = false;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (init.method === "POST")
      return Response.json({ url: "https://checkout.stripe.com/example" });
    return Response.json({
      id,
      livemode: false,
      payment_status: verified ? "paid" : "unpaid",
      amount_total: 1700000,
      currency: "inr",
      metadata: { actor: "owner", student: "0" },
    });
  });
  await call("owner", "checkout", { context });
  await call("owner", "confirm", { context, id }, 400);
  verified = true;
  await call("owner", "confirm", { context, id });
  const repeated = await call("owner", "confirm", { context, id });
  assert.equal(repeated.ledger.length, 2);
  await call("owner", "checkout", { context }, 409);
  delete env.STRIPE_TEST_KEY;
});
test("Summary email is owner-only, opt-in and addressed to self", async (t) => {
  env.MAIL_FROM = "campus@example.test";
  env.RESEND_KEY = "test-fixture";
  await call("teacher", "notify", {}, 403);
  await call("owner", "demo", { role: "admin", student: 0 });
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.deepEqual(JSON.parse(init.body).to, ["owner@example.test"]);
    return Response.json({ id: "sample" });
  });
  assert.equal((await call("owner", "notify", {})).accepted, true);
});
