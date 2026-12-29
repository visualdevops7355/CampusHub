const app = document.querySelector("#app");
const dialog = document.querySelector("dialog");
const content = document.querySelector("#content");
const toast = document.querySelector("[role=status]");
let data, timer;
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const money = (n) => "₹" + n.toLocaleString("en-IN");
const date = (s) =>
  new Date(s + "T12:00:00").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const icons = {
  moon: "M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z",
  sun: "M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  bars: "M5 20v-6m7 6V4m7 16V9",
  menu: "M3 6h18M3 12h18M3 18h18",
  out: "M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5",

  cap: "M2 9l10-5 10 5-10 5z M6 11v6q6 5 12 0v-6 M22 9v7",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  book: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14",
  calendar: "M3 6h18v15H3z M7 3v6m10-6v6M3 11h18M8 15h2m4 0h2",
  file: "M5 2h9l5 5v15H5z M14 2v6h5M8 12h8m-8 4h6",
  people:
    "M16 21v-2a6 6 0 0 0-12 0v2M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4q5 3 0 7m1 3q4 1 4 6",
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  bell: "M3 18h18l-2-3V9A7 7 0 0 0 5 9v6zM10 21h4",
  check: "M4 12l5 5L20 6",
  fee: "M3 6h18v13H3zM3 10h18M7 15h4",
  help: "M3 4h18v13H9l-6 4z M8 10h8",
};
const icon = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[k]}"/></svg>`;
const arrow = icon("arrow");
const logo = `<a class="logo" href="#home" aria-label="CampusHub home">${icon("cap")}<span>Campus<b>Hub</b></span></a>`;
const programmes = [
  [
    "Computer Applications",
    "3 years",
    "Build web applications, learn algorithms and design relational databases.",
    "Class XII with Mathematics",
    "32,000",
  ],
  [
    "Business Administration",
    "3 years",
    "Explore strategy, marketing and entrepreneurship through live business cases.",
    "Class XII in any stream",
    "30,000",
  ],
  [
    "Commerce",
    "3 years",
    "Study accounting, taxation and finance through practical projects.",
    "Class XII in any stream",
    "24,000",
  ],
  [
    "Computer Applications",
    "2 years",
    "Specialise in distributed systems, machine learning and software engineering.",
    "Bachelor’s degree with Mathematics",
    "45,000",
  ],
];
const services = [
  ["book", "Programmes", "programmes"],
  ["file", "Admissions", "apply"],
  ["calendar", "Academic calendar", "calendar"],
  ["people", "Campus life", "life"],
];
const events = [
  ["08 Jan", "Admit card collection", "Academic office · 9 AM"],
  ["10 Jan", "Semester III exams begin", "Examination block · 10 AM"],
  ["18 Jan", "Innovation week", "Incubation centre · 10 AM"],
  ["29 Jan", "Placement workshop", "Seminar hall · 2 PM"],
];
const calendar = () =>
  events
    .map(
      ([day, title, loc]) =>
        `<article class="row"><strong>${day}</strong><div><b>${title}</b><small>${loc}</small></div></article>`,
    )
    .join("");
const notices = () =>
  data.notices
    .map(
      (n) =>
        `<article class="notice"><label>${esc(n.category)}</label><h3>${esc(n.title)}</h3><p>${esc(n.body)}</p></article>`,
    )
    .join("");
const tools = () =>
  `<button class="circle search" data-find aria-label="Search campus">${icon("search")}</button><button class="circle" data-theme aria-label="Switch colour theme">${icon(document.documentElement.classList.contains("dark") ? "sun" : "moon")}</button>`;
