"use strict";
function stat(label, value, unit, pct, detail) {
  return `<div class="stat"><div class="label">${label}</div><b>${value} <span>${unit}</span></b><div class="bar"><i style="width:${pct}%"></i></div><p style="font-size:11px">${detail}</p></div>`;
}
function timeLabel(d) {
  return clockLabel(timedLog(d));
}
function clockLabel(ms) {
  return (
    Math.floor(ms / 60_000) +
    ":" +
    String(Math.floor(ms / 1000) % 60).padStart(2, "0")
  );
}
function loadField(x, i, day = selected) {
  const c = catalog[x.id];
  if (!c.equipment?.startsWith("Dumbbell")) return "";
  const advice = loadAdvice(x, day);
  const hint = advice?.label === "Use" && !x.done ? advice.kg : "Add";
  const unit = c.equipment === "Dumbbells" ? "kg each" : "kg";
  return `<div class="loadField"><label><input aria-label="Weight per dumbbell in kg for ${esc(c.name)}" data-kg="${i}" data-day="${esc(day)}" type="number" inputmode="decimal" min="0" max="200" step="0.1" placeholder="${hint}" value="${esc(x.kg)}">${unit}</label>
    ${advice ? `<button type="button" class="link reuseLoad" ${x.kg !== "" || x.done ? "hidden" : ""} data-last="${advice.kg}" title="${advice.reason}" aria-label="Use ${advice.kg} kg for ${esc(c.name)}. ${advice.reason}">${advice.label} ${advice.kg} kg</button>` : ""}
  </div>`;
}
function previewLoad(x, day = selected) {
  if (!availableLoads().length) return "";
  const advice = loadAdvice(x, day);
  if (!advice) return "";
  return " · " + advice.kg + (catalog[x.id].equipment === "Dumbbells" ? " kg each" : " kg");
}
function exerciseRow(x, i) {
  const name = esc(catalog[x.id].name);
  const tempo =
    x.tempo === "slow" ? " · Slow" : x.tempo === "pause" ? " · Pause" : "";
  return `<div class="exercise ${x.done ? "done" : ""}">
 <button class="check" aria-label="${x.done ? "Mark incomplete" : "Complete"} ${name}" aria-pressed="${x.done}" data-act="toggle" data-i="${i}">${x.done ? "✓" : ""}</button>
 <button class="thumb" data-guide="${x.id}" data-tempo="${x.tempo || "normal"}" aria-label="Guide for ${name}">${pose(x.id, 1)}<span>Guide ↗</span></button>
 <div class="moveInfo"><h3 title="${esc(catalog[x.id].cue)}">${name}</h3>
 <strong>${dose(x)}${tempo}</strong>
 ${x.logged ? `<small>${duration(x.logged)} tracked</small>` : ""}
 <p>${esc(cues[x.id][0])}</p></div>
 ${loadField(x, i)}
 </div>`;
}
let expandedRoutineDate = null;
function routinePreview(day) {
  const plan = day.plan;
  if (!plan.length) return '<div class="empty">No exercises scheduled.</div>';
  if (plan.length === 1) return exerciseRow(plan[0], 0);
  const next = plan.findIndex(x => !x.done);
  const expanded = expandedRoutineDate === selected;
  const done = completed(day);
  const label = next < 0 ? "All exercises complete" : expanded ? "Full routine" : "Up next";
  return `<div class="routineBar">
    <span><b>${label}</b>${next < 0 ? "" : ` · ${done}/${plan.length} done`}</span>
    <button class="link" data-act="routine-list" aria-expanded="${expanded}" aria-controls="routineRows">${expanded ? "Show less" : "Show all " + plan.length}<span aria-hidden="true">${expanded ? "▴" : "▾"}</span></button>
  </div>
  <div id="routineRows">${expanded ? plan.map(exerciseRow).join("") :
    next < 0 ? "" : exerciseRow(plan[next], next)}</div>`;
}
function renderToday() {
  let d = getDay(),
    done = completed(d),
    total = d.plan.length,
    m = activeMinutes(d),
    weekly = weekKeys().filter((k) => strengthSession(getDay(k))).length;
  const finished = isSession(d), interrupted = savedStep(d);
  const next = d.plan.find((x) => !x.done);
  return `<div class="week">${weekKeys()
    .map(
      (k) =>
        `<button class="day ${k === selected ? "selected" : ""} ${isSession(getDay(k)) ? "logged" : ""}" aria-pressed="${k === selected}" data-act="day" data-date="${k}" ${k === today() ? 'aria-current="date"' : ""}><span>${formatted(k, { weekday: "short" })}</span> <strong>${parseDate(k).getDate()}</strong><em class="visuallyHidden"> ${formatted(k, { month: "long", year: "numeric" })}${isSession(getDay(k)) ? ", completed" : ""}</em><i aria-hidden="true">${isSession(getDay(k)) ? "✓" : ""}</i></button>`,
    )
    .join("")}</div>
 <section class="hero"><div><small>${finished ? "✓ Workout complete" : d.source === "ai" ? "AI workout" : selected === today() ? "Today’s plan" : "Selected day"}</small>
 <h2>${planName(d)}</h2>
 <p>${next ? esc(catalog[next.id].name) + " · " + dose(next) : finished ? "Take a moment to cool down." : "Take time to recover."}</p>
 <div class="hero-actions"><button class="primary" data-act="${next || interrupted ? "session" : finished ? "focus-workout" : "edit"}">${next || interrupted ? (interrupted || done || timedLog(d) ? "Resume workout" : "Begin workout") + " &nbsp; →" : finished ? "Review workout" : "Customize day"}</button><button class="ghost" data-act="plan-week">Plan my week</button></div></div>
 ${heroBuddy()}</section>
<div class="quickline"><span>${total ? `<b>${done}/${total}</b> exercises` : "<b>Rest</b> day"}</span><span><b>${m}/${state.profile.goal}</b> min</span><span><b>${weekly}/${state.profile.weekly}</b> strength this week</span></div>
 ${selected === today() ? dailyLink() : ""}
 <div class="layout daily"><div class="stack day-main"><section class="card" id="workout"><div class="card-head"><div><h2>Workout routine</h2>${timedLog(d) ? `<b class="elapsed">◷ ${clockLabel(timedLog(d,"work"))} guided · ${clockLabel(timedLog(d,"rest"))} rest</b>` : ""}</div><button class="secondary" data-act="edit">Edit routine</button></div>
 <div id="routinePreview">${routinePreview(d)}</div>
 <div class="routineActions"><button class="link changeWorkout" data-act="coach">Adjust with ${buddyName()} →</button>
 ${strengthPlan(d.plan) ? `<details><summary>Training tips</summary><div class="tip">Warm up 5 min. Start light and rest 60 to 90 sec between sets. Stop for pain, dizziness or unusual breathlessness.</div></details>` : ""}</div></section>
 ${completed(d) || timedLog(d) ? effortPicker(d) : ""}
 </div><div class="stack day-tracking">
 <section class="card workoutNotes"><div class="card-head"><h2>Workout notes</h2></div>${workoutNoteForm(selected)}</section>
 ${activityLog(d)}
 </div><div class="stack day-overview">
 <div class="card milestones"><div class="card-head"><h2>Next milestone</h2></div>${journey()}${badgeShelf(progressFor(), true)}</div>${weekPanel()}</div></div>`;
}
function workoutNoteForm(date, recap = false) {
  const id = recap ? "recapNote" : "note";
  const value = noteDrafts.get(date) ?? getDay(date).note;
  return `<form id="${id}Form">
    <label class="${recap ? "feedbackField" : "caption"}">${recap ? "Workout notes (optional)" : ""}
      <textarea aria-label="Workout notes" id="${id}" rows="2" maxlength="2000" placeholder="What would you like to remember?">${esc(value)}</textarea>
    </label>
    <div class="noteActions"><button class="secondary" type="submit">Save note</button>
      <span id="${id}Status" role="status">${noteDrafts.has(date) ? "Unsaved draft" : ""}</span>
    </div>
  </form>`;
}
function activityLog(d) {
  const work = timedLog(d, "work"), rest = timedLog(d, "rest");
  const checked = manualMinutes(d) - (d.extra || 0);
  return `<section class="card goals"><div class="card-head"><h2>Activity log</h2></div>
    <div class="activityTimes">
      <div><small>Active time</small><strong>${clockLabel(activeTime(d))}</strong></div>
      <div><small>Guided</small><strong>${clockLabel(work)}</strong></div>
      <div><small>Rest</small><strong>${clockLabel(rest)}</strong></div>
    </div>
    <small>${work ? "Guided time included." : "Guided workouts log time automatically."}${checked ? " Includes " + checked + " min checked off manually." : ""}</small>
    <details class="otherActivity"><summary>${d.extra ? d.extra + " extra min · Edit" : "Add other activity"}</summary>
      <form class="field" id="minutesForm"><label>Extra minutes<input id="extraMinutes" type="number" min="0" max="600" required value="${d.extra || 0}" aria-label="Additional active minutes outside the workout"></label><button class="secondary" type="submit">Save</button></form>
    </details>
    <label><input type="checkbox" id="recovery" ${d.recovery ? "checked" : ""}><span>Recovery & self-care</span></label>
  </section>`;
}
// Both archives receive dates newest first. Render only the visible rows.
function datedRows(dates, row, empty, month = "", index = 0) {
  const size = 10;
  if (!dates.length) return `<p class="empty">${empty}</p>`;
  if (dates.length <= size) return dates.map(row).join("");
  const months = [...new Set(dates.map(k => k.slice(0,7)))];
  const filtered = month ? dates.filter(k => k.startsWith(month + "-")) : dates;
  const count = Math.ceil(filtered.length / size);
  const page = Math.max(0, Math.min(index, count-1));
  const start = page * size;
  return `<div class="datePager">
    <select aria-label="Filter by month">
      <option value="">All months</option>
      ${months.map(m => `<option value="${esc(m)}" ${month===m?"selected":""}>${formatted(m+"-01",{month:"short",year:"numeric"})}</option>`).join("")}
    </select>
    <div><button type="button" class="link" data-index="${page-1}" aria-label="Newer entries" ${page===0?"disabled":""}>‹</button>
      <small aria-live="polite">${start+1} to ${Math.min(start+size,filtered.length)} of ${filtered.length}</small>
      <button type="button" class="link" data-index="${page+1}" aria-label="Older entries" ${page+1>=count?"disabled":""}>›</button></div>
  </div>${filtered.slice(start,start+size).map(row).join("")}`;
}

