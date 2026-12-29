"use strict";
const tones = ["Warm", "Playful", "Direct", "Calm"],
  energies = ["Low", "Steady", "High"];
function normalizePersonal(p = {}) {
  const rows = (k) => (Array.isArray(p?.[k]) ? p[k] : []);
  const dates = (obj, test) =>
    Object.fromEntries(
      Object.entries(obj || {}).filter(([k, v]) => validDate(k) && test(v)),
    );
  return {
    history: p?.history !== false,
    weightReports: p?.weightReports === true,
    habitReports: p?.habitReports !== false,
    energyReports: p?.energyReports !== false,
    enabled: p?.enabled === true,
    tone: tones.includes(p?.tone) ? p.tone : "Warm",
    notes: rows("notes")
      .filter((x) => typeof x === "string" && x.trim())
      .slice(0, 12)
      .map((x) => x.slice(0, 160)),
    remind: /^([01]\d|2[0-3]):[0-5]\d$/.test(p?.remind) ? p.remind : "",
    energy: dates(p?.energy, (x) => energies.includes(x)),
    tracks: rows("tracks")
      .filter((x) => typeof x?.name === "string" && x.name.trim())
      .slice(0, 16)
      .map((t) => ({
        name: t.name.slice(0, 64),
        target: clamp(t.target || 0, 0, 365),
        hits: dates(t.hits, (x) => x === true),
      })),
  };
}
function coachPreferences() {
  const p = state.personal;
  return {
    tone: p?.tone || "Warm",
    ...(p?.enabled ? { approvedMemories: p.notes } : {}),
  };
}
function dailyLink() {
  const p = state.personal,
    day = today(),
    tracks = p?.tracks || [];
  return `<button class="checkLink" data-personal="goals"><b>Daily check-in</b><span>${p?.energy[day] || "How’s your energy?"}${tracks.length ? " · " + tracks.filter((t) => t.hits[day]).length + "/" + tracks.length : ""} →</span></button>`;
}
function trackingPanel(p) {
  const day = today();
  return `<h3>Energy today</h3><div class="personalLinks">${energies.map((s) => `<button class="secondary" data-energy="${s}" aria-pressed="${p.energy[day] === s}">${s}</button>`).join("")}</div>
 <h3>Habits & goals</h3>${p.tracks
   .map((t, i) => {
     const count = Object.keys(t.hits).length;
     const weekly = Array.from({ length: 7 }, (_, n) => shift(day, n - 6));
     return `<div class="track"><div><button class="secondary" data-hit="${i}" aria-pressed="${!!t.hits[day]}">${t.hits[day] ? "✓ " : ""}${esc(t.name)}</button><button class="link" data-drop="${i}" aria-label="Delete ${esc(t.name)}">Delete</button></div>
 ${t.target ? `<progress value="${count}" max="${t.target}"></progress><small>${count}/${t.target} days ${count >= t.target ? "· Goal reached!" : ""}</small>` : `<small>Last 7 days · ${weekly.filter((k) => t.hits[k]).length}/7</small>`}
 <div class="weekHits">${weekly.map((k) => `<button aria-pressed="${!!t.hits[k]}" data-hit="${i}" data-on="${k}" aria-label="${formatted(k)}">${formatted(k, { weekday: "narrow" })}</button>`).join("")}</div></div>`;
   })
   .join("")}
 ${p.tracks.length < 16 ? `<form id="newTrack"><label>New habit or goal<input required maxlength="64" name="title" placeholder="Read for 10 minutes"></label><label>Target days<input type="number" min="1" max="365" name="target" placeholder="Blank for ongoing habits"></label><button class="primary">Add tracker</button></form>` : ""}<small>Tap a habit for today or a day to edit. Coach can’t see these logs.</small>`;
}
function buddyPanel(p) {
  return `${reportPreferences(p)}<label>Companion personality<select id="companionTone">${tones.map((t) => `<option ${p.tone === t ? "selected" : ""}>${t}</option>`).join("")}</select></label>
<p>${{ Warm: "Encouraging and friendly.", Playful: "Cat jokes and lighthearted encouragement.", Direct: "Brief answers and practical next steps.", Calm: "Gentle, patient and low pressure." }[p.tone]}</p>
<label class="inlineChoice"><input type="checkbox" id="useNotes" ${p.enabled ? "checked" : ""}>Use saved memories</label>
<small>Coach uses memories you save. Turning this off keeps them for later. Avoid sensitive details.</small>
${p.notes.map((text, i) => `<div class="memoryRow"><span>${esc(text)}</span><button class="link" data-forget="${i}">Forget</button></div>`).join("")}
${p.enabled && p.notes.length < 12 ? `<form id="newMemory"><label>New memory · ${p.notes.length}/12<textarea name="memory" maxlength="160" required placeholder="I prefer short explanations with examples."></textarea></label><button class="primary">Save memory</button></form>` : ""}
<small>Forgetting or disabling memory clears chat and previews. Older backups may retain notes.</small>`;
}
function reminderPanel(p) {
  return `<form id="newReminder"><label>Daily check-in time<input name="time" type="time" value="${p.remind || "19:00"}" required></label><button class="primary">${p.remind ? "Update reminder" : "Enable reminder"}</button></form>
<p>One daily reminder while signed in. Checking in skips it. Background alerts may be delayed.</p>
${p.remind ? `<button id="notifyHere" class="secondary">Allow notifications here</button><button id="scheduleFile" class="secondary">Download calendar reminder</button><small>Import for alerts when your PC is off. Edit or cancel the event in your calendar.</small><button id="stopReminder" class="link">Turn off app reminder</button>` : ""}
<p id="reminderStatus" role="status"></p>`;
}
function openPersonal(page) {
  const p = (state.personal ??= normalizePersonal()),
    d = el("personalPanel");
  d.dataset.page = page;
  d.innerHTML = `<div class="modal-head"><h2 id="personalTitle">My Momentum</h2><button class="close" data-close aria-label="Close">×</button></div><div class="personalLinks">${Object.entries(
    { goals: "Check-in", buddy: "Coach", reminders: "Reminders" },
  )
    .map(
      ([id, title]) =>
        `<button class="secondary" aria-pressed="${page === id}" data-personal="${id}">${title}</button>`,
    )
    .join(
      "",
    )}</div>${{ goals: trackingPanel, buddy: buddyPanel, reminders: reminderPanel }[page](p)}<small id="personalStatus" role="status"></small>`;
  if (!d.open) d.showModal();
}
function clearCompanion() {
  messages = [];
  proposal = null;
  schedule = null;
  pendingStyle = null;
  busy = false;
  requestVersion++;
  el("prompt").value = "";
  stopVoice();
}
async function savePersonal(page) {
  persist();
  openPersonal(page);
  if (view === "today" || el("coachPanel").open) render();
  const feedback = el("personalStatus");
  feedback.textContent = "Saving…";
  feedback.textContent = (await flush())
    ? "Saved on PC"
    : "Unsaved · check connection or reload after resolving a conflict";
}

