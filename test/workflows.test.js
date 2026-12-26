import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
let server,
  origin,
  cookie = "";
before(async () => {
  server = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, PORT: "0", CAMPUS_DB: ":memory:" },
  });
  const [output] = await once(server.stdout, "data");
  origin = output.toString().trim().split(" ").at(-1);
});
after(() => server.kill());
async function call(action, body, status = 200) {
  const res = await fetch(origin + "/api/" + action, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", origin, cookie },
    body: JSON.stringify(body),
  });
  cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
  const result = await res.json();
  assert.equal(res.status, status, result.error);
  return result;
}
const as = (role) => call("demo", { role });
test("Admission, duplicate check and admin review", async () => {
  const entry = { name: "Demo", email: "demo@example.test", programme: "BCA" };
  await call("apply", entry);
  await call("apply", entry, 409);
  const { applications } = await as("admin");
  const review = await call("review", {
    id: String(applications[0].id),
    status: "Shortlisted",
  });
  assert.equal(review.applications[0].status, "Shortlisted");
  assert.equal((await as("student")).applications, undefined);
});
test("Faculty publishes, student submits, faculty grades and locks the answer", async () => {
  const { subjects, today } = await as("faculty");
  const { tasks } = await call("task", {
    subject: subjects[0],
    title: "Quiz",
    body: "Define a queue",
    due: today,
  });
  const id = String(tasks.find((t) => t.title === "Quiz").id);
  await as("student");
  await call("submit", { id, body: "FIFO" });
  await call("grade", { id, score: "99" }, 403);
  await as("faculty");
  await call("grade", { id, score: "101" }, 400);
  await call("grade", { id, score: "90" });
  assert.equal((await as("student")).tasks.find((t) => t.id == id).score, 90);
  await call("submit", { id, body: "Changed" }, 409);
});
test("Attendance correction replaces one record", async () => {
  const { today, subjects, roll } = await as("faculty");
  const item = { day: today, subject: subjects[0], present: "0" };
  await call("roll", item);
  const result = await call("roll", { ...item, present: "1" });
  assert.equal(result.roll.length, roll.length + 1);
  assert.equal(result.roll[0].present, 1);
});
test("Fee balance, ticket resolution, public notice and logout", async () => {
  await as("student");
  const ticket = await call("ticket", {
    title: "Library",
    body: "Card expired",
  });
  await as("admin");
  await call("reply", { id: String(ticket.tickets[0].id), body: "Renewed" });
  await call("receipt", { amount: "17001" }, 409);
  await call("receipt", { amount: "17000" });
  await call("notice", {
    title: "Welcome",
    body: "Orientation",
    category: "Events",
  });
  const student = await as("student");
  assert.equal(student.tickets[0].reply, "Renewed");
  assert.equal(student.ledger.length, 2);
  const guest = await call("logout", {});
  assert.equal(guest.notices[0].title, "Welcome");
  assert.equal(guest.tickets, undefined);
  await call("receipt", { amount: "1" }, 403);
});
test("Each student has a separate ledger, grades, tickets and class history", async () => {
  const first = await as("student");
  const other = await call("demo", { role: "student", student: 1 });
  assert.equal(other.tasks.filter((t) => t.answer).length, 0);
  assert.equal(other.tickets.length, 0);
  assert.notDeepEqual(other.roll, first.roll);
  assert.notDeepEqual(other.ledger, first.ledger);
  await call(
    "ticket",
    { title: "Access", body: "Card please", context: "student:0" },
    409,
  );
  await call("submit", { id: "1", body: "Second student answer" });
  await call("demo", { role: "faculty", student: 1 });
  await call("grade", { id: "1", score: "0" });
  const back = await as("student");
  assert.deepEqual(back.tasks, first.tasks);
  const second = await call("demo", { role: "student", student: 1 });
  assert.equal(second.tasks.find((t) => t.id === 1).score, 0);
  await call("demo", { role: "student", student: -1 }, 400);
});
test("Faculty resource sharing, date checks and role boundaries", async () => {
  const { subjects } = await as("faculty");
  await call("resource", {
    title: "New notes",
    subject: subjects[1],
    body: "Demo",
  });
  await call(
    "roll",
    { subject: subjects[0], day: "2099-12-31", present: "1" },
    400,
  );
  await call(
    "task",
    {
      subject: subjects[0],
      due: "2020-02-30",
      title: "Past",
      body: "Description",
    },
    400,
  );
  assert.equal((await as("student")).resources[0].title, "New notes");
  await call("notice", { title: "No", body: "No", category: "Events" }, 403);
  await call("logout", {});
  assert.equal((await call("state")).ledger, undefined);
});
