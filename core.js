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
const today = (offset = 0) =>
  new Date(Date.now() + 19800000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
export { roles, subjects, roster, programmes, today, fail };
export function portal({ run, all }) {
  async function state(role, student = 0) {
    const data = {
      role,
      name: role === "student" ? roster[student] : roles[role],
      roster,
      student,
      subjects,
      programmes,
      today: today(),
      notices: await all("SELECT * FROM notices ORDER BY id DESC"),
    };
    if (role === "admin")
      data.applications = await all(
        "SELECT * FROM applications ORDER BY id DESC",
      );
    if (role === "student" || role === "admin") {
      data.tickets = await all(
        "SELECT * FROM tickets WHERE student=? ORDER BY id DESC",
        student,
      );
      data.ledger = await all("SELECT * FROM ledger WHERE student=?", student);
    }
    if (role === "student" || role === "faculty") {
      data.tasks = await all(
        "SELECT * FROM tasks LEFT JOIN work ON tasks.id=work.task AND work.student=? ORDER BY due",
        student,
      );
      data.resources = await all("SELECT * FROM resources ORDER BY id DESC");
      data.roll = await all(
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

  return { state, change };
}
