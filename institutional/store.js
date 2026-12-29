import { DatabaseSync, backup } from "node:sqlite";
import { readFileSync, openSync, closeSync, unlinkSync } from "node:fs";
import { createHash } from "node:crypto";
import { fail } from "../core.js";

export function connect(file) {
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL");
  if (!db.prepare("PRAGMA user_version").get().user_version) {
    if (db.prepare("SELECT 1 FROM sqlite_master LIMIT 1").get()) throw Error("Expected empty institutional database");
    db.exec("BEGIN IMMEDIATE");
    for (const name of ["schema", "payments"])
      db.exec(readFileSync(new URL("../hosted/"+name+".sql", import.meta.url), "utf8"));
    db.exec(`
      DROP TABLE sessions;
      DROP TABLE initialized;
      CREATE TABLE people(
        id INTEGER PRIMARY KEY, enrollment TEXT UNIQUE NOT NULL, email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL, role TEXT CHECK(role IN ('student','faculty','admin')) NOT NULL,
        fee INTEGER NOT NULL CHECK(fee BETWEEN 0 AND 999999),
        subject TEXT UNIQUE, active INTEGER NOT NULL DEFAULT 1
      ) STRICT;
      CREATE TABLE orders(
        ref TEXT PRIMARY KEY, student INTEGER NOT NULL REFERENCES people(id),
        amount INTEGER NOT NULL, mode TEXT NOT NULL, created INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending', checkout TEXT UNIQUE
      ) STRICT;
      CREATE UNIQUE INDEX outstanding ON orders(student) WHERE status='pending';
      CREATE INDEX tickets_by_student ON tickets(student,id);
      CREATE INDEX ledger_by_student ON ledger(student);
      CREATE INDEX roll_by_student ON roll(student,day);
      CREATE INDEX work_by_student ON work(student,task);
      PRAGMA user_version=42101;
      COMMIT;`);
  }
  check(db);
  return db;
}
function check(db) {
  if (db.prepare("PRAGMA user_version").get().user_version !== 42101 ||
      db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
      db.prepare("PRAGMA foreign_key_check").get()) throw Error("Invalid institutional database");
}
export function transaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try { const result=fn(); db.exec("COMMIT"); return result; }
  catch(e) { db.exec("ROLLBACK"); throw e; }
}
export function enroll(db, records) {
  if (!Array.isArray(records) || !records.length) throw Error("Expected an array of registrar records");
  const insert=db.prepare("INSERT INTO people(enrollment,email,name,role,fee) VALUES(?,?,?,?,?)");
  transaction(db, ()=>{
    for (const {enrollment,email,name,role,fee} of records) {
      if (typeof enrollment!=="string" || !/^[A-Z0-9_-]{1,40}$/.test(enrollment) ||
          typeof email!=="string" || email.length>254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
          typeof name!=="string" || !name.trim() || name.length>100 ||
          !Number.isSafeInteger(fee) || (role!=="student" && fee!==0)) throw Error("Invalid registrar row");
      insert.run(enrollment,email.toLowerCase(),name.trim(),role,fee);
    }
  });
}
export function identify(db, headers, registration) {
  const sub=headers["x-campus-subject"], email=headers["x-campus-email"]?.toLowerCase();
  if (!sub || !email || headers["x-campus-verified"]!=="true") fail(401,"College sign-in required.");
  const person=db.prepare("SELECT * FROM people WHERE email=? AND active=1").get(email);
  if (!person || (person.subject && person.subject!==sub)) fail(403,"Contact the registrar.");
  if (!person.subject && registration) {
    if (registration!==person.enrollment) fail(403,"Contact the registrar.");
    transaction(db,()=>{
      if (!db.prepare("UPDATE OR IGNORE people SET subject=? WHERE id=? AND subject IS NULL AND active=1").run(sub,person.id).changes)
        fail(409,"Registration unavailable.");
      db.prepare("INSERT INTO activity(actor,action) VALUES(?, 'register')").run(String(person.id));
    });
    person.subject=sub;
  }
  return person;
}
export async function snapshot(source,destination) {
  const original=new DatabaseSync(source,{readOnly:true});
  try {
    check(original);
    closeSync(openSync(destination,"wx",0o600));
    try {
      await backup(original,destination);
      const restored=new DatabaseSync(destination,{readOnly:true});
      try { check(restored); } finally { restored.close(); }
      return createHash("sha256").update(readFileSync(destination)).digest("hex");
    } catch(e) { unlinkSync(destination); throw e; }
  } finally { original.close(); }
}