function calendarFile(time) {
  const now = new Date(),
    start = new Date(now);
  const [hour, minute] = time.split(":").map(Number);
  start.setHours(hour, minute, 0, 0);
  if (start <= now) start.setDate(start.getDate() + 1);
  const stamp = now.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Momentum//Daily check-in//EN",
    "BEGIN:VEVENT",
    "UID:" + crypto.randomUUID() + "@momentum.local",
    "DTSTAMP:" + stamp,
    "DTSTART:" +
      dateKey(start).replaceAll("-", "") +
      "T" +
      time.replace(":", "") +
      "00",
    "DURATION:PT5M",
    "RRULE:FREQ=DAILY",
    "SUMMARY:Momentum check-in",
    "BEGIN:VALARM",
    "TRIGGER:PT0M",
    "ACTION:DISPLAY",
    "DESCRIPTION:Momentum check-in",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
let reminded = "",
  listen = null;
function reminderTick() {
  const p = state.personal,
    day = today();
  if (
    !p?.remind ||
    p.energy[day] ||
    new Date().toTimeString().slice(0, 5) < p.remind ||
    reminded === day ||
    typeof identity === "undefined" ||
    !loginToken ||
    Date.now() >= identity.expires * 1000
  )
    return;
  const allowed =
    window.Notification?.permission === "granted" &&
    sessionStorage.getItem("momentumNotify") === String(identity.expires);
  if (document.hidden && !allowed) return;
  reminded = day;
  el("checkNudge").hidden = false;
  if (allowed && navigator.serviceWorker)
    navigator.serviceWorker.ready
      .then((r) =>
        r.showNotification("Momentum", {
          body: "Ready for today’s check-in?",
          tag: "momentum-day",
          icon: "/app192.png",
        }),
      )
      .catch(() => {
        reminded = "";
      });
}
function stopVoice() {
  const r = listen;
  listen = null;
  r?.abort();
  window.speechSynthesis?.cancel();
  el("dictate").textContent = "🎙 Speak";
  el("readReply").textContent = "Read aloud";
  el("voiceStatus").textContent = "";
}
function dictate() {
  if (listen) return stopVoice();
  stopVoice();
  const Recognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  const hint = el("voiceStatus");
  if (!Recognition || !isSecureContext) {
    hint.textContent = "Use your keyboard mic or open HTTPS in Chrome.";
    return;
  }
  if (
    !confirm(
      "Start one voice message? Your browser may send audio to its speech provider. Review the draft before sending.",
    )
  )
    return;
  const r = (listen = new Recognition());
  r.lang = navigator.language;
  r.continuous = false;
  r.interimResults = false;
  r.onresult = (e) => {
    if (r !== listen) return;
    const field = el("prompt");
    field.value = (field.value + " " + e.results[0][0].transcript)
      .trim()
      .slice(0, 1000);
    field.focus();
    hint.textContent = "Review, then send.";
  };
  r.onerror = () => {
    if (listen === r)
      hint.textContent = "Try your keyboard mic or allow microphone access.";
  };
  r.onend = () => {
    if (listen === r) {
      listen = null;
      el("dictate").textContent = "🎙 Speak";
      if (hint.textContent === "Listening…") hint.textContent = "";
    }
  };
  try {
    r.start();
    el("dictate").textContent = "Stop";
    hint.textContent = "Listening…";
  } catch {
    stopVoice();
    hint.textContent = "Use keyboard dictation.";
  }
}
function readReply() {
  const synth = window.speechSynthesis;
  if (synth?.speaking) return stopVoice();
  stopVoice();
  const m = messages.filter((x) => x.role === "assistant").at(-1);
  const voices = synth?.getVoices().filter((v) => v.localService) || [];
  const voice =
    voices.find((v) => v.lang.startsWith(navigator.language.split("-")[0])) ||
    voices.find((v) => v.lang.startsWith("en"));
  if (!m || !voice) {
    el("voiceStatus").textContent = m
      ? "Install an English device voice."
      : "Send a message first.";
    return;
  }
  const speech = new SpeechSynthesisUtterance(
    [m.text, ...(m.card?.items || [])].join(". ").slice(0, 3500),
  );
  speech.voice = voice;
  speech.lang = voice.lang;
  speech.onend = speech.onerror = () => {
    el("readReply").textContent = "Read aloud";
  };
  el("readReply").textContent = "Stop";
  synth.speak(speech);
}
function speakIfRequested() {
  if (
    el("coachPanel").open &&
    el("autoSpeak").checked &&
    !document.hidden &&
    !listen
  )
    readReply();
}
function setupPersonal() {
  const d = el("personalPanel");
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.personal) {
      openPersonal(b.dataset.personal);
      return;
    }
    if (b.dataset.remember !== undefined && state.personal?.enabled) {
      openPersonal("buddy");
      const f = el("newMemory")?.elements.memory;
      if (f) {
        f.value = messages[+b.dataset.remember].text.slice(0, 160);
        f.focus();
      } else
        el("personalStatus").textContent =
          "Forget a memory first to free space.";
    }
  });
  d.addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.target,
      data = new FormData(form),
      p = state.personal;
    if (
      form.id === "newTrack" &&
      data.get("title").trim() &&
      p.tracks.length < 16
    )
      p.tracks.push({
        name: data.get("title").trim(),
        target: Number(data.get("target")),
        hits: {},
      });
    else if (
      form.id === "newMemory" &&
      p.enabled &&
      data.get("memory").trim() &&
      p.notes.length < 12
    )
      p.notes.push(data.get("memory").trim());
    else if (form.id === "newReminder") {
      p.remind = data.get("time");
      reminded = "";
      el("checkNudge").hidden = true;
    } else return;
    savePersonal(d.dataset.page);
  });
  d.onchange = (e) => {
    const p = state.personal;
    if (
      ["history", "weightReports", "habitReports", "energyReports"].includes(
        e.target.dataset.permission,
      )
    ) {
      p[e.target.dataset.permission] = e.target.checked;
      clearCompanion();
    } else if (e.target.id === "useNotes") {
      if (
        !e.target.checked &&
        !confirm("Pause saved memories and clear this chat and previews?")
      ) {
        e.target.checked = true;
        return;
      }
      p.enabled = e.target.checked;
      if (!p.enabled) clearCompanion();
    } else if (e.target.id === "companionTone") p.tone = e.target.value;
    else return;
    savePersonal("buddy");
  };
  d.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const p = state.personal,
      { energy, hit, on, drop, forget } = b.dataset;
    if (energy) {
      if (p.energy[today()] === energy) delete p.energy[today()];
      else p.energy[today()] = energy;
      el("checkNudge").hidden = true;
    } else if (hit !== undefined) {
      const h = p.tracks[hit].hits,
        k = on || today();
      if (h[k]) delete h[k];
      else h[k] = true;
    } else if (
      drop !== undefined &&
      confirm("Delete this tracker and all its checkmarks?")
    )
      p.tracks.splice(+drop, 1);
    else if (
      forget !== undefined &&
      confirm("Forget this memory and clear the chat and previews?")
    ) {
      p.notes.splice(+forget, 1);
      clearCompanion();
    } else if (b.id === "stopReminder") {
      p.remind = "";
      sessionStorage.removeItem("momentumNotify");
      el("checkNudge").hidden = true;
    } else if (b.id === "scheduleFile") {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([calendarFile(p.remind)], { type: "text/calendar" }),
      );
      a.download = "Momentum-check-in.ics";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      return;
    } else if (b.id === "notifyHere") {
      const status = el("reminderStatus");
      try {
        if (
          !navigator.serviceWorker ||
          !window.Notification ||
          (await Notification.requestPermission()) !== "granted"
        )
          throw Error();
        sessionStorage.setItem("momentumNotify", String(identity.expires));
        status.textContent = "Enabled for this signed-in session.";
      } catch {
        status.textContent =
          "Notifications unavailable. Use HTTPS or the calendar option.";
      }
      return;
    } else return;
    savePersonal(d.dataset.page);
  };
  el("dictate").onclick = dictate;
  el("readReply").onclick = readReply;
  el("coachPanel").addEventListener("close", () => {
    stopVoice();
    el("autoSpeak").checked = false;
  });
  window.speechSynthesis?.getVoices();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopVoice();
    else reminderTick();
  });
  setInterval(reminderTick, 30000);
  setTimeout(reminderTick, 1500);
}
if (typeof window !== "undefined") setupPersonal();
