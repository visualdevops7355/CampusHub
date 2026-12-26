import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const files = [
  ["index.html", "text/html; charset=utf-8"],
  ["style.css", "text/css"],
  ["app.js", "text/javascript"],
  ["campus.webp", "image/webp"],
];
const read = (path) => readFileSync(path, "utf8");
const entries = files.map(([name, type]) => [
  name === "index.html" ? "/" : "/" + name,
  [
    type,
    readFileSync("public/" + name, name.endsWith(".webp") ? "base64" : "utf8"),
  ],
]);
const sample = read("CampusHub.html");
const demoScript = sample
  .split('<script type="module">')[1]
  .split("</script>")[0]
  .replace("Local demo", "Public demo")
  .replace("Demo access is open to all.", "Changes stay in this browser.")
  .replace(
    "Use sample data.</div></footer>",
    'Use sample data. &nbsp; <a href="/signin-with-chatgpt?return_to=%2F" target="_top">Staff and owner sign-in</a></div></footer>',
  );
entries.push(["/demo.js", ["text/javascript", demoScript]]);
entries.push([
  "/demo",
  ["text/html", read("public/index.html").replace("/app.js", "/demo.js")],
]);
const core = read("core.js");
const worker = read("hosted/worker.js").replace(/^import .*?;$/gm, "");
mkdirSync("worker", { recursive: true });
writeFileSync(
  "worker/index.js",
  core + "\nconst assets=new Map(" + JSON.stringify(entries) + ");\n" + worker,
);