const theme = document.documentElement.classList;
try {
  theme.toggle("dark", localStorage.getItem("campushub.theme") === "dark");
} catch {}
function home() {
  return `<header>
  <nav class="wrap">${logo}<div class="links"><a href="#home">Home</a><a href="#programmes">Academics</a><button data-open="apply">Admissions</button><a href="#updates">Notices</a><a href="#life">Campus life</a><button class="mobile-tool" data-find>Search campus</button><button class="mobile-tool" data-mode>Switch theme</button></div>
  <div class="controls">${tools()}<button class="primary" data-open="portal">Campus portal ${arrow}</button><button class="circle hamburger" data-menu aria-label="Navigation" aria-expanded="false">${icon("menu")}</button></div></nav></header>
  <main><section class="hero"><div class="wrap">
  <span class="eyebrow">Admissions open &nbsp; / &nbsp; 2027–28</span>
  <h1>Find your place<br>at <em>Northfield.</em></h1>
  <p>Discover four degree programmes and a vibrant student community in New Delhi.</p>
  <div class="actions"><button class="gold" data-open="apply">Apply now ${arrow}</button><a class="ghost" href="#programmes">Explore programmes</a></div>
  <a class="feature" href="#calendar"><span><b>18</b>JAN</span><div><small>Campus spotlight</small>Innovation week</div>${arrow}</a>
  </div></section>
  <div class="wrap shortcuts">${services.map(([k, title, id]) => `<a ${id === "apply" ? 'data-open="apply" href="#apply"' : 'href="#' + id + '"'}>${icon(k)}${title}${arrow}</a>`).join("")}</div>
  <div class="wrap"><section class="split space" id="updates"><div><label>Notice board</label><h2>Latest updates</h2>${notices()}</div><div id="calendar"><label>January 2027</label><h2>Academic calendar</h2><button class="line export" data-calendar>Download calendar ↓</button>${calendar()}</div></section>
  <section class="space" id="programmes"><label>Academics</label><h2>Choose your programme</h2><div class="cards">${programmes.map(([name, length, desc, req, cost], i) => `<article><label>${length}</label><h2>${data.programmes[i]}</h2><b>${name}</b><p>${desc}</p><details><summary>Eligibility & fees</summary><p>${req} · ₹${cost} per semester</p></details><button class="line" data-open="apply" data-index="${i}">Apply ${arrow}</button></article>`).join("")}</div></section>
  <section class="space" id="life"><label>Beyond the classroom</label><h2>Campus life</h2><div class="cards">${[
    [
      "Coding society",
      "Friday hack sessions in Lab 2, 3–5 PM. Bring a laptop or pair up.",
    ],
    [
      "Central library",
      "Study rooms and lending desk open Monday–Saturday, 8 AM–6 PM.",
    ],
    ["Career centre", "Book a CV review in Room 104 on Wednesdays, 2–4 PM."],
    [
      "Student support",
      "Visit the help desk in Block A or raise a request in the student portal.",
    ],
  ]
    .map(([a, b]) => `<article><h3>${a}</h3><p>${b}</p></article>`)
    .join("")}</div></section></div></main>
  <footer><div class="wrap">Northfield College · Fictional campus for demonstration only. Use sample data.</div></footer>`;
}
const input = (key, label, type = "text", attrs = "") =>
  `<label>${label}<input required name="${key}" type="${type}" maxlength="100" ${attrs}></label>`;
const select = (key, options, current) =>
  `<label>${key}<select name="${key}">${options.map((v) => `<option ${v === current ? "selected" : ""}>${v}</option>`).join("")}</select></label>`;
const text = (label, value = "") =>
  `<label>${label}<textarea required maxlength="4000" name="body">${esc(value)}</textarea></label>`;
const form = (action, fields, button, id = "") =>
  `<form data-action="${action}"><input type="hidden" name="id" value="${id}">${fields}<button class="primary">${button}</button><small role="alert"></small></form>`;
