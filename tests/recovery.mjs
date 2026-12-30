// Run with Node 22 from the repository root. No network, live tokens or D1 writes.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {harness} from "../cloud/fixtures.js";
import {digest} from "../cloud/google.js";

const dir=mkdtempSync(join(tmpdir(),"momentum-test-"));
const source=join(dir,"before.db"), target=join(dir,"restored.db");
const key=Buffer.alloc(32,17).toString("base64");
const owner=await digest("synthetic:owner");
const accounts=["owner","runner","retired","paused"];
const codes={};
const date="2026-12-30";
let app;
const opened=new Set();
function open(file){
  app=harness(undefined,file);
  opened.add(app.db);
  Object.assign(app.env,{ADMIN_SUBJECT:owner,DATA_KEY:key});
}
function store(cookie,id,body){
  return app.request("/beta/store",cookie,JSON.stringify(body),
    {"Content-Type":"application/json","X-Momentum-Account":codes[id]});
}
async function manage(cookie,id,op){
  const code=codes[id];
  assert.equal((await app.request("/beta/admin",cookie,
    new URLSearchParams({op,code,confirm:code}).toString())).status,303);
}
try {
  open(source);
  const sessions={};
  for(const id of accounts){
    const sid=sessions[id]=await app.login(id);
    codes[id]=app.db.prepare("SELECT code FROM accounts WHERE subject=?").get(await digest("synthetic:"+id)).code;
    const state={version:1,profile:{name:id},days:{[date]:{note:id}},
      weights:{[date]:62},personal:{tracks:[{name:id}],memories:[id]}};
    assert.equal((await store(sid,id,{kind:"journal",revision:0,state})).status,200);
    const page=await store(sid,id,{kind:"diary",day:date,version:"",op:"write",body:id});
    assert.equal(page.status,200);
    const version=(await page.json()).version;
    assert.equal((await store(sid,id,{kind:"diary",day:date,version,op:"write",body:id+" edited"})).status,200);
  }
  const second=await app.login("paused");
  const removedSession=await app.login("retired");
  const archive=spawnSync(process.env.TEST_PYTHON || "python",["-c",String.raw`
import sys, sqlite3, base64, secrets
from pathlib import Path
from contextlib import closing
from ops import cloud_backup as c
before,after,key=sys.argv[1:]
key=base64.b64decode(key)
with closing(sqlite3.connect(before)) as db:
    db.row_factory=sqlite3.Row
    c.execute=lambda sql: db.execute(sql).fetchall()
    rows=c.read_cloud()
master=secrets.token_bytes(32)
c.publish(rows,Path(after).parent,master,key)
raw=next(Path(after).parent.glob("*.mmc")).read_bytes()
c.recover(c.unseal(raw,master),key,after)
`,source,target,key],{encoding:"utf8"});
  assert.equal(archive.status,0,archive.stderr);
  await manage(sessions.owner,"retired","disable");
  for(const sid of [sessions.retired,removedSession])
    assert.equal((await store(sid,"retired",{kind:"journal"})).status,401);
  await manage(sessions.owner,"retired","delete");
  await manage(sessions.owner,"paused","disable");
  for(const sid of [second,sessions.paused,sessions.retired])
    assert.equal((await store(sid,sid===sessions.retired?"retired":"paused",{kind:"journal"})).status,401);
  const original=app;
  open(target);
  assert.equal(app.db.prepare("SELECT COUNT(*) n FROM sessions").get().n,0);
  assert.equal((await store(sessions.runner,"runner",{kind:"journal"})).status,401);
  // Apply post-snapshot decisions while the restored service is still isolated.
  const admin=await app.login("owner");
  await manage(admin,"paused","disable");
  await manage(admin,"retired","delete");
  const flow=await app.start();
  assert.equal((await app.request(flow.path+"paused",flow.cookie)).status,403);
  const returning=await app.login("retired");
  assert.equal(app.db.prepare("SELECT COUNT(*) n FROM records WHERE account=?").get(codes.retired).n,0);
  assert.equal((await store(returning,"retired",{kind:"journal"})).status,401);
  for(const id of ["owner","runner"]){
    const sid=id==="owner"?admin:await app.login(id);
    const other=id==="owner"?"runner":"owner";
    for(const data of [{kind:"journal"},{kind:"diary",day:date}]){
      assert.equal((await store(sid,other,data)).status,401);
    }
    const {state,revision}=await (await store(sid,id,{kind:"journal"})).json();
    assert.equal(state.days[date].note,id);
    assert.equal(state.personal.tracks[0].name,id);
    assert.equal(state.personal.memories[0],id);
    assert.equal(state.weights[date],62);
    const diary=await (await store(sid,id,{kind:"diary",day:date})).json();
    assert.deepEqual(diary.history,[id]);
    assert.equal(diary.body,id+" edited");
    assert.equal((await store(sid,id,{kind:"diary",day:date,version:diary.version,op:"write",body:"after restore"})).status,200);
    const edit={kind:"journal",state,revision};
    assert.equal((await store(sid,id,edit)).status,200);
    assert.equal((await store(sid,id,edit)).status,409);
  }
  app=original;
  const rollback=await (await store(sessions.runner,"runner",{kind:"diary",day:date})).json();
  assert.equal(rollback.body,"runner edited");
  console.log("PASS: synthetic Cloud cutover, isolation, reconciliation, fresh sign-in, stale edits and rollback");
} finally {
  for(const db of opened) db.close();
  // The OS owns the disposable archive directory. Only test-generated files live here.
  rmSync(dir,{recursive:true,force:true});
}
