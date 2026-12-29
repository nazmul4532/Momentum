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
function exerciseRow(x, i) {
  const name = esc(catalog[x.id].name);
  const tempo =
    x.tempo === "slow" ? " · Slow" : x.tempo === "pause" ? " · Pause" : "";
  const weighted = catalog[x.id].group.includes("Dumbbell");
  return `<div class="exercise ${x.done ? "done" : ""}">
 <button class="check" aria-label="${x.done ? "Mark incomplete" : "Complete"} ${name}" aria-pressed="${x.done}" data-act="toggle" data-i="${i}">${x.done ? "✓" : ""}</button>
 <button class="thumb" data-guide="${x.id}" data-tempo="${x.tempo || "normal"}" aria-label="Guide for ${name}">${pose(x.id, 1)}<span>Guide ↗</span></button>
 <div class="moveInfo"><h3 title="${esc(catalog[x.id].cue)}">${name}</h3>
 <strong>${dose(x)}${tempo}</strong>
 ${x.logged ? `<small>${duration(x.logged)} tracked</small>` : ""}
 <p>${esc(cues[x.id][0])}</p></div>
 ${weighted ? `<label class="loadField"><input aria-label="Weight per dumbbell in kg for ${name}" data-kg="${i}" type="number" inputmode="decimal" min="0" max="200" step="0.5" value="${esc(x.kg)}">kg each</label>` : ""}
 </div>`;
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
        `<button class="day ${k === selected ? "selected" : ""} ${isSession(getDay(k)) ? "logged" : ""}" aria-pressed="${k === selected}" data-act="day" data-date="${k}" ${k === today() ? 'aria-current="date"' : ""}><span>${formatted(k, { weekday: "short" })}</span> <strong>${parseDate(k).getDate()}</strong><em class="visuallyHidden"> ${formatted(k, { month: "long", year: "numeric" })}${isSession(getDay(k)) ? ", completed" : ""}</em><i aria-hidden="true">${isSession(getDay(k)) ? "✓" : ""}</i></button>`,
    )
    .join("")}</div>
 <section class="hero"><div><small>${finished ? "✓ Workout complete" : d.source === "ai" ? "AI workout" : selected === today() ? "Today’s plan" : "Selected day"}</small>
 <h2>${planName(d)}</h2>
 <p>${next ? esc(catalog[next.id].name) + " · " + dose(next) : finished ? "All done. Take a moment to cool down." : "Enjoy a quiet day. Your next workout can wait."}</p>
 <div class="hero-actions"><button class="primary" data-act="${next ? "session" : finished ? "focus-workout" : "edit"}">${next ? (done || timedLog(d) ? "Resume workout" : "Begin workout") + " &nbsp; →" : finished ? "Review workout" : "Customize day"}</button><button class="ghost" data-act="plan-week">Plan my week</button></div></div>
 ${heroBuddy()}</section>