function bindDatePager(container, rows) {
  const pager = container.querySelector(".datePager");
  if (!pager) return;
  const select = pager.querySelector("select");
  const update = (index, target) => {
    container.innerHTML = rows(select.value, index);
    bindDatePager(container, rows);
    (container.querySelector(target+":enabled") || container.querySelector("select"))?.focus({preventScroll:true});
  };
  select.onchange = () => update(0, "select");
  pager.onclick = e => {
    if (e.target.dataset.index !== undefined)
      update(Number(e.target.dataset.index), '[aria-label="'+e.target.getAttribute("aria-label")+'"]');
  };
}

function workoutDays(month, index) {
  const dates = Object.keys(state.days).filter(k => state.days[k].touched && k <= selected).sort().reverse();
  return datedRows(dates, k => {
    const d = getDay(k);
    return `<div class="history-row"><div><h3>${formatted(k)}</h3><p>${planName(d)} · ${clockLabel(activeTime(d))} active · ${clockLabel(timedLog(d,"rest"))} rest · ${completed(d)}/${d.plan.length} exercises${d.note ? " · " + esc(d.note.slice(0, 80)) : ""}</p>${(d.sessions || []).map((v) => `<small class="log">${new Date(v.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · ${duration(v.work)} work · ${duration(v.rest)} rest</small>`).join("")}</div><button data-act="open-day" data-date="${k}">Open ›</button></div>`;
  }, "Your logged workouts will appear here.", month, index);
}

function renderHistory() {
  let ks = Array.from({ length: 7 }, (_, i) => shift(selected, i - 6)),
    values = ks.map((k) => activeMinutes(getDay(k))),
    max = Math.max(state.profile.goal, ...values, 1);
  const sum = Math.floor(ks.reduce((total, k) => total + activeTime(getDay(k)), 0) / 60000),
    activeDays = ks.filter((k) => activeTime(getDay(k)) > 0).length,
    sessions = ks.filter((k) => isSession(getDay(k))).length;
  return `<div class="stats">${stat("7-day movement", sum, "min", ratio(sum, state.profile.goal * 7), "Ending " + formatted(selected, { month: "short", day: "numeric" }))}${stat("7-day workouts", sessions, "sessions", ratio(sessions, 7), "Fully completed routines")}${stat("Active days", activeDays, "/ 7", ratio(activeDays, 7), "Any logged activity")}</div><section class="card"><div class="card-head"><div><h2>Daily minutes</h2></div></div><div class="history-bars">${ks.map((k, i) => `<div class="history-col"><b>${values[i]}</b><div class="track" title="${values[i]} minutes"><i style="height:${ratio(values[i], max)}%"></i></div><span>${formatted(k, { weekday: "short" })}</span></div>`).join("")}</div></section><div class="progress-extras">${weightCard()}<section class="card"><h2>Achievements</h2>${journey()}${badgeShelf(progressFor(), true)}</section></div><section class="card history-list"><h2>Workout history</h2><h3 class="elapsed">${timeLabel({ sessions: ks.flatMap((k) => getDay(k).sessions || []) })} tracked in 7 days, including rest</h3><div id="workoutDays">${workoutDays()}</div></section>`;
}
function coachPunctuation(text) {
  return text
    .replace(/(\d)[ \t]*(?:[\u2013\u2014]|-{2})[ \t]*(?=\d)/g, "$1 to ")
    .replace(/[ \t]*(?:[\u2013\u2014]|-{2})[ \t]*/g, " · ");
}
function coachText(m) {
  const text = esc(m.role === "assistant" ? coachPunctuation(m.text) : m.text);
  if(m.report)return text+renderReport(m.report);
  if (!m.chat || m.role !== "assistant") return text;
  return text
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?]|$)/g, "$1<em>$2</em>");
}
// Read at render time because a Cloud account can enable sync after startup.
function saveDestination() {
  if (typeof cloudAI === "undefined")
    return {status:"Saved on PC", journal:"Saved on your PC."};
  return synced
    ? {status:"Synced", journal:"Encrypted and synced to your account."}
    : {status:"Saved in this tab", journal:"Only in this tab. Reloading clears entries."};
}

