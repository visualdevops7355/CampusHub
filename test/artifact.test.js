import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  rmSync,
  cpSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
test("Built site keeps sample data separate from the signed-in portal", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "campushub-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const path of [
    "scripts",
    "public",
    "core.js",
    "server.js",
    "accounts.js",
    "package.json",
    "hosted",
  ])
    cpSync(path, join(cwd, path), { recursive: true });
  const run = (path) => execFileSync(process.execPath, [path], { cwd });
  run("scripts/build-preview.js");
  run("hosted/build.js");
  const { default: app } = await import(
    pathToFileURL(join(cwd, "worker/index.js"))
  );
  const base = "https://example.test";
  const visitor = await app.fetch(new Request(base), {});
  assert.match(await visitor.text(), /demo\.js/);
  const owner = await app.fetch(
    new Request(base, {
      headers: {
        "oai-authenticated-user-id": "sample",
        "oai-authenticated-user-email": "owner@example.test",
      },
    }),
    { PORTAL_OWNER: "owner@example.test" },
  );
  assert.match(await owner.text(), /app\.js/);
  const demo = await app.fetch(new Request(base + "/demo.js"), {});
  const js = await demo.text();
  assert.match(js, /const seed=/);
  assert.doesNotMatch(js, /fetch\(\s*"\/api\//);
  writeFileSync(join(cwd, "demo.js"), js);
  execFileSync(process.execPath, ["--check", "demo.js"], { cwd });
  const image = await app.fetch(new Request(base + "/campus.webp"), {});
  assert.deepEqual(
    Buffer.from(await image.arrayBuffer()),
    readFileSync("public/campus.webp"),
  );
});
