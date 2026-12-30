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
    privacyReviewed: p?.privacyReviewed === true,
    chatContext: p?.chatContext === true,
    topics:
      Array.isArray(p?.topics) &&
      p.topics.some((k) => ["check", "habit", "training", "recap"].includes(k))
        ? ["check", "training", "habit", "recap"].filter((k) =>
            p.topics.includes(k),
          )
        : ["check"],
    history: p?.history !== false,
    hideWeight: p?.hideWeight === true,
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
    weekStart: p?.weekStart === "Sunday" ? "Sunday" : "Monday",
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
function dailyEntries(p, day) {
  const journal = '<button class="checkLink" data-write-today><b>Journal</b><span>Write entry</span></button>';
  if (p?.hideWeight) return journal;
  return journal + `<button class="checkLink" data-view="weight"><b>Weigh-in</b><span>${state.weights?.[day] ? "View or edit" : "Log weight"}</span></button>`;
}
function dailyLink() {
  const p = state.personal,
    day = today(),
    tracks = p?.tracks || [];
  const done = tracks.filter(t => t.hits[day]).length;
  return `<section class="dailyShortcuts" aria-label="Daily check-in">
    <button class="checkLink" data-personal="goals"><b>Daily check-in</b><span class="desktopCheck">${tracks.length ? done + "/" + tracks.length + " done" : p?.energy[day] || "Energy & habits"}</span><span class="mobileCheck">${p?.energy[day] || "Log energy"}</span></button>
    ${dailyEntries(p,day)}
    <button class="checkLink mobileCheck" data-view="habits"><b>Habits</b><span>${tracks.length ? done + "/" + tracks.length + " done" : "Get started"}</span></button>
    ${tracks.length ? `<div class="quickHabits">${tracks.slice(0, 3).map((t,i) =>
      `<button data-quick-hit="${i}" data-day="${day}" aria-pressed="${!!t.hits[day]}"><span>${esc(t.name)}</span></button>`).join("")}
      ${tracks.length > 3 ? '<button class="link desktopCheck" data-habits>View all</button>' : ""}</div>` : ""}
  </section>`;
}
function toggleHabit(track, day) {
  if (track.hits[day]) delete track.hits[day];
  else track.hits[day] = true;
}
function trackingPanel(p) {
  const day = today();
  return `<h3>Energy today</h3><div class="personalLinks">${energies.map((s) => `<button class="secondary" data-energy="${s}" aria-pressed="${p.energy[day] === s}">${s}</button>`).join("")}</div>
 <div class="checkEntries">${dailyEntries(p,day)}</div>
 <div class="habitLine"><h3>Habits</h3><button class="link" data-habits>View all habits →</button></div>
 <div class="quickHabits">${p.tracks.map((t,i)=>`<button class="secondary" data-hit="${i}" aria-pressed="${!!t.hits[day]}">${t.hits[day]?"✓ ":""}${esc(t.name)}</button>`).join("")}</div>
 ${p.tracks.length<16?`<form id="newTrack"><label><span class="visuallyHidden">New habit</span><input required maxlength="64" name="title" placeholder="Read for 10 minutes"></label><button class="primary">Add habit</button></form>`:""}`;
}
function settingToggle(name, checked, title, hint = "") {
  const caption = hint ? `<b>${esc(title)}</b><small>${esc(hint)}</small>` : esc(title);
  return `<label class="toggleRow"><span>${caption}</span>
    <input type="checkbox" name="${esc(name)}" ${checked ? "checked" : ""}></label>`;
}

function memorySettings(p) {
  const entries = p.notes.map((text, i) =>
    `<div class="memoryRow"><span>${esc(text)}</span><button class="link" data-forget="${i}">Forget</button></div>`
  ).join("");
  const form = p.enabled && p.notes.length < 12 ? `
    <form id="newMemory"><label>New memory · ${p.notes.length}/12
      <textarea name="memory" maxlength="160" required placeholder="I like short explanations."></textarea>
    </label><button class="primary">Save memory</button></form>` : "";
  return `<label class="inlineChoice"><input type="checkbox" id="useNotes" ${p.enabled ? "checked" : ""}>Use saved memories</label>
    <small>AI receives enabled memories. Avoid sensitive details.</small>
    ${entries}${form}
    ${p.enabled || p.notes.length ? "<small>Disabling memory keeps notes. Disabling or forgetting clears chat and previews. Backups may retain copies.</small>" : ""}`;
}