// Share the same edition-specific answers between Help and local chat.
function coachSource() {
  if (aiBlock() || state.profile.mode !== "ai" || !state.profile.model) return "Offline";
  if (typeof cloudAI === "undefined") return "On PC";
  if (gpuAvailable && localOnly) return "PC via Cloud";
  return gpuAvailable && state.profile.gpuFallback ? "Cloud + PC" : "AI";
}
function helpTopics() {
  const cloud = typeof cloudAI !== "undefined";
  const admin = cloud && gpuAvailable;
  return [
    ["privacy", "What does AI receive?", cloud
      ? "Cloudflare receives your message, recent questions, the last AI reply, companion name and training preferences. Enabled memories and permitted goals or energy can also be included. " +
        (admin ? "Your admin routing choice can also send this context to your PC through Cloudflare." : "If you allow backup processing, the site owner’s PC can receive and read the same context during outages. Change this in Chat tools when available.")
      : "AI runs on the host PC. It can use recent chat, training preferences, workout context and enabled memories. Sharing goals and energy is optional."],
    ["journal", "Can my companion read my journal?",
      "Journal entries, earlier versions and weigh-ins stay out of automatic AI prompts. Anything you type or paste into chat is part of your message. Keep sensitive details out of chat."],
    ["saves", "Where is my progress saved?", cloud
      ? "With sync on, your workouts and journal are saved to your Cloud account. Wait for Synced before changing devices. Tab-only data disappears on reload. Personal and Cloud have separate histories."
      : "Your Windows PC stores your workouts and private journal. Wait for Saved on PC. To use the same account on a phone, connect through your private phone address while Momentum is running."],
    ["limits", "What are the AI limits?", cloud
      ? "Cloud allows up to 40 AI attempts per account and 250 across the site per UTC day. Failed attempts can count. Provider capacity can run out sooner. The built-in planner and these help answers work without AI."
      : "Personal uses the host PC’s model when available. The built-in planner and these help answers work even if AI is off."],
    ["memory", "How do I manage saved memories?",
      "Open Chat tools, then Companion settings. Use Forget beside a memory to remove it, or pause saved memories to keep them for later. Older backups may retain copies."],
    ["voice", "What happens to voice input?",
      "Your browser may send audio to its speech provider. Check the transcript before sending. Voice controls are in Chat tools."],
    ["terms", "How should I use Momentum?",
      "Use Momentum for personal fitness planning and tracking. Review suggestions before applying them. AI can make mistakes and cannot diagnose or treat health conditions. Protect your account and only enter information you have permission to share."],
    ["about", "What is Momentum?",
      "Momentum is a fitness companion for planning workouts, logging habits and keeping a private journal. You’re using Momentum " + (cloud ? "Cloud." : "Personal.") + " You can use the core trackers without AI."],
  ];
}
function helpReply(text) {
  const q = text.trim().toLowerCase().replace(/[?!.,]+$/,"");
  const topics = helpTopics();
  const exact = topics.find(([,title]) => title.toLowerCase().replace(/\?$/,"") === q);
  if (exact) return exact[2];
  if (!/^(?:please |can |could |does |do |is |are |who |where |what|how |tell |explain |show |privacy|terms|about )/.test(q)) return "";
  if (/\b(?:exercise|workout plan|heart rate|calories|speed|weight limit|lifting)\b/.test(q)) return "";
  const app = /\b(momentum|this app|your|you|coach|companion|chat|ai|cloudflare)\b/.test(q);
  const topic =
    /\bjournal\b/.test(q) && /\b(read|see|access|share|shared|private|privacy|sent)\b/.test(q) ? "journal" :
    /\b(terms of (use|service)|terms and conditions)\b/.test(q) && (app || /^(?:terms|explain (?:the )?terms|what are (?:the )?terms)/.test(q)) ? "terms" :
    /^(?:what is|tell me about|about) momentum(?: app)?$/.test(q) ? "about" :
    app && /\b(voice|audio|microphone)\b/.test(q) && /\b(send|sent|privacy|record|share)\b/.test(q) ? "voice" :
    /\b(ai|cloud|messages?|chat|requests?|quota)\b/.test(q) && /\b(limit|limits|quota|messages per day)\b/.test(q) ? "limits" :
    /\b(memories|ai memory)\b/.test(q) && /\b(forget|delete|remove|manage|disable)\b/.test(q) ? "memory" :
    /\b(saved|stored|sync|backed up)\b/.test(q) && /\b(workouts?|progress|journal|momentum)\b/.test(q) ? "saves" :
    (app || q.startsWith("privacy")) && /\b(privacy|what data|what information|what do you send|who can see my (messages|chats)|who receives my (messages|data)|data sharing)\b/.test(q) ? "privacy" : "";
  return topics.find(([id]) => id === topic)?.[2] || "";
}
function coachUtilities() {
  const model =aiBlock()?"Offline mode":
    state.profile.mode === "ai"
      ? typeof cloudAI !== "undefined" ? "AI" : state.profile.model || "Local AI"
      : "Offline mode";
  return `<div class="coachTools"><details class="coachContext"><summary>${esc(model)} · Details</summary><p>${esc(styleText(state.profile))}</p>
 <p>${esc(routineText(getDay().plan))}</p>${memoryPanel()}<p>Auto adapts to your request. Chat replies only. Workout previews a plan.</p></details>${messages.length && !busy ? '<button class="link" data-act="clear-chat">New chat</button>' : ""}</div>${reportPicker()}`;
}
function conversationBubbles(blocked) {
  if (!messages.length) {
    if (blocked) return "";
    const greeting = state.profile.mode === "ai" ? "How are you feeling today?" : "Open chat requires AI.";
    return `<div class="bubble">${greeting}</div>`;
  }
  return messages.map((message, i) => {
    const user = message.role === "user";
    const remember = user && state.personal?.enabled
      ? `<button class="remember" data-remember="${i}">Remember</button>` : "";
    return `<div class="bubble ${user ? "user" : ""}">${coachText(message)}${remember}${companionExtras(message, i)}</div>`;
  }).join("");
}

