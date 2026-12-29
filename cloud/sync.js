// Bootstrap before rendering. Never replace an unavailable record with defaults.
async function storeData(kind, data = {}) {
  const res = await fetch("/beta/store", {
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
 <p>Sync workouts, weight, preferences and journal entries across your devices. Momentum encrypts these records before storing them on Cloudflare.</p>
 <p>Journal entries stay out of AI prompts. Cloudflare AI receives your request, recent questions and the last AI reply, buddy name, training preferences and enabled context. You can turn AI off.</p>
 <button class="primary" id="saveCloud">Sync my progress</button>
 <button class="secondary" id="tabOnly">Use this tab only</button>
 <small>Tab-only progress disappears on reload. Your Personal account stays separate.</small></section>`;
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
