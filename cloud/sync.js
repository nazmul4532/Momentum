// Bootstrap before rendering. Never replace an unavailable record with defaults.
async function storeData(kind, data = {}) {
  const res = await fetch(kind === "support" ? "/beta/support" : "/beta/store", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Momentum-Account": accountCode,
    },
    body: JSON.stringify({ kind, ...data }),
    redirect: "manual",
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw Object.assign(
      Error(body.error || "Cannot load your cloud data. Try again."),
      { status: res.status },
    );
  }
  return res.json();
}
const tabPages = new Map();
let synced = false;
async function memberRecord(kind, data = {}) {
  if (synced) return storeData(kind, data);
  if (kind === "journal") return { revision: 0 };
  const { day, body, op } = data;
  if (op === "delete") tabPages.delete(day);
  if (op === "write") {
    const previous = tabPages.get(day) || [];
    const keep = data.checkpoint === false || previous[0] === body ? previous.slice(1) : previous;
    tabPages.set(day, [body, ...keep.slice(0, 5)]);
  }
  return {
    body: tabPages.get(day)?.[0] || "",
    history: tabPages.get(day)?.slice(1) || [],
    version: tabPages.has(day) ? 1 : "",
    days: [...tabPages.keys()].sort().reverse(),
  };
}
async function chooseStorage() {
  const gate = document.getElementById("gate");
  const initial = await storeData("journal");
  Object.assign(identity, initial);
  if (initial.state) {
    synced = true;
    return;
  }
  gate.innerHTML = `<section class="login"><img src="/buddy.svg" alt=""><div class="eyebrow">Momentum · Cloud</div><h1>Keep your progress?</h1>
 <p>Sync workouts, weight, settings and journals across devices. Momentum encrypts them before storage on Cloudflare.</p>
 <p>Optional AI uses your message, recent questions, last reply, buddy name, training preferences and enabled context. Journal entries stay private.</p>
 <button class="primary" id="saveCloud">Sync my progress</button>
 <button class="secondary" id="tabOnly">Use this tab only</button>
 <small>Reloading clears tab-only data. Personal stays separate.</small></section>`;
  synced = await new Promise((resolve) => {
    document.getElementById("saveCloud").onclick = () => resolve(true);
    document.getElementById("tabOnly").onclick = () => resolve(false);
  });
}
async function enableStorage() {
  if (synced || !confirm("Save workouts, weight, settings and saved journal entries to your cloud account? Momentum encrypts these records before storage.")) return;
  const panel = el("accountPanel");
  panel.textContent = "Saving progress…";
  panel.oncancel = e => e.preventDefault();
  panel.showModal();
  try {
    if (!(await flush())) return;
    const initial = await storeData("journal");
    if (initial.state) throw Error("Another device has saved progress. Export this tab before reloading.");
    for (const [day, [body, ...importHistory]] of tabPages) {
      const page = await storeData("diary", { day });
      if (page.body === body) continue;
      if (page.version) throw Error("A different entry exists for " + day + ". Copy your entry before reloading.");
      await storeData("diary", { day, body, importHistory, version: "", op: "write" });
    }
    const saved = await storeData("journal", { revision: 0, state });
    revision = saved.revision;
    synced = true;
    tabPages.clear();
    el("cloudNotice").hidden = true;
    saveStatus("Synced");
    notify("Progress synced");
  } catch (error) {
    notify(error.message || "Keep this tab open and retry.");
  } finally {
    panel.oncancel = null;
    panel.close();
  }
}
await chooseStorage();

async function openSupport() {
  const panel = document.createElement("dialog");
  panel.id = "supportPanel";
  panel.setAttribute("aria-labelledby","contactTitle");
  panel.innerHTML = `<div class="habitLine modal-head"><h2 id="contactTitle">Contact us</h2>
    <button type="button" class="close" aria-label="Close contact form">×</button></div>
    <div class="thread"></div><p role="status">Loading…</p>`;
  document.body.append(panel);
  panel.querySelector("button").onclick = () => panel.close();
  panel.onclose = () => panel.remove();
  panel.showModal();
  const thread = panel.querySelector(".thread"), status = panel.querySelector("[role=status]");
  const request = data => storeData("support",data);
  function show(ticket) {
    status.textContent = "";
    thread.innerHTML = ticket ? `<h3>${esc(ticket.topic)}</h3><p>${esc(ticket.message)}</p>
      ${ticket.answer ? "<h3>Admin reply</h3><p>"+esc(ticket.answer)+"</p>" : "<strong>Sent. Check back here for a reply.</strong>"}` : "";
    if (ticket && !ticket.answer) return;
    thread.insertAdjacentHTML("beforeend",`<form>
      <label>Topic<select name="topic"><option>General</option><option>Technical issue</option>
        <option>Privacy</option><option>Delete my account</option></select></label>
      <label>Message<textarea name="message" rows="5" maxlength="1000" required placeholder="How can we help?"></textarea></label>
      <small>Admin sees your verified email. Leave out passwords and sensitive details. Replies appear here.
      Saved for 30 days after the last update, even in tab-only mode.</small>
      <button type="submit">${ticket?"Replace thread with new request":"Send request"}</button></form>`);
    const form = thread.querySelector("form");
    form.onsubmit = async e => {
      e.preventDefault();
      const button = form.querySelector("button");
      if(button.disabled) return;
      button.disabled = true;
      status.textContent = "Sending…";
      try {
        const data = Object.fromEntries(new FormData(form));
        show((await request({...data,op:"send",version:ticket?.version})).ticket);
      } catch (error) {
        status.textContent = error.message;
        button.disabled = false;
      }
    };
  }
  try { show((await request({op:"read"})).ticket); }
  catch (error) { status.textContent = error.message; }
}
