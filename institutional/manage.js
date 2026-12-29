import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {archive,recover,loadKey} from "./vault.js";
import {connect,enroll,snapshot} from "./store.js";
process.umask(0o077);
const [action,arg,digest]=process.argv.slice(2);
const file=process.env.CAMPUS_DB;
if (!file) throw Error("Set CAMPUS_DB to a private path.");
if (action==="seal" || action==="recover") {
  const key=await loadKey(process.env.CAMPUS_KEY_FILE);
  try {
    if(action==="seal") await archive(file,arg,key);
    else await recover(arg,file,key);
    console.log(action==="seal"?"Encrypted archive verified":"Restored to a new database");
  } finally {key.fill(0);}
} else if (action==="backup") console.log(await snapshot(file,arg));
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
} else throw Error("Expected import, disable, seal, recover, backup or restore");
