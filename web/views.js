"use strict";
function stat(label, value, unit, pct, detail) {
  return `<div class="stat"><div class="label">${label}</div><b>${value} <span>${unit}</span></b><div class="bar"><i style="width:${pct}%"></i></div><p style="font-size:11px">${detail}</p></div>`;
}
function timeLabel(d) {
  const ms = (d.sessions || []).reduce((sum, v) => sum + v.work + v.rest, 0);
  return (
    Math.floor(ms / 60_000) +
    ":" +
    String(Math.floor(ms / 1000) % 60).padStart(2, "0")
  );
}
function renderToday() {
  let d = getDay(),
    done = completed(d),
    total = d.plan.length,
    m = activeMinutes(d),
    weekly = weekKeys().filter((k) => strengthSession(getDay(k))).length;
  const finished = isSession(d);
  const next = d.plan.find((x) => !x.done);
  return `<div class="week">${weekKeys()
    .map(
      (k) =>
        `<button class="day ${k === selected ? "selected" : ""} ${isSession(getDay(k)) ? "logged" : ""}" aria-pressed="${k === selected}" data-act="day" data-date="${k}" aria-label="${formatted(k)}"><span>${formatted(k, { weekday: "short" })}</span><strong>${parseDate(k).getDate()}</strong><i>${isSession(getDay(k)) ? "✓" : ""}</i></button>`,
    )
    .join("")}</div>
 <section class="hero"><div><small>${finished ? "✓ Workout complete" : d.source === "ai" ? "AI workout" : selected === today() ? "Today’s plan" : "Selected day"}</small>
 <h2>${planName(d)}</h2>
 <p>${next ? esc(catalog[next.id].name) + " · " + dose(next) : finished ? "All done. Take a moment to cool down." : "Enjoy a quiet day. Your next workout can wait."}</p>
 <div class="hero-actions"><button class="primary" data-act="${next ? "session" : finished ? "focus-workout" : "edit"}">${next ? (done || timedLog(d) ? "Resume workout" : "Begin workout") + " &nbsp; →" : finished ? "Review workout" : "Customize day"}</button><button class="ghost" data-act="plan-week">Plan my week</button></div></div>
 ${heroBuddy()}</section>
<div class="quickline"><span><b>${done}/${total}</b> exercises</span><span><b>${m}/${state.profile.goal}</b> min</span><span><b>${weekly}/${state.profile.weekly}</b> strength this week</span><button class="link" data-library>Exercise library ↗</button></div>
 <div class="layout daily"><div class="stack day-main"><section class="card" id="workout"><div class="card-head"><div><h2>Workout routine</h2><b class="elapsed">◷ ${timeLabel(d)} tracked</b><p>${total ? "Tap an illustration for form tips." : "You can leave this day empty."}</p></div><button class="secondary" data-act="edit">Edit routine</button></div>
 ${d.plan.length ? d.plan.map((x, i) => `<div class="exercise ${x.done ? "done" : ""}"><button class="check" aria-label="${x.done ? "Uncomplete" : "Complete"} ${esc(catalog[x.id].name)}" aria-pressed="${x.done}" data-act="toggle" data-i="${i}">${x.done ? "✓" : ""}</button><button class="thumb" data-guide="${x.id}" data-tempo="${x.tempo || "normal"}" aria-label="Show ${esc(catalog[x.id].name)} guide">${pose(x.id, 1)}</button><div><h3 title="${esc(catalog[x.id].cue)}">${esc(catalog[x.id].name)}</h3><p>${esc(cues[x.id][0])}</p><button class="link" data-guide="${x.id}" data-tempo="${x.tempo || "normal"}">${x.tempo === "slow" ? "Slow tempo" : x.tempo === "pause" ? "Pause variation" : "How to do it"} →</button><p class="no-gap"></p>${catalog[x.id].group.includes("Dumbbell") ? `<label class="muted" style="font-size:11px">kg per dumbbell <input aria-label="Weight for ${esc(catalog[x.id].name)}" data-kg="${i}" type="number" min="0" max="200" step="0.5" value="${esc(x.kg)}" style="width:62px;border:1px solid #d9e2db;border-radius:6px;padding:3px 5px;display:inline"></label>` : ""}</div><div class="exercise-meta">${dose(x)}<small>${x.logged ? duration(x.logged) : x.done ? "Done" : "Planned"}</small></div></div>`).join("") : '<div class="empty">No exercises scheduled. Enjoy a recovery day.</div>'}
 <button class="link changeWorkout" data-act="coach">Ask coach to adjust this day →</button><div class="tip">On strength days, warm up for 5 minutes and rest 60–90 seconds between sets. Start light and stop if you feel pain, dizziness or unusual breathlessness.</div></section>
 ${completed(d) || timedLog(d) ? effortPicker(d) : ""} ${total < 4 ? dailyGoals(d, m, total, done) : ""}<section class="card"><h2>Workout notes</h2><form id="noteForm"><label class="caption">How did today feel?<textarea id="note" rows="2" maxlength="2000" placeholder="Energy, soreness, or anything worth remembering…">${esc(d.note)}</textarea></label><button class="secondary" style="margin-top:8px" type="submit">Save note</button></form></section>
 </div><div class="stack"><div class="card milestones"><div class="card-head"><h2>Next milestone</h2></div>${journey()}${badgeShelf(progressFor(), true)}</div>${weekPanel()}${total >= 4 ? dailyGoals(d, m, total, done) : ""}</div></div>`;
}
function dailyGoals(d, m, total, done) {
  return `<section class="card goals"><div class="card-head"><div><h2>Daily goals</h2><p>Build habits at your own pace.</p></div></div><label><input type="checkbox" disabled ${m >= state.profile.goal ? "checked" : ""}><span>Movement goal<small>${m} of ${state.profile.goal} minutes</small></span></label><label><input type="checkbox" disabled ${isSession(d) ? "checked" : ""}><span>${total ? "Complete planned workout" : "Rest day"}<small>${total ? done + " of " + total + " exercises" : "No workout required"}</small></span></label><label><input type="checkbox" id="recovery" ${d.recovery ? "checked" : ""}><span>Recovery & self-care<small>Rest, sleep and listen to your body</small></span></label><form class="field" id="minutesForm"><label>Additional active minutes<input id="extraMinutes" type="number" min="0" max="600" required value="${d.extra}" aria-label="Additional active minutes not included in workout"></label><button class="secondary" type="submit">Save</button></form><p style="font-size:11px">Optional: add only movement the session timer missed.</p></section>
 `;
}
function renderHistory() {
  let ks = Array.from({ length: 7 }, (_, i) => shift(selected, i - 6)),
    values = ks.map((k) => activeMinutes(getDay(k))),
    max = Math.max(state.profile.goal, ...values, 1);
  let entries = Object.keys(state.days)
      .filter((k) => state.days[k].touched && k <= selected)
      .sort()
      .reverse(),
    sum = values.reduce((a, b) => a + b, 0),
    sessions = ks.filter((k) => isSession(getDay(k))).length;
  return `<div class="stats">${stat("7-day movement", sum, "min", ratio(sum, state.profile.goal * 7), "Ending " + formatted(selected, { month: "short", day: "numeric" }))}${stat("7-day workouts", sessions, "sessions", ratio(sessions, 7), "Fully completed routines")}${stat("Active days", values.filter((x) => x > 0).length, "/ 7", ratio(values.filter((x) => x > 0).length, 7), "Any logged activity")}</div><section class="card"><div class="card-head"><div><h2>Movement over time</h2><p>Minutes logged over the last seven days</p></div></div><div class="history-bars">${ks.map((k, i) => `<div class="history-col"><b>${values[i]}</b><div class="track" title="${values[i]} minutes"><i style="height:${ratio(values[i], max)}%"></i></div><span>${formatted(k, { weekday: "short" })}</span></div>`).join("")}</div></section><div class="progress-extras">${weightCard()}<section class="card"><h2>Achievements</h2>${journey()}${badgeShelf(progressFor(), true)}</section></div><section class="card history-list"><h2>Activity journal</h2><h3 class="elapsed">${timeLabel({ sessions: ks.flatMap((k) => getDay(k).sessions || []) })} tracked in 7 days</h3><p>Choose a date to revisit the exercises, weights and notes.</p>${
    entries.length
      ? entries
          .map((k) => {
            let d = getDay(k);
            return `<div class="history-row"><div><h3>${formatted(k)}</h3><p>${planName(d)} · ${activeMinutes(d)} active min · ${timeLabel(d)} tracked · ${completed(d)}/${d.plan.length} exercises${d.note ? " · " + esc(d.note.slice(0, 80)) : ""}</p>${(d.sessions || []).map((v) => `<small class="log">${new Date(v.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · ${duration(v.work)} work · ${duration(v.rest)} rest</small>`).join("")}</div><button data-act="open-day" data-date="${k}">Open ›</button></div>`;
          })
          .join("")
      : '<div class="empty">Your logged workouts will appear here.</div>'
  }</section>`;
}
function renderCoach() {
  let mode = state.profile.mode;
  return `<div class="layout"><section class="card"><div class="card-head"><div><h2>${mode === "ai" ? "Local AI companion" : "Offline workout coach"}</h2><p>${mode === "ai" ? (connected ? "Ready · " + esc(state.profile.model || "choose a model") : "Model unavailable · check Profile") : "Built-in rules · no AI or internet needed"}</p></div><button class="secondary" data-act="settings">Configure</button></div><p class="coachStyle">${styleText(state.profile)}</p><div class="tip">Suggestions are for ${formatted(selected)}. They won't change your routine until you apply them. This is not medical advice.</div><div class="chat" id="chatLog">${messages.length ? messages.map((m) => `<div class="bubble ${m.role === "user" ? "user" : ""}">${esc(m.text)}</div>`).join("") : '<div class="bubble">Hi! Want to make today’s workout shorter or easier? I can help adapt it to your equipment and energy.</div>'}${busy ? '<div class="bubble">Planning your session… The first reply can take a minute.</div>' : ""}</div>
 ${proposal ? `<div class="proposal"><h3>Suggested routine</h3>${scopeLabel()}<ul>${proposal.length ? proposal.map((x) => `<li><button class="link" data-guide="${x.id}" data-tempo="${x.tempo || "normal"}">${esc(catalog[x.id].name)}</button> — ${dose(x)}${x.tempo === "slow" ? " · slow" : x.tempo === "pause" ? " · pause" : ""}</li>`).join("") : "<li>Rest day</li>"}</ul><p>Applying replaces the selected routine and resets its checkmarks and weights. Other logs stay intact.</p><div class="chips">${pendingStyle?.scope === "weeks" ? "" : '<button class="primary" data-act="apply">' + (pendingStyle?.scope === "save" ? "Apply & update Profile" : "Apply this day only") + "</button>"}${(!pendingStyle || pendingStyle.scope === "weeks") && selected >= today() && !/pain|injur|dizz|chest (?:pressure|tight|hurt|ache|discomfort)|faint|breathless|sick/i.test(messages.filter((m) => m.role === "user").at(-1)?.text || "") ? '<button class="secondary" data-act="replan">Review coming weeks</button>' : ""}<button class="secondary" data-act="dismiss">Dismiss</button></div></div>` : ""}
 <div class="chips">${["I only have 15 minutes", "Make it easier", "Switch to cycling", "Give me a rest day", "Use bodyweight only"].map((t) => `<button class="secondary" data-act="prompt" data-prompt="${esc(t)}" ${busy ? "disabled" : ""}>${t}</button>`).join("")}</div><form id="chatForm"><textarea id="prompt" rows="3" maxlength="1000" required placeholder="Ask to adjust your workout…"></textarea><button class="primary" type="submit" style="margin-top:9px" ${busy ? "disabled" : ""}>Send message</button></form></section><div class="stack"><div class="card milestones"><div class="card-head"><h2>Next milestone</h2></div>${journey()}${badgeShelf(progressFor(), true)}</div><section class="card"><h2>Current routine</h2><p>${planName(getDay())}</p>${
   getDay()
     .plan.map(
       (x) =>
         `<div class="history-row"><span>${esc(catalog[x.id].name)}</span><strong>${dose(x)}</strong></div>`,
     )
     .join("") || "<p>Rest day.</p>"
 }</section>${memoryPanel()}<section class="card"><h2>Free & private</h2><p>Offline mode uses simple, predictable rules. Enable Ollama in Profile for free local conversational AI. No paid API key required.</p><button class="secondary" data-act="settings">AI settings</button></section></div></div>`;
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
    `<div class="preferences"><section class="card setting"><h2>Personal goals</h2><p>Start with a manageable amount of movement and increase gradually.</p><form id="settingsForm"><label>Your name<input id="profileName" maxlength="50" value="${esc(p.name)}"></label><label>Daily active minutes target<input id="goal" type="number" min="5" max="120" required value="${p.goal}"></label><label>Weekly strength sessions target<input id="weekly" type="number" min="1" max="6" required value="${p.weekly}"></label><p style="font-size:12px">The starting schedule is three strength days per week. Targets are for tracking, not automatic increases. Edit each day as needed.</p><button class="primary" type="submit">Save goals</button></form></section>
 <section class="card setting"><h2>Workout companion</h2><p>Use instant offline suggestions or a downloaded local language model.</p><label>Mode<select id="mode"><option value="offline" ${p.mode === "offline" ? "selected" : ""}>Offline coach (built-in rules)</option><option value="ai" ${p.mode === "ai" ? "selected" : ""}>Local AI (Ollama)</option></select></label><label>Ollama model<select id="model"><option value="">Select an installed model</option>${[...new Set([...models, ...(p.model ? [p.model] : [])])].map((m) => `<option value="${esc(m)}" ${m === p.model ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label><button class="secondary" data-act="refresh-models">Refresh models</button><p id="connectionStatus">${connected ? "Available · " + models.length + " local model(s) found" : "Not connected / not checked"}</p><div class="tip">${typeof desktop !== "undefined" && desktop && models.length ? "Your AI starts with your first message and shuts down after 90 seconds of inactivity. Switch AI off to release it immediately." : 'Install <a href="https://ollama.com/download" target="_blank" rel="noopener">Ollama</a>, then run <code>ollama pull gemma3:1b</code> in a terminal. Keep Ollama running, check the connection here, and choose the downloaded model. Larger local models may give better answers but need more RAM. No chat data is sent to an external AI service by Momentum.'}</div></section>
 <section class="card setting"><h2>Your data</h2>${typeof ownerPC !== "undefined" && ownerPC ? '<p class="tip" id="backupHealth">' + esc(checkpointText()) + "</p>" : ""}<p>Your account saves to the host PC. Use one device at a time and export backups regularly. Your private Journal stays separate from fitness backups and resets. Choose Account to sign out or change your password.</p><div class="actions"><button class="secondary" data-act="export">Export JSON backup</button><button class="secondary" data-act="import">Import backup</button><input type="file" id="importFile" accept="application/json,.json" hidden><button class="danger" data-act="erase">Reset fitness data</button></div></section></div>`
  );
}