function buddyPanel(p) {
  const descriptions = {Warm:"Friendly and encouraging", Playful:"Lighthearted, with cat jokes", Direct:"Brief, practical advice", Calm:"Gentle and patient"};
  const options = tones.map(t =>
    `<option value="${t}" ${p.tone === t ? "selected" : ""}>${t}</option>`
  ).join("");
  return `<button type="button" class="buddyDesign" data-custom-buddy aria-haspopup="dialog">
      <img src="${catImage(state.profile,false)}" width="48" height="48" alt="">
      <span>Customize buddy</span><span aria-hidden="true">›</span></button>
    <label class="inlineChoice"><input type="checkbox" id="buddyAI" aria-describedby="buddyAIHint" ${state.profile.mode === "ai" ? "checked" : ""}>Use AI for chat and plans</label>
    <small id="buddyAIHint">${aiBlock() || (state.profile.mode === "ai" ? "Only for your account. Built-in planning works offline." : "AI is off for you. Plans and reports still work.")}</small>
    <label>Personality<select id="companionTone" aria-label="${buddyName()} · Personality" aria-describedby="toneHint">${options}</select><small id="toneHint">${descriptions[p.tone]}</small></label>
    ${memorySettings(p)}${reportPreferences(p)}`;
}
// Only explicit choices are saved. Closing the welcome step keeps existing settings.
function welcomePrivacy() {
  if (storageError || state.personal?.privacyReviewed) return;
  const active = document.querySelector("dialog[open]");
  if (active) {
    active.addEventListener("close", welcomePrivacy, { once: true });
    return;
  }
  const p = (state.personal ??= normalizePersonal());
  const d = el("privacyWelcome");
  d.innerHTML = `<form>
    <header><small>YOUR PRIVACY</small><h2 id="privacyTitle">What can ${buddyName()} use?</h2></header>
    <div class="privacyBody">
    <p>Weight and journal entries stay out of automatic AI prompts.</p>
    ${settingToggle("personalize", p.weightReports && p.chatContext, "Personalize " + buddyLabel(),
      "Show local weight trends. Share enabled goal names and today’s energy with AI.")}
    <details class="privacyDetails"><summary>Choose separately</summary>
      ${settingToggle("weightReports", p.weightReports, "Local weight reports")}
      ${settingToggle("chatContext", p.chatContext, "Goals and energy in AI chat")}
    </details>
    ${settingToggle("daily", p.remind, "Daily reminder", "Check-ins, workouts, habits and a Sunday recap.")}
    <label id="welcomeTime" ${p.remind ? "" : "hidden"}>Local time <input type="time" name="time" required value="${p.remind || "19:00"}"></label>
    <p>Plans use recent training.</p>
    </div>
    <footer><button type="button" class="secondary" id="privacySkip">Keep settings</button><button class="primary">Save choices</button></footer></form>`;
  const form = d.querySelector("form");
  const fields = form.elements;
  const update = () => {
    fields.personalize.checked =
      fields.chatContext.checked && fields.weightReports.checked;
    fields.personalize.indeterminate =
      fields.chatContext.checked !== fields.weightReports.checked;
    el("welcomeTime").hidden = fields.time.disabled = !fields.daily.checked;
  };
  update();
  form.onchange = (e) => {
    if (e.target === fields.personalize)
      fields.weightReports.checked = fields.chatContext.checked =
        fields.personalize.checked;
    update();
  };
  function finish(save) {
    if (!d.open) return;
    if (save) {
      p.weightReports = form.elements.weightReports.checked;
      p.chatContext = fields.chatContext.checked;
      if (fields.daily.checked && !p.remind)
        p.topics = reminderTopics.map(([key]) => key);
      p.remind = fields.daily.checked ? fields.time.value : "";
      if (!p.remind) sessionStorage.removeItem("momentumNotify");
    }
    p.privacyReviewed = true;

    d.close();
    persist();

    flush().then((ok) => {
      if (!ok)
        notify("Privacy choices haven’t synced. Reconnect to save them.");
    });
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    finish(true);
  };
  el("privacySkip").onclick = () => finish(false);
  d.oncancel = (e) => {
    e.preventDefault();
    finish(false);
  };
  d.showModal();
}
const reminderTopics = [
  ["check", "Daily check-in"],
  ["training", "Unfinished workout"],
  ["habit", "Unchecked habits"],
  ["recap", "Sunday training recap"],
];
function reminderPanel(p) {
  const systemOn =
    sessionStorage.getItem("momentumNotify") === String(identity.expires) &&
    window.Notification?.permission === "granted";
  return `<form id="newReminder">
 <details class="reportPrefs"><summary>Reminder topics</summary>
 ${reminderTopics.map(([key, label]) => `<label class="inlineChoice"><input type="checkbox" name="topic" value="${key}" ${!p.remind || p.topics.includes(key) ? "checked" : ""}>${label}</label>`).join("")}</details>
 <label>Local time<input name="time" type="time" value="${p.remind || "19:00"}" required></label>
 <button class="primary">${p.remind ? "Save reminders" : "Enable reminders"}</button></form>
 <small>Stay signed in with Momentum open. Background alerts may be delayed.</small>
 ${
   p.remind
     ? `<button id="notifyHere" class="secondary">${systemOn ? "Mute browser alerts" : "Allow browser alerts"}</button>
 <button id="scheduleFile" class="secondary">Download calendar reminder</button>
 <small>Browser alerts end with this session. Calendar reminders repeat until removed.</small>
 <button id="stopReminder" class="link">Turn off reminders</button>`
     : ""
 }
 <p id="reminderStatus" role="status"></p>`;
}
function openPersonal(page) {
  const p = (state.personal ??= normalizePersonal()),
    d = el("personalPanel");
  if (!d.open || d.dataset.page !== page) d.scrollTop = 0;
  d.dataset.page = page;
  const title = { goals: "Daily check-in", buddy: buddyName() + " · Settings", reminders: "Reminders" }[page];
  const content = { goals: trackingPanel, buddy: buddyPanel, reminders: reminderPanel }[page];
  const privacyOpen = page === "buddy" && d.open && d.querySelector("#companionTone") && d.querySelector(".reportPrefs[open]");
  d.innerHTML = `<div class="modal-head"><h2 id="personalTitle">${title}</h2>
    <button class="close" data-close aria-label="Close">×</button></div>
    ${content(p)}<small id="personalStatus" role="status"></small>`;
  if (privacyOpen) d.querySelector(".reportPrefs").open = true;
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
  if (view === "settings" && document.querySelector(".profileHub"))
    document.querySelector(".profileHub").outerHTML = profileCard();
  else if (view === "today" || el("coachPanel").open) render();
  const feedback = el("personalStatus");
  feedback.textContent = "Saving…";
  feedback.textContent = (await flush())
    ? saveDestination().status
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
    "SUMMARY:Momentum reminder",
    "BEGIN:VALARM",
    "TRIGGER:PT0M",
    "ACTION:DISPLAY",
    "DESCRIPTION:Momentum reminder",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
let listen = null;
function pendingReminders(p, day, d) {
  const tasks = [];
  if (p.topics.includes("check") && !p.energy[day])
    tasks.push(["check", "Check in"]);
  if (
    p.topics.includes("training") &&
    d.plan.length &&
    !d.recovery &&
    !isSession(d)
  )
    tasks.push(["training", "Today’s workout"]);
  if (
    p.topics.includes("habit") &&
    p.tracks.some(
      (t) =>
        !t.hits[day] && (!t.target || Object.keys(t.hits).length < t.target),
    )
  )
    tasks.push(["habit", "Review habits"]);
  if (p.topics.includes("recap") && p.history && parseDate(day).getDay() === 0)
    tasks.push(["recap", "Weekly recap"]);
  return tasks;
}
function dismissNudge() {
  el("checkNudge").hidden = true;
  sessionStorage.setItem("momentumDismiss", identity.expires + "-" + today());
}
function reminderTick() {
  if (!document.hidden) refreshStreak();
  const day = today(),
    p = state.personal,
    box = el("checkNudge");
  if (
    !p?.remind ||
    typeof identity === "undefined" ||
    !loginToken ||
    Date.now() >= identity.expires * 1000 ||
    new Date().toTimeString().slice(0, 5) < p.remind
  ) {
    box.hidden = true;
    return;
  }
  const id = identity.expires + "-" + day;
  const tasks = pendingReminders(p, day, getDay(day));
  if (!tasks.length || sessionStorage.getItem("momentumDismiss") === id) {
    box.hidden = true;
    return;
  }
  if (document.querySelector("dialog[open]")) return;
  const markup =
    tasks
      .map(
        ([k, label]) =>
          `<button class="secondary" data-nudge="${k}">${label}</button>`,
      )
      .join("") +
    '<button class="link" data-nudge="dismiss">Dismiss today</button>';
  if (box.dataset.digest !== markup) {
    box.dataset.digest = markup;
    box.innerHTML = markup;
  }
  box.hidden = false;
  if (
    !document.hidden ||
    sessionStorage.getItem("momentumNotified") === id ||
    window.Notification?.permission !== "granted" ||
    !navigator.serviceWorker ||
    sessionStorage.getItem("momentumNotify") !== String(identity.expires)
  )
    return;
  sessionStorage.setItem("momentumNotified", id);
  navigator.serviceWorker.ready
    .then((r) => {
      if (
        !document.hidden ||
        !loginToken ||
        identity.expires * 1000 <= Date.now() ||
        sessionStorage.getItem("momentumNotify") !== String(identity.expires) ||
        !state.personal?.remind ||
        today() !== day ||
        box.hidden
      )
        return;
      return r.showNotification(buddyLabel() + " · Momentum", {
        body: "Your daily reminder is ready.",
        tag: "momentum-day",
        icon: buddyPNG || "/app192.png",
      });
    })
    .catch(() => {
      sessionStorage.removeItem("momentumNotify");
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
    if (el("coachOptions").open) el("coachOptions").close();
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
    [coachPunctuation(m.text), ...(m.card?.items || [])].join(". ").slice(0, 3500),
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
  setupHabits();
  const d = el("personalPanel");
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-write-today")) return el("openDiary").click();
    if (b.dataset.quickHit !== undefined) {
      const i = +b.dataset.quickHit;
      const track = state.personal?.tracks[i];
      if (!track || b.dataset.day !== today()) return render();
      toggleHabit(track, today());
      persist();
      render();
      document.querySelector(`[data-quick-hit="${i}"]`)?.focus({preventScroll:true});
      return;
    }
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
        target: 0,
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
      const topics = data.getAll("topic");
      if (!topics.length) {
        form.querySelector("details").open = true;
        el("reminderStatus").textContent = "Choose at least one reminder.";
        return;
      }
      p.topics = topics;
      p.remind = data.get("time");
      sessionStorage.removeItem("momentumDismiss");
      el("checkNudge").hidden = true;
    } else return;
    savePersonal(d.dataset.page);
  });
  d.onchange = (e) => {
    const p = state.personal;
    if (
      [
        "history",
        "weightReports",
        "habitReports",
        "energyReports",
        "chatContext",
      ].includes(e.target.dataset.permission)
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
    } else if (e.target.id === "buddyAI") {
      setBuddyAI(e.target.checked);
      if (view === "settings") render();
    } else if (e.target.id === "companionTone") p.tone = e.target.value;
    else return;
    savePersonal("buddy");
    if (e.target.id === "buddyAI") el("buddyAI").focus({preventScroll:true});
  };
  d.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const p = state.personal,
      { energy, hit, forget } = b.dataset;
    if (energy) {
      if (p.energy[today()] === energy) delete p.energy[today()];
      else p.energy[today()] = energy;
      el("checkNudge").hidden = true;
    } else if (hit !== undefined) {
      toggleHabit(p.tracks[hit], today());
    } else if (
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
      if (
        sessionStorage.getItem("momentumNotify") === String(identity.expires)
      ) {
        sessionStorage.removeItem("momentumNotify");
        openPersonal("reminders");
        return;
      }
      const status = el("reminderStatus");
      try {
        if (
          !navigator.serviceWorker ||
          !window.Notification ||
          (await Notification.requestPermission()) !== "granted"
        )
          throw Error();
        sessionStorage.setItem("momentumNotify", String(identity.expires));
        b.textContent = "Mute browser alerts";
        status.textContent = "Enabled for this signed-in session.";
      } catch {
        status.textContent =
          "Notifications unavailable. Use HTTPS or the calendar option.";
      }
      return;
    } else return;
    savePersonal(d.dataset.page);
  };
  el("checkNudge").onclick = (e) => {
    const key = e.target.dataset.nudge;
    if (!key) return;
    if (key === "dismiss") {
      dismissNudge();
      return;
    }
    if (key === "training") {
      setDate(today());
      navigate("today");
      return;
    }
    if (key === "recap") {
      if (!busy && reportAccess().history) {
        messages.push(
          {
            role: "user",
            chat: true,
            privateReport: true,
            text: "Weekly recap",
          },
          {
            role: "assistant",
            chat: true,
            ...makeReport(["training"], [shift(today(), -6), today()]),
          },
        );
        navigate("coach");
      }
      return;
    }
    if (key === "habit") return el("openHabits").click();
    openPersonal("goals");
  };
  document.addEventListener("close", reminderTick, true);
  el("dictate").onclick = dictate;
  el("readReply").onclick = readReply;
  el("coachPanel").addEventListener("close", () => {
    stopVoice();
    el("autoSpeak").checked = false;
  });
  window.speechSynthesis?.getVoices();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopVoice();
    reminderTick();
  });
  setInterval(reminderTick, 30000);
  setTimeout(reminderTick, 1500);
}
if (typeof window !== "undefined") setupPersonal();
