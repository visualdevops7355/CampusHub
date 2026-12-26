import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const db = new DatabaseSync(process.env.CAMPUS_DB || "college.sqlite");
const run = (sql, ...params) => db.prepare(sql).run(...params);
const all = (sql, ...params) => db.prepare(sql).all(...params);
const roles = {
  student: "Vishal",
  faculty: "Dr Meera Rao",
  admin: "Ananya Sen",
};
const subjects = [
  "Data Structures",
  "Computer Architecture",
  "Discrete Mathematics",
  "Web Technology",
];
const roster = ["Vishal", "Riya Sharma", "Kabir Singh"];
const programmes = ["BCA", "BBA", "B.Com", "MCA"];
db.exec(`
  CREATE TABLE IF NOT EXISTS notices(id INTEGER PRIMARY KEY,title TEXT,body TEXT,category TEXT);
  CREATE TABLE IF NOT EXISTS applications(id INTEGER PRIMARY KEY,name TEXT,email TEXT,programme TEXT,status TEXT DEFAULT 'Pending',UNIQUE(email,programme));
  CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY,subject TEXT,title TEXT,due TEXT,details TEXT);
  CREATE TABLE IF NOT EXISTS work(task INTEGER PRIMARY KEY REFERENCES tasks(id),answer TEXT,score INTEGER);
  CREATE TABLE IF NOT EXISTS roll(subject TEXT,day TEXT,present INTEGER,PRIMARY KEY(subject,day));
  CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY,title TEXT,body TEXT,reply TEXT);
  CREATE TABLE IF NOT EXISTS resources(id INTEGER PRIMARY KEY,subject TEXT,title TEXT,body TEXT);
  CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY,amount INTEGER,day TEXT);
`);
const today = (offset = 0) =>
  new Date(Date.now() + 19800000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
if (!db.prepare("PRAGMA user_version").get().user_version) {
  db.exec("BEGIN");
  run(
    "INSERT INTO notices VALUES (1,?,?,?),(2,?,?,?),(3,?,?,?)",
    "Innovation week registrations",
    "Bring your prototype to the incubation centre on 18 January at 10 AM. Teams of up to four are welcome.",
    "Events",
    "Semester III examination schedule",
    "Written exams begin on 10 January. Collect your admit card from the academic office before 8 January.",
    "Exams",
    "Applications open for 2027–28",
    "Select a programme and submit your interest through the admissions form.",
    "Admissions",
  );
  run(
    "INSERT INTO tasks VALUES(1,?,?,?,?),(2,?,?,?,?)",
    subjects[0],
    "Build a circular queue",
    today(4),
    "Describe enqueue and dequeue in pseudocode. Include one overflow case.",
    subjects[1],
    "Trace an instruction cycle",
    today(7),
    "Explain fetch, decode and execute using an ADD instruction.",
  );
  run(
    "INSERT INTO resources VALUES(1,?,?,?),(2,?,?,?)",
    subjects[0],
    "Revision • Stacks and queues",
    "Stacks are LIFO. Queues are FIFO. Trace push(4), push(7), pop() and compare with a queue.",
    subjects[1],
    "Practice paper • CPU design",
    "1. Draw the instruction cycle. (5 marks)\n2. Compare direct and indirect addressing with examples. (5 marks)",
  );
  subjects.forEach((subject, i) => {
    for (let j = 1; j <= 12; j++)
      run(
        "INSERT INTO roll VALUES(?,?,?)",
        subject,
        today(-j),
        Number(j > i + 1),
      );
  });
  run("INSERT INTO ledger VALUES(1,?,?)", 15000, today(-10));
  db.exec("PRAGMA user_version=1; COMMIT");
}
// Upgrade v1 databases in place. Teaching materials are shared, records are per student.
if (db.prepare("PRAGMA user_version").get().user_version === 1) {
  db.exec(`BEGIN;
 ALTER TABLE work RENAME TO old_work;
 CREATE TABLE work(task INTEGER REFERENCES tasks(id),answer TEXT,score INTEGER,student INTEGER, PRIMARY KEY(task,student));
 INSERT INTO work SELECT *,0 FROM old_work;
 DROP TABLE old_work;
 ALTER TABLE roll RENAME TO old_roll;
 CREATE TABLE roll(subject TEXT,day TEXT,present INTEGER,student INTEGER,PRIMARY KEY(subject,day,student));
 INSERT INTO roll SELECT *,0 FROM old_roll;
 DROP TABLE old_roll;
 ALTER TABLE ledger ADD COLUMN student INTEGER DEFAULT 0;
 ALTER TABLE tickets ADD COLUMN student INTEGER DEFAULT 0;
 PRAGMA user_version=2;`);
  for (let i = 1; i < roster.length; i++) {
    run(
      "INSERT INTO roll SELECT subject,day,CASE WHEN ?=1 THEN 1 ELSE present END,? FROM roll WHERE student=0",
      i,
      i,
    );
    run(
      "INSERT INTO ledger(amount,day,student) VALUES(?,?,?)",
      i === 1 ? 32000 : 20000,
      today(-8),
      i,
    );
  }
  db.exec("COMMIT");
}
const sessions = new Map();
const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
function state(role, student = 0) {
  const data = {
    role,
    name: role === "student" ? roster[student] : roles[role],
    roster,
    student,
    subjects,
    programmes,
    today: today(),
    notices: all("SELECT * FROM notices ORDER BY id DESC"),
  };
  if (role === "admin")
    data.applications = all("SELECT * FROM applications ORDER BY id DESC");
  if (role === "student" || role === "admin") {
    data.tickets = all(
      "SELECT * FROM tickets WHERE student=? ORDER BY id DESC",
      student,
    );
    data.ledger = all("SELECT * FROM ledger WHERE student=?", student);
  }
  if (role === "student" || role === "faculty") {
    data.tasks = all(
      "SELECT * FROM tasks LEFT JOIN work ON tasks.id=work.task AND work.student=? ORDER BY due",
      student,
    );
    data.resources = all("SELECT * FROM resources ORDER BY id DESC");
    data.roll = all(
      "SELECT * FROM roll WHERE student=? ORDER BY day DESC",
      student,
    );
  }
  return data;
}
function change(action, role, input, student) {
  const field = (key, max = 100) => {
    const v = input?.[key];
    if (typeof v !== "string" || !v.trim() || v.trim().length > max)
      fail(400, "Check the " + key + " field.");
    return v.trim();
  };
  const choice = (key, values) => {
    const value = field(key);
    if (!values.includes(value)) fail(400, "Invalid " + key);
    return value;
  };
  const number = (key, min, max = 1000000) => {
    const val = field(key);
    if (!/^\d+$/.test(val) || +val < min || +val > max)
      fail(400, "Invalid " + key);
    return +val;
  };
  const date = (key) => {
    const s = field(key, 10);
    if (
      !/^\d{4}-\d\d-\d\d$/.test(s) ||
      isNaN(Date.parse(s)) ||
      new Date(s).toISOString().slice(0, 10) !== s
    )
      fail(400, "Invalid date");
    return s;
  };
  const subject = () => choice("subject", subjects);
  const id = () => number("id", 1);
  const body = () => field("body", 4000);
  const title = () => field("title");
  if (action === "apply") {
    const email = field("email").toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      fail(400, "Enter a valid demo email.");
    return run(
      "INSERT OR IGNORE INTO applications(name,email,programme) VALUES(?,?,?)",
      field("name"),
      email,
      choice("programme", programmes),
    );
  }
  if (role === "admin") {
    if (action === "review")
      return run(
        "UPDATE applications SET status=? WHERE id=?",
        choice("status", ["Pending", "Shortlisted", "Declined"]),
        id(),
      );
    if (action === "notice")
      return run(
        "INSERT INTO notices(title,body,category) VALUES(?,?,?)",
        title(),
        body(),
        choice("category", ["Exams", "Admissions", "Events", "General"]),
      );
    if (action === "reply")
      return run(
        "UPDATE tickets SET reply=? WHERE id=? AND student=?",
        body(),
        id(),
        student,
      );
    if (action === "receipt")
      return run(
        "INSERT INTO ledger(amount,day,student) SELECT ?,?,? WHERE ? <= 32000-(SELECT coalesce(sum(amount),0) FROM ledger WHERE student=?)",
        number("amount", 1, 32000),
        today(),
        student,
        number("amount", 1, 32000),
        student,
      );
  }
  if (role === "faculty") {
    if (action === "resource")
      return run(
        "INSERT INTO resources(subject,title,body) VALUES(?,?,?)",
        subject(),
        title(),
        body(),
      );
    if (action === "task") {
      if (date("due") < today()) fail(400, "Choose today or later.");
      return run(
        "INSERT INTO tasks(subject,title,due,details) VALUES(?,?,?,?)",
        subject(),
        title(),
        date("due"),
        body(),
      );
    }
    if (action === "roll") {
      if (date("day") > today()) fail(400, "Choose today or earlier.");
      return run(
        "INSERT OR REPLACE INTO roll VALUES(?,?,?,?)",
        subject(),
        date("day"),
        number("present", 0, 1),
        student,
      );
    }
    if (action === "grade")
      return run(
        "UPDATE work SET score=? WHERE task=? AND student=?",
        number("score", 0, 100),
        id(),
        student,
      );
  }
  if (role === "student") {
    if (action === "ticket")
      return run(
        "INSERT INTO tickets(title,body,student) VALUES(?,?,?)",
        title(),
        body(),
        student,
      );
    if (action === "submit")
      return run(
        "INSERT INTO work(task,answer,student) SELECT id,?,? FROM tasks WHERE id=? AND due>=? ON CONFLICT(task,student) DO UPDATE SET answer=excluded.answer WHERE work.score IS NULL",
        body(),
        student,
        id(),
        today(),
      );
  }
  fail(403, "This action is unavailable for your role.");
}

const files = {
  "/": ["index.html", "text/html"],
  "/app.js": ["app.js", "text/javascript"],
  "/style.css": ["style.css", "text/css"],
  "/campus.webp": ["campus.webp", "image/webp"],
};
const server = createServer(async (req, res) => {
  const send = (data, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  try {
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    res.setHeader("Cache-Control", "no-store");
    if (!/^127\.0\.0\.1:\d+$|^localhost:\d+$/.test(req.headers.host))
      fail(403, "Local demo only.");
    if (Object.hasOwn(files, req.url) && req.method === "GET") {
      const [name, type] = files[req.url];
      res.setHeader("Content-Type", type);
      return res.end(
        readFileSync(new URL("./public/" + name, import.meta.url)),
      );
    }
    const token = req.headers.cookie?.match(/(?:^|; )campus=([a-f0-9]+)/)?.[1];
    const session = sessions.get(token);
    const role = session?.expires > Date.now() ? session.role : null;
    if (req.url === "/api/state" && req.method === "GET")
      return send(state(role, session?.student));
    if (!req.url.startsWith("/api/") || req.method !== "POST")
      fail(404, "Unknown route");
    if (
      req.headers.origin !== "http://" + req.headers.host ||
      req.headers["content-type"] !== "application/json"
    )
      fail(403, "Invalid request");
    let raw = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 30000) fail(413, "Request too large");
    }
    const input = JSON.parse(raw);
    const action = req.url.slice(5);
    if (action === "demo" || action === "logout") {
      const next = action === "demo" ? input?.role : null;
      if (
        action === "demo" &&
        (typeof next !== "string" || !Object.hasOwn(roles, next))
      )
        fail(400, "Unknown role");
      const student = next ? (input.student ?? 0) : 0;
      if (!Number.isInteger(student) || !roster[student])
        fail(400, "Invalid student");
      sessions.delete(token);
      const key = randomBytes(32).toString("hex");
      if (next)
        sessions.set(key, {
          role: next,
          student,
          expires: Date.now() + 28800000,
        });
      res.setHeader(
        "Set-Cookie",
        "campus=" +
          key +
          "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
          (next ? 28800 : 0),
      );
      return send(state(next, student));
    }
    if (input?.context && input.context !== role + ":" + session?.student)
      fail(409, "Workspace changed. Refresh before saving.");
    const result = change(action, role, input, session?.student);
    if (!result.changes)
      fail(
        409,
        "Already recorded, closed or outside the allowed balance. Refresh and check your entry.",
      );
    send(state(role, session?.student));
  } catch (e) {
    if (!e.status && !(e instanceof SyntaxError)) console.error(e);
    send(
      { error: e.status ? e.message : "Unable to process request." },
      e.status || 400,
    );
  }
});
server.listen(Number(process.env.PORT || 3000), "127.0.0.1", () =>
  console.log("CampusHub ready at http://127.0.0.1:" + server.address().port),
);