<div class="quickline"><span><b>${done}/${total}</b> exercises</span><span><b>${m}/${state.profile.goal}</b> min</span><span><b>${weekly}/${state.profile.weekly}</b> strength this week</span></div>
 ${dailyLink()}
 <div class="layout daily"><div class="stack day-main"><section class="card" id="workout"><div class="card-head"><div><h2>Workout routine</h2><b class="elapsed">◷ ${timeLabel(d)} tracked</b></div><button class="secondary" data-act="edit">Edit routine</button></div>
 ${d.plan.length ? d.plan.map(exerciseRow).join("") : '<div class="empty">Rest day. No exercises scheduled.</div>'}
 <button class="link changeWorkout" data-act="coach">Adjust with Coach →</button><div class="tip">Strength days · Warm up 5 min. Start light and rest 60–90 sec between sets. Stop for pain, dizziness or unusual breathlessness.</div></section>
 ${completed(d) || timedLog(d) ? effortPicker(d) : ""} ${total < 4 ? dailyGoals(d, m, total, done) : ""}<section class="card"><h2>Workout notes</h2><form id="noteForm"><label class="caption">How did today feel?<textarea id="note" rows="2" maxlength="2000" placeholder="Energy, soreness, or anything worth remembering…">${esc(noteDrafts.get(selected) ?? d.note)}</textarea></label><div class="noteActions"><button class="secondary" type="submit">Save note</button><span id="noteStatus" role="status">${noteDrafts.has(selected) ? "Unsaved draft" : ""}</span></div></form></section>
 </div><div class="stack"><div class="card milestones"><div class="card-head"><h2>Next milestone</h2></div>${journey()}${badgeShelf(progressFor(), true)}</div>${weekPanel()}${total >= 4 ? dailyGoals(d, m, total, done) : ""}</div></div>`;
}
function dailyGoals(d, m, total, done) {
  return `<section class="card goals"><div class="card-head"><div><h2>Daily goals</h2></div></div><label><input type="checkbox" disabled ${m >= state.profile.goal ? "checked" : ""}><span>Movement goal<small>${m} of ${state.profile.goal} minutes</small></span></label><label><input type="checkbox" disabled ${isSession(d) ? "checked" : ""}><span>${total ? "Workout" : "Rest day"}<small>${total ? done + " of " + total + " exercises" : "No workout required"}</small></span></label><label><input type="checkbox" id="recovery" ${d.recovery ? "checked" : ""}><span>Recovery & self-care</span></label><form class="field" id="minutesForm"><label>Untracked minutes<input id="extraMinutes" type="number" min="0" max="600" required value="${d.extra}" aria-label="Additional active minutes not included in workout"></label><button class="secondary" type="submit">Save</button></form></section>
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
  return `<div class="stats">${stat("7-day movement", sum, "min", ratio(sum, state.profile.goal * 7), "Ending " + formatted(selected, { month: "short", day: "numeric" }))}${stat("7-day workouts", sessions, "sessions", ratio(sessions, 7), "Fully completed routines")}${stat("Active days", values.filter((x) => x > 0).length, "/ 7", ratio(values.filter((x) => x > 0).length, 7), "Any logged activity")}</div><section class="card"><div class="card-head"><div><h2>Daily minutes</h2></div></div><div class="history-bars">${ks.map((k, i) => `<div class="history-col"><b>${values[i]}</b><div class="track" title="${values[i]} minutes"><i style="height:${ratio(values[i], max)}%"></i></div><span>${formatted(k, { weekday: "short" })}</span></div>`).join("")}</div></section><div class="progress-extras">${weightCard()}<section class="card"><h2>Achievements</h2>${journey()}${badgeShelf(progressFor(), true)}</section></div><section class="card history-list"><h2>Workout history</h2><h3 class="elapsed">${timeLabel({ sessions: ks.flatMap((k) => getDay(k).sessions || []) })} tracked in 7 days</h3>${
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
function coachText(m) {
  const text = esc(m.text);
  if (!m.chat || m.role !== "assistant") return text;
  return text
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?]|$)/g, "$1<em>$2</em>");
}
function renderCoach() {
  const model =
    state.profile.mode === "ai"
      ? state.profile.model || "Choose a model"
      : "Offline workout coach";
  return `<div class="coachTools">${state.profile.mode === "offline" ? '<button class="primary" data-act="enable-chat">Turn on local AI</button>' : ""}<details class="coachContext"><summary>${esc(model)} · Details</summary><p>${esc(styleText(state.profile))}</p>
 <p>${esc(routineText(getDay().plan))}</p>${memoryPanel()}<p>Auto can show progress, badges, guides, checklists and flashcards. Chat gives plain replies. Suggestions fill a draft for you to review.</p></details>${messages.length && !busy ? '<button class="link" data-act="clear-chat">New chat</button>' : ""}</div><small role="status" id="chatHint" hidden></small>
 <div id="chatLog" role="log">${messages.length ? messages.map((m, i) => `<div class="bubble ${m.role === "user" ? "user" : ""}">${coachText(m)}${m.role === "user" && state.personal?.enabled ? `<button class="remember" data-remember="${i}">Remember</button>` : ""}${companionExtras(m, i)}</div>`).join("") : state.profile.mode === "ai" ? '<div class="bubble">What’s on your mind? Ask anything, or try one of these.</div>' : '<div class="bubble">Try “Show my progress” or “Show wall push-ups” offline. Turn on local AI for open chat.</div>'}
 ${busy ? '<div class="bubble thinking" role="status"><span class="typing" aria-hidden="true"><i></i><i></i><i></i></span>Thinking…<small>Feel free to minimize Coach.</small></div>' : ""}</div>
 ${schedulePreview()}
 ${proposal ? `<div class="proposal"><h3>Suggested routine</h3>${scopeLabel()}<ul>${proposal.length ? proposal.map((x) => `<li><button class="link" data-guide="${x.id}" data-tempo="${x.tempo || "normal"}">${esc(catalog[x.id].name)}</button> — ${dose(x)}${x.tempo === "slow" ? " · slow" : x.tempo === "pause" ? " · pause" : ""}</li>`).join("") : "<li>Rest day</li>"}</ul><p>Replacing this routine clears its checkmarks and weights.</p><div class="chips">${pendingStyle?.scope === "weeks" ? "" : '<button class="primary" data-act="apply">' + (pendingStyle?.scope === "save" ? "Apply & update Profile" : "Apply to this day") + "</button>"}${(!pendingStyle || pendingStyle.scope === "weeks") && selected >= today() && !/pain|injur|dizz|chest (?:pressure|tight|hurt|ache|discomfort)|faint|breathless|sick/i.test(messages.filter((m) => !m.chat && m.role === "user").at(-1)?.text || "") ? '<button class="secondary" data-act="replan">Review coming weeks</button>' : ""}<button class="secondary" data-act="dismiss">Dismiss</button></div></div>` : ""}
 ${
   !messages.length && !busy && !proposal && !currentSchedule()
     ? `<div class="chips quickPrompts">${[
         ...(state.profile.mode === "ai"
           ? [
               [
                 "Think it through",
                 "Help me think through a decision. Ask me one question at a time.",
               ],
               [
                 "My progress",
                 "Compare my last seven days of training to the previous seven.",
               ],
               [
                 "Practice a topic",
                 "Help me study with flashcards. Ask which topic first.",
               ],
               [
                 "Make a checklist",
                 "Help me make a checklist. Ask what it’s for first.",
               ],
             ]
           : []),
         ["Plan 5 days", "Plan the next 5 days"],
         ["15 minutes", "I only have 15 minutes"],
       ]
         .map(
           ([label, t]) =>
             `<button class="secondary" data-act="prompt" data-prompt="${esc(t)}" ${busy ? "disabled" : ""}>${label}</button>`,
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
    `<div class="personalLinks"><button class="secondary" data-personal="goals">Goals & check-in</button><button class="secondary" data-personal="buddy">Coach preferences</button><button class="secondary" data-personal="reminders">Reminders</button></div>` +
    `<div class="preferences"><section class="card setting"><h2>Personal goals</h2><form id="settingsForm"><label>Your name<input id="profileName" maxlength="50" value="${esc(p.name)}"></label><label>Active minutes per day<input id="goal" type="number" min="5" max="120" required value="${p.goal}"></label><label>Strength sessions per week<input id="weekly" type="number" min="1" max="6" required value="${p.weekly}"></label><p style="font-size:12px">The starter plan has 3 strength days. Goals track progress.</p><button class="primary" type="submit">Save goals</button></form></section>
 <section class="card setting"><h2>Workout companion</h2><label>Mode<select id="mode"><option value="offline" ${p.mode === "offline" ? "selected" : ""}>Offline coach</option><option value="ai" ${p.mode === "ai" ? "selected" : ""}>Local AI (Ollama)</option></select></label><label>Ollama model<select id="model"><option value="">Choose a model</option>${[...new Set([...models, ...(p.model ? [p.model] : [])])].map((m) => `<option value="${esc(m)}" ${m === p.model ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label><button class="secondary" data-act="refresh-models">Refresh models</button><p id="connectionStatus">${connected ? models.length + (models.length === 1 ? " model" : " models") : "No connection yet"}</p><p class="coachPrivacy">AI runs on your PC. Chats stay local.</p>
 ${typeof desktop !== "undefined" && desktop && models.length ? "<p>AI sleeps after 90 seconds idle.</p>" : '<details class="setupHelp"><summary>Set up local AI</summary><ol><li>Install <a href="https://ollama.com/download" target="_blank" rel="noopener">Ollama</a> on your PC.</li><li>Run <code>ollama pull gemma3:1b</code> in a terminal.</li><li>Start Ollama, refresh models and select Gemma.</li></ol></details>'}</section>
 <section class="card setting"><h2>Your data</h2>${typeof ownerPC !== "undefined" && ownerPC ? '<p class="tip" id="backupHealth">' + esc(checkpointText()) + "</p>" : ""}<p>Saved on your PC. Edit on one device at a time. Fitness exports and resets exclude your private Journal.</p><div class="actions"><button class="secondary" data-act="export">Export JSON backup</button><button class="secondary" data-act="import">Import backup</button><input type="file" id="importFile" accept="application/json,.json" hidden><button class="danger" data-act="erase">Reset fitness data</button></div></section></div>`
  );
}
