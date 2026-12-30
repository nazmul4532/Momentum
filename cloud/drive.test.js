// Offline Apps Script drill. No Google credentials, Drive files or real messages.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {createHash} from "node:crypto";

test("Drive verifies before rotation, alerts once on missed copies and recovers",()=>{
  const files=[],sent=[],verified=[],properties=new Map([["folder","private"],["token","fixture"]]);
  const props={
    getProperty:k=>properties.get(k),setProperty:(k,v)=>properties.set(k,v),
    deleteProperty:k=>properties.delete(k),setProperties:obj=>Object.entries(obj).forEach(([k,v])=>properties.set(k,v))
  };
  let bytes,version,corrupt=false,shared=false;
  const hash=b=>createHash("sha256").update(b).digest();
  const next=i=>{bytes=Buffer.from("fixture "+i); version=hash(bytes).toString("hex")};
  const context={
    PropertiesService:{getScriptProperties:()=>props},
    Utilities:{DigestAlgorithm:{SHA_256:"sha256"},computeDigest:(_,b)=>Array.from(hash(b))},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    Session:{getEffectiveUser:()=>({getEmail:()=>"test@example.org"})},
    MailApp:{sendEmail:(_,subject,msg)=>sent.push(msg)},
    ScriptApp:{getOAuthToken:()=>"fixture-google"},
    Drive:{Files:{
      get:()=>({shared}),list:()=>({files}),
      create:({name},blob)=>{
        const file={name,id:version,bytes:blob.getBytes()};
        files.unshift(file);
        return file;
      },
      update:({trashed},id)=>{
        assert.equal(trashed,true);
        files.splice(files.findIndex(f=>f.id===id),1);
      }
    }},
    UrlFetchApp:{fetch:(url,{headers,method,followRedirects})=>{
      assert.equal(followRedirects,false);
      if(url.startsWith("https://www.googleapis.com/drive/v3/files/")){
        assert.equal(headers.Authorization,"Bearer fixture-google");
        return {getContent:()=>corrupt?Buffer.from("bad"):files.find(f=>url.includes(f.id)).bytes};
      }
      assert.equal(url,"https://momentum.nazlab.workers.dev/ops/pickup");
      assert.equal(headers.Authorization,"Bearer fixture");
      if(method==="post") verified.push(headers["X-Verified-Archive"]);
      return {getResponseCode:()=>200,getBlob:()=>({getBytes:()=>bytes}),
        getContentText:()=>JSON.stringify({version,active:[],latest:Date.now()/1000})};
    }}
  };
  runInNewContext(readFileSync(new URL("../ops/google/Code.gs",import.meta.url),"utf8"),context);
  for(let i=1;i<=3;i++){next(i);context.check()}
  assert.equal(verified.length,3);
  next(4);
  corrupt=true;
  context.check();
  assert.equal(sent.length,0);
  context.check();
  context.check();
  assert.equal(files.length,4);
  assert.equal(verified.length,3);
  assert.equal(sent.length,1);
  assert.match(sent[0],/verification failed/);
  corrupt=false;
  context.check();
  assert.equal(files.length,3);
  assert.equal(verified.at(-1),version);
  assert.match(sent[1],/resolved/i);
  shared=true;
  next(5);
  context.check();
  assert.equal(files.length,3);
  assert.equal(verified.length,4);
});
