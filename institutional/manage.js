import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {connect,enroll,snapshot} from "./store.js";
process.umask(0o077);
const [action,arg,digest]=process.argv.slice(2);
const file=process.env.CAMPUS_DB;
if (!file) throw Error("Set CAMPUS_DB to a private path.");
if (action==="backup") console.log(await snapshot(file,arg));
else if(action==="restore") {
  if (createHash("sha256").update(readFileSync(arg)).digest("hex")!==digest)
    throw Error("Backup digest mismatch");
  console.log(await snapshot(arg,file));
} else if(action==="import" || action==="disable") {
  const db=connect(file);
  if(action==="import") enroll(db,JSON.parse(readFileSync(0,"utf8")));
  else if (!db.prepare("UPDATE people SET active=0 WHERE enrollment=?").run(arg).changes)
    throw Error("No record found");
  db.close();
} else throw Error("Expected import, disable, backup or restore");
