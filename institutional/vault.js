// Encrypted archives for the institutional SQLite service only.
import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
import {createReadStream,createWriteStream} from "node:fs";
import {link,mkdtemp,open,readFile,rm,stat} from "node:fs/promises";
import {join,dirname} from "node:path";
import {pipeline} from "node:stream/promises";
import {snapshot} from "./store.js";

const magic=Buffer.from("CAMPUS01");
const headerSize=magic.length+12;
const tagSize=16;

async function privateTemp(parent,fn) {
  const dir=await mkdtemp(join(parent,".campus-"));
  try {return await fn(dir);}
  finally {await rm(dir,{recursive:true,force:true});}
}

async function decrypt(archive,key,file) {
  const handle=await open(archive,"r");
  try {
    const {size}=await handle.stat();
    if(size<=headerSize+tagSize) throw Error("Incomplete archive");
    const header=Buffer.alloc(headerSize);
    const tag=Buffer.alloc(tagSize);
    await handle.read(header,0,headerSize,0);
    await handle.read(tag,0,tagSize,size-tagSize);
    if(!header.subarray(0,magic.length).equals(magic)) throw Error("Unknown archive format");
    const decoder=createDecipheriv("aes-256-gcm",key,header.subarray(magic.length));
    decoder.setAAD(header);
    decoder.setAuthTag(tag);
    await pipeline(handle.createReadStream({start:headerSize,end:size-tagSize-1,autoClose:false}),
      decoder,createWriteStream(file,{flags:"wx",mode:0o600}));
  } finally {await handle.close();}
}

export async function archive(source,destination,key) {
  return privateTemp(dirname(source),async local=>{
    const raw=join(local,"snapshot.sqlite");
    const digest=await snapshot(source,raw);
    return privateTemp(dirname(destination),async remote=>{
      const temp=join(remote,"pending");
      const nonce=randomBytes(12);
      const header=Buffer.concat([magic,nonce]);
      const encoder=createCipheriv("aes-256-gcm",key,nonce);
      encoder.setAAD(header);
      const output=createWriteStream(temp,{flags:"wx",mode:0o600});
      output.write(header);
      await pipeline(createReadStream(raw),encoder,output);
      const file=await open(temp,"a");
      try {await file.writeFile(encoder.getAuthTag());await file.sync();}
      finally {await file.close();}
      const trial=join(local,"trial.sqlite");
      await decrypt(temp,key,trial);
      const {createHash}=await import("node:crypto");
      const hash=createHash("sha256");
      for await(const chunk of createReadStream(trial)) hash.update(chunk);
      if(hash.digest("hex")!==digest) throw Error("Snapshot verification failed");
      await snapshot(trial,join(local,"restored.sqlite"));
      // Publish only a verified archive. link() refuses to overwrite any existing path.
      await link(temp,destination);
      return digest;
    });
  });
}

export async function recover(source,destination,key) {
  return privateTemp(dirname(destination),async dir=>{
    const raw=join(dir,"verified.sqlite");
    await decrypt(source,key,raw);
    const restored=join(dir,"restored.sqlite");
    const digest=await snapshot(raw,restored);
    await link(restored,destination);
    return digest;
  });
}

export async function loadKey(path) {
  if(!path) throw Error("Set CAMPUS_KEY_FILE to a protected 32-byte binary file");
  const info=await stat(path);
  if(!info.isFile() || info.size!==32 || (info.mode & 0o077))
    throw Error("Use a private 32-byte key file");
  return readFile(path);
}
