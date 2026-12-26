import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
test("Password lab disables demo access and pins a learner to their own record", async (t) => {
  const child = spawn(process.execPath, ["server.js", "--protected"], {
    env: { ...process.env, PORT: "0", CAMPUS_DB: ":memory:" },
  });
  t.after(() => child.kill());
  let password, origin;
  for await (const line of createInterface({ input: child.stdout })) {
    if (line.startsWith("student204 ")) password = line.split(" ")[1];
    if (line.startsWith("CampusHub ready")) {
      origin = line.split(" ").at(-1);
      break;
    }
  }
  const post = (path, data) =>
    fetch(origin + "/api/" + path, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(data),
    });
  assert.equal((await post("demo", { role: "admin" })).status, 403);
  assert.equal(
    (await post("login", { username: "student204", password: "invalid" }))
      .status,
    401,
  );
  const res = await post("login", {
    username: "student204",
    password,
    student: 2,
    role: "admin",
  });
  const data = await res.json();
  assert.equal(data.role, "student");
  assert.equal(data.student, 1);
  assert.deepEqual(data.roster, [null, "Riya Sharma", null]);
});
