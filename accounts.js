// Optional loopback lab. Credentials last only as long as this process.
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { fail, roster } from "./core.js";
export function labAccounts(show) {
  const records = new Map();
  const attempts = [];
  const derive = (value, salt) =>
    scryptSync(value, salt, 32, {
      N: 32768,
      r: 8,
      p: 3,
      maxmem: 64 * 1024 * 1024,
    });
  for (const name of [
    "admin",
    "faculty",
    ...roster.map((_, i) => "student" + (203 + i)),
  ]) {
    const password = randomBytes(18).toString("base64url"),
      salt = randomBytes(16);
    records.set(name, { hash: derive(password, salt), salt });
    show(name, password);
  }
  return ({ username, password, student }) => {
    const now = Date.now();
    while (attempts.length && attempts[0] < now - 60000) attempts.shift();
    if (attempts.length >= 12)
      fail(429, "Wait one minute before trying again.");
    attempts.push(now);
    const account = records.get(username);
    const entry = account || records.get("admin");
    if (
      typeof password !== "string" ||
      password.length > 128 ||
      !timingSafeEqual(derive(password, entry.salt), entry.hash) ||
      !account
    )
      fail(401, "Check account and password.");
    attempts.pop();
    if (username.startsWith("student"))
      return { role: "student", student: Number(username.slice(7)) - 203 };
    return { role: username, student: Number(student) };
  };
}