function renderCoach() {
  const blocked = aiBlock();
  const enable = blocked ? "" : state.profile.mode === "offline"
    ? '<button class="primary" data-act="enable-chat">Turn on AI</button>'
    : state.profile.model ? "" : '<button class="primary" data-act="settings">Choose a model</button>';
  return `${enable}<small role="status" id="chatHint" hidden></small>
 ${blocked ? '<p class="tip" role="status">' + esc(blocked) + '</p>' : ""}
 <div id="chatLog" role="log">${conversationBubbles(blocked)}
 ${busy ? '<div class="bubble thinking" role="status"><span class="typing" aria-hidden="true"><i></i><i></i><i></i></span>Thinking…</div>' : ""}</div>
 ${schedulePreview()}
 ${proposal ? `<div class="proposal"><h3>Suggested routine</h3>${scopeLabel()}<ul>${proposal.length ? proposal.map((x) => `<li><button class="link" data-guide="${x.id}" data-tempo="${x.tempo || "normal"}">${esc(catalog[x.id].name)}</button> · ${dose(x)}${previewLoad(x)}${x.tempo === "slow" ? " · slow" : x.tempo === "pause" ? " · pause" : ""}</li>`).join("") : "<li>Rest day</li>"}</ul><p>Replacing this routine clears its checkmarks and weights.</p><div class="chips">${pendingStyle?.scope === "weeks" ? "" : '<button class="primary" data-act="apply">' + (pendingStyle?.scope === "save" ? "Apply & update Profile" : "Apply to this day") + "</button>"}${(!pendingStyle || pendingStyle.scope === "weeks") && selected >= today() && !/pain|injur|dizz|chest (?:pressure|tight|hurt|ache|discomfort)|faint|breathless|sick/i.test(messages.filter((m) => !m.chat && m.role === "user").at(-1)?.text || "") ? '<button class="secondary" data-act="replan">Review coming weeks</button>' : ""}<button class="secondary" data-act="dismiss">Dismiss</button></div></div>` : ""}
 ${
   !messages.length && !busy && !proposal && !currentSchedule()
     ? `<div class="chips quickPrompts">${[
         ...(!aiBlock() && state.profile.mode === "ai"
           ? [
               [
                 "Talk through today",
                 "Walk me through my routine for today. What should I focus on and why?",
               ],
             ]
           : [
               ["Wall push-up guide", "Show wall push-ups"],
             ]),
         ["Plan my week", "Plan my week", true],

       ]
         .map(
           ([label, t, plan]) =>
             `<button class="secondary" data-act="prompt" ${plan ? "data-plan-request" : ""} data-prompt="${esc(t)}">${label}</button>`,
         )
         .join("")}</div>`
     : ""
 }`;
}
function checkpointText() {
  const c = identity.checkpoint;
  if (!c) return "No automatic backup status yet.";
  const stamp = c.utc.replace(
    /^(....)(..)(..)-(..)(..)(..)$/,
    "$1-$2-$3T$4:$5:$6Z",
  );
  const date = new Date(stamp);
  const stateText = c.error
    ? "Backup check failed. Check the drive and recovery setup."
    : c.verified
      ? "Backup verified on G:"
      : "Waiting for a configured account or the backup drive.";
  return stateText + " · Last check " + date.toLocaleString();
}
function renderSettings() {
  let p = state.profile;
  return (
    profileCard() +
    `<div class="preferences"><section class="card setting"><h2>Personal goals</h2><form id="settingsForm"><label>Active minutes per day<input id="goal" type="number" min="5" max="120" required value="${p.goal}"></label><label>Strength sessions per week<input id="weekly" type="number" min="1" max="6" required value="${p.weekly}"></label>${weekStartControl("weekStart")}<button class="primary" type="submit">Save goals</button></form>${weightSettings()}</section>
 <section class="card setting"><h2>${buddyName()} · Workout companion</h2><label>Mode<select id="mode"><option value="offline" ${p.mode === "offline" ? "selected" : ""}>Offline mode</option><option value="ai" ${p.mode === "ai" ? "selected" : ""}>Local AI (Ollama)</option></select></label><label>Ollama model<select id="model"><option value="">Choose a model</option>${[...new Set([...models, ...(p.model ? [p.model] : [])])].map((m) => `<option value="${esc(m)}" ${m === p.model ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label><button class="secondary" data-act="refresh-models">Refresh models</button><p id="connectionStatus">${connected ? models.length + (models.length === 1 ? " model" : " models") : "No connection yet"}</p><p class="coachPrivacy">Chat runs locally. Voice dictation may use an external service.</p>
 ${typeof desktop !== "undefined" && desktop && models.length ? "<p>AI sleeps after 90 seconds idle.</p>" : '<details class="setupHelp"><summary>Set up local AI</summary><ol><li>Install <a href="https://ollama.com/download" target="_blank" rel="noopener">Ollama</a> on your PC.</li><li>Run <code>ollama pull qwen3.5:4b</code> in a terminal.</li><li>Refresh models and choose a local model.</li></ol></details>'}${qualityPanel()}</section>
 <section class="card setting"><h2>Your data</h2>${typeof ownerPC !== "undefined" && ownerPC ? '<p class="tip" id="backupHealth">' + esc(checkpointText()) + "</p>" : ""}<p>Edit on one device at a time. Exports include saved memories in plain text. Your Journal stays separate from exports and resets.</p><div class="actions"><button class="secondary" data-act="export">Export JSON backup</button><button class="secondary" data-act="import">Import backup</button><input type="file" id="importFile" accept="application/json,.json" hidden><button class="danger" data-act="erase">Reset fitness data</button></div></section></div>`
  );
}
