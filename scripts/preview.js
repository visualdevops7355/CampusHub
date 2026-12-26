// Offline simulator inserted by build-preview.js. All records are sample data.
const storageKey = "campushub.v2.sample";
let model = seed,
  role = null,
  student = 0;
try {
  model = JSON.parse(localStorage.getItem(storageKey)) || seed;
} catch {}
async function request(action, v = {}) {
  const next = (rows) => Math.max(0, ...rows.map((row) => row.id)) + 1;
  if (action === "demo") {
    role = v.role;
    student = v.student;
  }
  if (action === "logout") {
    role = null;
    student = 0;
  }
  const record = model.records[student];
  const id = Number(v.id);
  for (const k of Object.keys(v))
    if (typeof v[k] === "string") {
      v[k] = v[k].trim();
      if (!v[k] && k !== "id") throw Error("Please complete all fields.");
    }
  switch (action) {
    case "apply":
      v.email = v.email.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))
        throw Error("Enter a valid demo email.");
      if (
        model.applications.some(
          (a) => a.email === v.email && a.programme === v.programme,
        )
      )
        throw Error("Application already received.");
      model.applications.unshift({
        ...v,
        id: next(model.applications),
        status: "Pending",
      });
      break;
    case "review":
      model.applications.find((a) => a.id === id).status = v.status;
      break;
    case "notice":
      model.notices.unshift({ ...v, id: next(model.notices) });
      break;
    case "resource":
      model.resources.unshift({ ...v, id: next(model.resources) });
      break;
    case "roll":
      record.roll = record.roll.filter(
        (r) => r.day !== v.day || r.subject !== v.subject,
      );
      record.roll.unshift({ ...v, present: Number(v.present) });
      record.roll.sort((a, b) => b.day.localeCompare(a.day));
      break;
    case "task":
      model.tasks.push({ ...v, id: next(model.tasks), details: v.body });
      model.tasks.sort((a, b) => a.due.localeCompare(b.due));
      break;
    case "submit":
      record.work[id] = { answer: v.body };
      break;
    case "grade":
      record.work[id].score = Number(v.score);
      break;
    case "ticket":
      record.tickets.unshift({ ...v, id: next(record.tickets) });
      break;
    case "reply":
      record.tickets.find((t) => t.id === id).reply = v.body;
      break;
    case "receipt":
      record.ledger.push({
        id: next(record.ledger),
        amount: Number(v.amount),
        day: model.today,
      });
      break;
  }
  if (action !== "state")
    try {
      localStorage.setItem(storageKey, JSON.stringify(model));
    } catch {}
  data = {
    ...model,
    ...record,
    student,
    role,
    name: role === "student" ? model.roster[student] : model.names[role],
    tasks: model.tasks.map((t) => ({ ...t, ...record.work[t.id] })),
  };
}