function openModal(kind, index) {
  if (data.institution && (data.register || data.choose)) return;
  if (data.institution && kind === "portal") {
    if (!data.staff) return;
    content.innerHTML = recordForm();
    dialog.showModal();
    return;
  }
  if (kind === "portal" && data.protectedLab) {
    if (
      data.role &&
      !document.querySelector(".workspace") &&
      !Object.hasOwn(pages, location.hash.slice(1))
    ) {
      location.hash = "Overview";
      return;
    }
    content.innerHTML = `<label>CampusHub / Local lab</label><h2>Sign in</h2><p>Use the temporary credentials displayed in your local terminal. Student accounts always open their assigned record.</p>${form("login", input("username", "Account", "text", 'autocomplete="username"') + input("password", "Password", "password", 'autocomplete="current-password"') + '<label>Faculty or admin record<select name="student"><option value="0">BCA 203</option><option value="1">BCA 204</option><option value="2">BCA 205</option></select></label>', "Sign in")}`;
    dialog.showModal();
    return;
  }
  if (kind === "find") {
    content.innerHTML = `<h2>Search campus</h2><input type="search" aria-label="Search campus" placeholder="Try fees, BCA or exams…" id="query"><div id="hits"></div>`;
    dialog.showModal();
    const q = document.querySelector("#query");
    q.oninput = () => {
      const options = [
        ...(menus[data.role] || []).map((x) => [x, x]),
        ...services.map(([, title, id]) => [title, id]),
        ...data.programmes.map((v, i) => [
          v + " · " + programmes[i][0],
          "programmes",
        ]),
        ...data.notices.map((n) => [n.title, data.institution ? "Notices" : "updates", n.body]),
        ...((data.role && data.tasks) || []).map((t) => [
          t.title,
          "Assignments",
          t.subject,
        ]),
        ...((data.role && data.resources) || []).map((r) => [
          r.title,
          "Resources",
          r.subject,
        ]),
      ];
      document.querySelector("#hits").innerHTML =
        options
          .filter(([,id]) => !data.institution || workspaceMenu().includes(id))
          .filter(([name, id, info]) =>
            (name + " " + (info || ""))
              .toLowerCase()
              .includes(q.value.trim().toLowerCase()),
          )
          .map(
            ([name, id]) =>
              `<a class="hit" href="#${id}">${esc(name)}${arrow}</a>`,
          )
          .join("") || "<p>No matches. Try another keyword.</p>";
    };
    q.oninput();
    q.focus();
    return;
  }
  content.innerHTML =
    kind === "portal"
      ? `<label>CampusHub / ${data.hosted ? "Signed in" : "Local demo"}</label><h2>Choose a workspace</h2><p>${data.hosted ? "Choose an available workspace for your account. Use sample records only." : "Choose a sample student, then explore a role. Demo access is open to all."}</p><label>Student record<select id="student">${data.roster.map((name, i) => (!name ? "" : `<option value="${i}" ${i === data.student ? "selected" : ""}>${name} · BCA ${203 + i}</option>`)).join("")}</select></label>${(data.allowedRoles || ["student", "faculty", "admin"]).map((r, i) => `<button class="role" data-role="${r}">${icon(["cap", "book", "grid"][i])}${r}${arrow}</button>`).join("")}`
      : `<label>Admissions 2027–28</label><h2>Register interest</h2><p>Demo only. Use a fictional name and email. No email will be sent.</p>${form("apply", input("name", "Name") + input("email", "Email", "email") + select("programme", data.programmes, data.programmes[index]), "Submit application")}`;
  dialog.showModal();
}
const pages = {
  Overview: "grid",
  Results: "bars",
  Timetable: "calendar",
  Attendance: "check",
  Assignments: "file",
  Resources: "book",
  Fees: "fee",
  Applications: "people",
  Notices: "bell",
  Helpdesk: "help",
};
const menus = {
  student: [
    "Overview",
    "Timetable",
    "Attendance",
    "Assignments",
    "Results",
    "Resources",
    "Fees",
    "Notices",
    "Helpdesk",
  ],
  faculty: [
    "Overview",
    "Timetable",
    "Attendance",
    "Assignments",
    "Results",
    "Resources",
    "Notices",
  ],
  admin: ["Overview", "Applications", "Fees", "Notices", "Helpdesk"],
};
const panel = (title, html) =>
  `<article><h3>${esc(title)}</h3>${html}</article>`;
