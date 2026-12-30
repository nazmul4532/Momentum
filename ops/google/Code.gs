// Standalone, private Google Apps Script. Never deploy as a web app.
const SOURCE = "https://momentum.nazlab.workers.dev/ops/pickup";
const config = () => PropertiesService.getScriptProperties();
const hashBytes = bytes => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,bytes);
const hex = bytes => bytes.map(b => ("0"+(b&255).toString(16)).slice(-2)).join("");

function pair() {
  const props=config();
  if (!props.getProperty("token"))
    props.setProperty("token", (Utilities.getUuid()+Utilities.getUuid()).replace(/-/g,""));
  // Only the public fingerprint goes to the operator.
  console.log(Utilities.base64EncodeWebSafe(hashBytes(Utilities.newBlob(props.getProperty("token")).getBytes())).replace(/=+$/,""));
}

function install() {
  if (!config().getProperty("token")) throw Error("Run pair first.");
  if (!Session.getEffectiveUser().getEmail()) throw Error("Missing email");
  const state = JSON.parse(read_().getContentText());
  if (!state.version) throw Error("Wait for a staged backup.");
  copy_(state.version);
  notify_("Setup complete. Drive copy verified.");
  if (!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==="check"))
    ScriptApp.newTrigger("check").timeBased().everyMinutes(15).create();
}

function read_(extra={},method="get") {
  const headers={Authorization:"Bearer "+config().getProperty("token"),...extra};
  const response=UrlFetchApp.fetch(SOURCE,{method,headers,followRedirects:false,muteHttpExceptions:true});
  if (![200,204].includes(response.getResponseCode())) throw Error("Pickup unavailable");
  return response;
}

function copy_(version) {
  if (!/^[a-f0-9]{64}$/.test(version)) throw Error("Missing archive");
  const props=config();
  let folder=props.getProperty("folder");
  if (!folder) {
    folder=Drive.Files.create({name:"Momentum Cloud backups",mimeType:"application/vnd.google-apps.folder"}).id;
    props.setProperty("folder",folder);
  }
  const meta=Drive.Files.get(folder,{fields:"shared,trashed"});
  if (meta.shared || meta.trashed) throw Error("Folder is shared or unavailable");
  const files=Drive.Files.list({
    q:"'"+folder+"' in parents and trashed=false and appProperties has { key='momentum' and value='v1' }",
    fields:"files(id,name,shared,createdTime)",orderBy:"createdTime desc",pageSize:100
  }).files || [];
  const name="cloud-"+version+".mmc";
  let file=files.find(f=>f.name===name);
  if (!file) {
    const blob=read_({Accept:"application/octet-stream"}).getBlob();
    if (hex(hashBytes(blob.getBytes()))!==version) throw Error("Checksum failed");
    file=Drive.Files.create({name,parents:[folder],appProperties:{momentum:"v1"}},blob,{fields:"id,shared"});
  }
  if (file.shared || !/^[a-zA-Z0-9_-]+$/.test(file.id)) throw Error("Unsafe destination");
  // Google access tokens are sent only to Google's own API.
  const stored=UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/"+file.id+"?alt=media",
    {headers:{Authorization:"Bearer "+ScriptApp.getOAuthToken()},followRedirects:false});
  if (hex(hashBytes(stored.getContent()))!==version) throw Error("Readback failed");
  for (const old of files.filter(f=>f.id!==file.id && /^cloud-[a-f0-9]{64}\.mmc$/.test(f.name)).slice(2))
    Drive.Files.update({trashed:true},old.id,null,{fields:"id"});
  read_({"X-Verified-Archive":version},"post");
  props.setProperties({verified:version,when:String(Date.now())});
}

function notify_(body) {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(),"Momentum Cloud health",
    body+"\nhttps://momentum.nazlab.workers.dev/beta/admin");
}

function check() {
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const props=config();
    let alerts=[];
    try {
      const info=JSON.parse(read_().getContentText());
      const reasons={host:"GPU host offline",failover:"repeated GPU request failures",security:"repeated access denials",errors:"service failures",slow:"slow AI replies",
        busy:"prolonged host inference",limits:"multiple throttled requests",quota:"AI budget above 80%",
        backup:"snapshot verification overdue or failed",drive:"Drive verification overdue or failed"};
      alerts=info.active.filter(x=>Object.prototype.hasOwnProperty.call(reasons,x)).map(x=>reasons[x]);
      if (!info.latest || Date.now()-info.latest*1000>2100000) alerts.push("scheduler overdue");
      if (info.version!==props.getProperty("verified") || Date.now()-Number(props.getProperty("when"))>=86400000)
        copy_(info.version);
    } catch {
      const count=Number(props.getProperty("failures")||0)+1;
      props.setProperty("failures",String(count));
      if (count<2) return;
      alerts.push("site check or Drive verification failed");
    }
    if (!alerts.includes("site check or Drive verification failed")) props.deleteProperty("failures");
    const current=alerts.sort().join(", ");
    if (current!==(props.getProperty("active")||"")) {
      notify_(current?"Check Momentum · "+current:"All monitored issues resolved");
      props.setProperty("active",current);
    }
  } finally {lock.releaseLock();}
}
