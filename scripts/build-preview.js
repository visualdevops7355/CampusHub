import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync, writeFileSync } from "node:fs";
const server = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, CAMPUS_DB: ":memory:", PORT: "0" },
});
try {
  const [line] = await once(server.stdout, "data");
  const origin = line.toString().trim().split(" ").at(-1);
  async function get(role, student = 0) {
    const res = await fetch(origin + "/api/demo", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ role, student }),
    });
    return res.json();
  }
  const a = await get("admin"),
    f = await get("faculty");
  const records = await Promise.all(
    a.roster.map(async (_, i) => {
      const { roll, ledger, tickets } = await get("student", i);
      return { roll, ledger, tickets, work: {} };
    }),
  );
  const seed = {
    ...a,
    ...f,
    records,
    names: { admin: a.name, faculty: f.name },
  };
  const read = (path) => readFileSync(path, "utf8");
  const js = read("public/app.js");
  const preview =
    js.slice(0, js.indexOf("async function request")) +
    "const seed=" +
    JSON.stringify(seed) +
    ";\n" +
    read("scripts/preview.js") +
    js.slice(js.indexOf("function notify"));
  const image =
    "data:image/webp;base64," +
    readFileSync("public/campus.webp").toString("base64");
  const css = read("public/style.css").replaceAll(
    "/campus.webp",
    '"' + image + '"',
  );
  const html = read("public/index.html")
    .replace(
      '<link rel="stylesheet" href="/style.css" />',
      () => "<style>" + css + "</style>",
    )
    .replace('<script type="module" src="/app.js"></script>', "")
    .replace(
      "</body>",
      () => '<script type="module">' + preview + "</script></body>",
    );
  writeFileSync(process.argv[2] || "CampusHub.html", html);
} finally {
  server.kill();
}