const group = (html) => `<div class="panels">${html}</div>`;
const balance = () => (data.fee ?? 32000) - data.ledger.reduce((a, r) => a + r.amount, 0);
const rate = (rows) =>
  !rows.length ? 0 : Math.round((100 * rows.filter((r) => r.present).length) / rows.length);
function view(page) {
  const {
    role,
    subjects,
    tasks,
    roll,
    ledger,
    tickets,
    applications,
    resources,
    today,
  } = data;
  const admin = role === "admin",
    faculty = role === "faculty";
  const subject = () => select("subject", subjects);
  const title = input("title", "Title");
  switch (page) {
    case "Overview": {
      if (data.institution && admin) return group(
        panel("Outstanding fees", `<h2>${money(balance())}</h2><a class="line" href="#Fees">View statement →</a>`) +
        panel("Helpdesk", `<h2>${tickets.filter(t=>!t.reply).length} open</h2><a class="line" href="#Helpdesk">Review tickets →</a>`) +
        panel("Notices", notices())
      );
      const metrics = admin
        ? [
            [applications.length, "Applications"],
            [tickets.filter((t) => !t.reply).length, "Open requests"],
            [money(balance()), "Outstanding"],
          ]
        : [
            [rate(roll) + "%", "Attendance"],
            [
              tasks.filter((t) =>
                faculty
                  ? t.answer && t.score == null
                  : !t.answer && t.due >= today,
              ).length,
              faculty ? "To grade" : "To submit",
            ],
            [resources.length, "Resources"],
          ];
      const links = admin
        ? ["Applications", "Helpdesk", "Fees"]
        : ["Attendance", "Assignments", "Resources"];
      const percentages = admin
        ? [
            applications.length
              ? (100 *
                  applications.filter((a) => a.status !== "Pending").length) /
                applications.length
              : 0,
            tickets.length
              ? (100 * tickets.filter((t) => !t.reply).length) / tickets.length
              : 0,
            (100 * balance()) / 32000,
          ]
        : [rate(roll), (100 * metrics[1][0]) / Math.max(1, tasks.length), null];
      const shortcuts = metrics
        .map(
          ([n, t], i) =>
            `<a class="metric" href="#${links[i]}"><div><small>${t}</small><strong>${n}</strong></div><div class="dial">${percentages[i] === null ? "" : `<svg class="ring" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" pathLength="100" stroke-dasharray="${percentages[i]} 100"/></svg>`}${icon(pages[links[i]])}</div></a>`,
        )
        .join("");
      const summary = admin
        ? panel(
            "Admissions by programme",
            data.programmes
              .map(
                (p) =>
                  `<div class="summary"><b>${p}</b><progress value="${applications.filter((x) => x.programme === p).length}" max="${applications.length || 1}"></progress>${applications.filter((x) => x.programme === p).length}</div>`,
              )
              .join("") +
              '<a class="line" href="#Applications">Review applications →</a>',
          )
        : panel(
            "Attendance by subject",
            subjects
              .map((s) => {
                const n = rate(roll.filter((r) => r.subject === s));
                return `<div class="summary"><b>${s}</b><progress max="100" value="${n}" aria-label="${s}"></progress>${n}%</div>`;
              })
              .join("") +
              '<a class="line" href="#Attendance">View class history →</a>',
          );
      const queue = admin
        ? tickets
            .filter((t) => !t.reply)
            .map((t) => [t.title, "Open request", "Helpdesk"])
        : tasks
            .filter((t) =>
              faculty
                ? t.answer && t.score == null
                : !t.answer && t.due >= today,
            )
            .map((t) => [
              t.title,
              faculty ? "Ready to grade" : "Due " + date(t.due),
              "Assignments",
            ]);
      return `${data.canExport && admin ? '<button class="line" data-backup>Download campus backup</button>' : ""}${admin && data.mailEnabled ? '<button class="line" data-notify>Email me a summary</button>' : ""}<div class="metrics">${shortcuts}</div><section class="split">${summary}${panel(admin ? "Open tickets" : faculty ? "Grading queue" : "Upcoming assignments", queue.map(([title, sub, page]) => `<a class="hit" href="#${page}"><div>${esc(title)}<small>${sub}</small></div>${arrow}</a>`).join("") || "<p>You're all caught up.</p>")}${panel("Latest notices", notices())}${data.institution ? "" : panel("January 2027", calendar())}</section>`;
    }
    case "Results": {
      const graded = tasks.filter((t) => t.score != null);
      return group(
        panel(
          "Assignment average",
          `<h2>${graded.length ? (graded.reduce((a, b) => a + b.score, 0) / graded.length).toFixed(1) + "%" : "Awaiting grades"}</h2><p>${graded.length} of ${tasks.length} assignments graded</p><button data-print class="line">Print results</button>`,
        ) +
          tasks
            .map((t) =>
              panel(
                t.title,
                `<small>${t.subject}</small><p>${t.score != null ? t.score + "/100" : t.answer ? "Under review" : "No submission"}</p>${t.score != null ? `<progress value="${t.score}" max="100"></progress>` : ""}`,
              ),
            )
            .join(""),
      );
    }
    case "Timetable":
      return group(
        ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
          .map((day, i) =>
            panel(
              day,
              ["09:00", "10:15", "11:30"]
                .map(
                  (time, j) =>
                    `<div class="row"><strong>${time}</strong>${subjects[(i + j) % 4]} · Room ${201 + j}</div>`,
                )
                .join(""),
            ),
          )
          .join(""),
      );
    case "Attendance":
      return group(
        (faculty
          ? panel(
              "Record or correct attendance",
              form(
                "roll",
                subject() +
                  input(
                    "day",
                    "Date",
                    "date",
                    `value="${today}" max="${today}"`,
                  ) +
                  `<label>Status<select name="present"><option value="1">Present</option><option value="0">Absent</option></select></label>`,
                "Save attendance",
              ),
            )
          : "") +
          subjects
            .map((s) => {
              const rows = roll.filter((r) => r.subject === s),
                n = rows.filter((r) => r.present).length;
              return panel(
                s,
                `<h2>${rate(rows)}%</h2><progress max="${rows.length || 1}" value="${n}"></progress><p>${n} of ${rows.length} classes attended</p><details><summary>Class history</summary>${rows.map((r) => `<p>${date(r.day)} · ${r.present ? "Present" : "Absent"}</p>`).join("")}</details>`,
              );
            })
            .join(""),
      );
    case "Assignments":
      return group(
        (faculty
          ? panel(
              "Create assignment",
              form(
                "task",
                subject() +
                  title +
                  input("due", "Due date", "date", `min="${today}"`) +
                  text("Instructions"),
                "Publish assignment",
              ),
            )
          : "") +
          tasks
            .map((t) =>
              panel(
                t.title,
                `<small>${t.subject} · Due ${date(t.due)}</small><p>${esc(t.details)}</p><b>${t.score != null ? "Result · " + t.score + "/100" : t.answer ? "Submitted" : t.due < today ? "Closed" : "Awaiting submission"}</b>
    ${t.answer ? "<p>" + esc(t.answer) + "</p>" : ""}
    ${faculty ? (t.answer ? form("grade", input("score", "Marks out of 100", "number", 'min="0" max="100"'), "Save marks", t.id) : "") : t.score == null && t.due >= today ? form("submit", text("Your answer", t.answer), t.answer ? "Update answer" : "Submit answer", t.id) : ""}`,
              ),
            )
            .join(""),
      );
    case "Resources":
      return group(
        (faculty
          ? panel(
              "Share study material",
              form(
                "resource",
                subject() + title + text("Study notes or practice questions"),
                "Share resource",
              ),
            )
          : "") +
          resources
            .map((r) =>
              panel(
                r.title,
                `<small>${r.subject}</small><p>${esc(r.body)}</p><button class="line" data-download="${r.id}">Download notes ↓</button>`,
              ),
            )
            .join(""),
      );
    case "Fees":
      return group(
        panel(
          data.institution ? "Tuition · " + money(data.fee) : "Semester III · ₹32,000",
          `<h2>${money(balance())} due</h2><p>${data.institution ? (data.paymentMode === "live" ? "Payments appear here after bank confirmation." : data.paymentMode === "test" ? "Test payments only" : "Online payments disabled") : "Sample fee ledger · No real charges"}</p>${!admin && balance() && data.payments ? `<button class="primary" data-checkout>${data.paymentMode === "live" ? "Pay " + money(balance()) + " via Stripe" : "Pay balance in test mode"}</button>` : ""}${admin && !data.institution && balance() ? form("receipt", input("amount", "Record amount received (₹)", "number", `min="1" max="${balance()}"`), "Add receipt") : ""}`,
        ) +
          panel(
            "Receipt history",
            ledger
              .map(
                (r) =>
                  `<div class="row">#${r.id} · ${date(r.day)} <strong>${money(r.amount)}</strong></div>`,
              )
              .join("") +
              '<button class="line" data-print>Print statement</button>',
          ),
      );
    case "Applications":
      return group(
        applications
          .map((a) =>
            panel(
              a.name,
              `<p>${esc(a.email)} · ${a.programme}</p>${form("review", select("status", ["Pending", "Shortlisted", "Declined"], a.status), "Update status", a.id)}`,
            ),
          )
          .join("") ||
          panel(
            "No applications yet",
            "Use the admissions form on the homepage to try this workflow.",
          ),
      );
    case "Notices":
      return group(
        (admin
          ? panel(
              "Publish a public notice",
              form(
                "notice",
                select("category", [
                  "General",
                  "Admissions",
                  "Exams",
                  "Events",
                ]) +
                  title +
                  text("Announcement"),
                "Publish notice",
              ),
            )
          : "") + notices(),
      );
    case "Helpdesk":
      return group(
        (!admin
          ? panel(
              "New request",
              form(
                "ticket",
                title + text("Describe your issue"),
                "Send request",
              ),
            )
          : "") +
          tickets
            .map((t) =>
              panel(
                t.title,
                `<p>${esc(t.body)}</p><b>${t.reply ? "Resolved" : "Open"}</b><p>${esc(t.reply)}</p>${admin ? form("reply", text("Reply", t.reply), "Resolve request", t.id) : ""}`,
              ),
            )
            .join("") || panel("Inbox clear", "No requests yet."),
      );
  }
}
function workspaceMenu() {
  const items = menus[data.role];
  return data.institution ? items.filter(p => !["Timetable","Applications"].includes(p)) : items;
}
function recordForm() {
  return `<h2>${data.register ? "Activate college account" : "Find a student"}</h2>
    <p>${data.register ? "Enter the ID issued to you by the registrar. Your college sign-in must match the approved email." : "Enter the student’s enrollment ID to open their record."}</p>
    ${form(data.register ? "register" : "select", input("enrollment","College ID"),data.register ? "Activate account" : "Open record")}`;
}
function render() {
  if (dialog.open) dialog.close();
  if (data.institution && (data.register || data.choose)) {
    app.innerHTML = `<main class="wrap"><article>${logo}${recordForm()}<a href="/logout">Sign out</a></article></main>`;
    return;
  }
  const menu = workspaceMenu();
  let page = location.hash.slice(1) || "home";
  if (data.institution && !menu.includes(page)) page = "Overview";
  if (menu?.includes(page)) {
    app.innerHTML = `<div class="workspace"><aside><div class="brandrow">${logo}<button class="circle hamburger" data-menu aria-label="Navigation" aria-expanded="false">${icon("menu")}</button></div><div class="menu">${menu.map((p) => `<a href="#${p}" class="${p === page ? "active" : ""}">${icon(pages[p])}${p}</a>`).join("")}</div><div class="identity"><b>${esc(data.name)}</b><small>${data.role} · ${data.institution ? "College" : data.hosted ? "Online" : data.protectedLab ? "Local lab" : "Demo"}</small></div></aside>
    <main><div class="bar"><label>${data.role} portal</label>${tools()}<button class="switch" data-open="portal" ${data.institution && !data.staff ? "hidden" : ""}>${data.institution ? "Find student" : data.hosted ? "Workspace" : "Switch role"}</button><button class="circle" data-logout aria-label="Sign out" title="Sign out">${icon("out")}</button></div>
    <div class="welcome"><h2>${page === "Overview" ? "Welcome, " + esc(data.name) : page}</h2><p>${data.institution ? esc(data.studentName) + " · " + esc(data.enrollment) : page === "Applications" ? "Admissions 2027–28" : data.roster[data.student] + " · BCA " + (203 + data.student) + " · Semester III"}</p></div>${view(page)}</main></div>`;
    document.querySelector(".active").setAttribute("aria-current", "page");
  } else {
    app.innerHTML = home();
    document.getElementById(page)?.scrollIntoView();
    if (Object.hasOwn(pages, page)) openModal("portal");
  }
  if (!document.getElementById(page)) window.scrollTo(0, 0);
}
async function request(action, values) {
  const headers = {};
  if (data?.institution && data.staff && data.enrollment)
    headers["X-Record"] = data.enrollment;
  const res = await fetch(
    "/api/" + action,
    values
      ? {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(values),
        }
      : { headers },
  );
  const result = await res.json();
  if (!res.ok) {
    if (data?.institution && (res.status === 401 || (res.status === 403 && action === "state"))) {
      dialog.close();
      app.textContent = "Access expired. Sign in again through your college.";
    }
    throw Error(result.error);
  }
  if (action === "notify" || action === "checkout") return result;
  data = result;
}
function notify(message) {
  clearTimeout(timer);
  toast.textContent = message;
  toast.hidden = false;
  timer = setTimeout(() => (toast.hidden = true), 3500);
}
document.addEventListener("click", async (event) => {
  const hit = event.target.closest("a.hit");
  if (hit && dialog.open) {
    dialog.close();
    if (hit.hash === "#apply") {
      event.preventDefault();
      openModal("apply");
      return;
    }
  }
  if (event.target.closest("a,[data-open],[data-mode],[data-find]")) {
    const nav = document.querySelector(".expanded");
    nav?.classList.remove("expanded");
    nav?.querySelector("[data-menu]")?.setAttribute("aria-expanded", "false");
  }
  const button = event.target.closest("button,[data-open]");
  if (!button) return;
  const d = button.dataset;
  if ("theme" in d || "mode" in d) {
    theme.toggle("dark");
    try {
      localStorage.setItem(
        "campushub.theme",
        theme.contains("dark") ? "dark" : "light",
      );
    } catch {}
    document.querySelector("[data-theme]").innerHTML = icon(
      theme.contains("dark") ? "sun" : "moon",
    );
  }
  if ("menu" in d)
    button.setAttribute(
      "aria-expanded",
      button.closest("nav,aside").classList.toggle("expanded"),
    );
  if ("find" in d) openModal("find");
  if ("calendar" in d) {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//CampusHub//Campus//EN",
    ];
    events.forEach(([day, title, loc]) => {
      const stamp = "202701" + day.slice(0, 2);
      lines.push(
        "BEGIN:VEVENT",
        "UID:" + stamp + "@northfield.example",
        "DTSTAMP:20261226T000000Z",
        "DTSTART;VALUE=DATE:" + stamp,
        "SUMMARY:" + title,
        "DESCRIPTION:" + loc,
        "END:VEVENT",
      );
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([[...lines, "END:VCALENDAR", ""].join("\r\n")], {
        type: "text/calendar",
      }),
    );
    link.download = "CampusHub-January.ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  if (button.matches(".close")) dialog.close();
  if (d.open) {
    event.preventDefault();
    openModal(d.open, d.index);
  }
  if ("notify" in d || "checkout" in d) {
    button.disabled = true;
    try {
      const result = await request("notify" in d ? "notify" : "checkout", {
        context: data.role + ":" + data.student,
      });
      if (result.url) window.location.assign(result.url);
      else notify("Email accepted for delivery.");
    } catch (e) {
      notify(e.message);
    } finally {
      button.disabled = false;
    }
  }
  if ("print" in d) window.print();
  if ("backup" in d) window.location.assign("/api/export");
  if (d.download) {
    const r = data.resources.find((r) => r.id === +d.download);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([r.title + "\n" + r.body], { type: "text/plain" }),
    );
    link.download = "notes-" + r.id + ".txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  if (data.institution && "logout" in d) {
    location.replace("/logout");
    return;
  }
  if (d.role || "logout" in d) {
    try {
      await request(d.role ? "demo" : "logout", {
        role: d.role,
        student: Number(document.querySelector("#student")?.value || 0),
      });
      dialog.close();
      if (!d.role && data.hosted) {
        window.open("/signout-with-chatgpt?return_to=%2F", "_top");
        return;
      }
      const target = d.role ? "Overview" : "home";
      if (location.hash === "#" + target) render();
      else location.hash = target;
    } catch (e) {
      dialog.close();
      notify(e.message);
    }
  }
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target,
    button = f.querySelector("button");
  button.disabled = true;
  try {
    const values = Object.fromEntries(new FormData(f));
    if (f.dataset.action !== "apply")
      values.context = data.role + ":" + data.student;
    const pos = window.scrollY;
    await request(f.dataset.action, values);
    dialog.close();
    if (["login","register","select"].includes(f.dataset.action)) {
      content.replaceChildren();
      if (location.hash === "#Overview") render();
      else location.hash = "Overview";
      return;
    }
    render();
    window.scrollTo(0, pos);
    notify(
      f.dataset.action === "apply"
        ? "Demo application received."
        : "Changes saved.",
    );
  } catch (err) {
    f.querySelector("[role=alert]").textContent = err.message;
  } finally {
    button.disabled = false;
  }
});
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !dialog.open) {
    e.preventDefault();
    openModal("find");
  }
  if (e.key === "Escape")
    document.querySelector(".expanded [data-menu]")?.click();
});
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      dialog.close();
  }
});
try {
  await request("state");
  const paid = new URLSearchParams(location.search).get("paid");
  if (paid && data.payments && !data.institution) {
    try {
      await request("confirm", {
        context: data.role + ":" + data.student,
        id: paid,
      });
      history.replaceState(null, "", "/#Fees");
      notify("Test payment verified.");
    } catch (e) {
      notify(e.message);
    }
  }
  window.addEventListener("hashchange", render);
  window.addEventListener("focus", async () => {
    if (dialog.open || document.querySelector("form")) return;
    try {
      const old = JSON.stringify(data);
      await request("state");
      if (old !== JSON.stringify(data)) {
        render();
        notify("Workspace refreshed.");
      }
    } catch {
      notify("Could not refresh. Check the local server.");
    }
  });
  render();
} catch (e) {
  app.textContent = "Unable to open CampusHub. " + e.message;
}
