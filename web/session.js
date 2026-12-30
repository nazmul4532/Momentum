"use strict";
const session = el("session");
let stepTime = 0,
  ticker,
  index,
  setNo,
  intervalStart = 0,
  remaining,
  record,
  limit;
let stage = "",
  soundOn = true,
  wakeLock = null,
  sessionDate,
  clockEnded = false;
function duration(ms) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 60), seconds % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}
async function keepAwake() {
  if (!state.profile.awake) return;
  if (!navigator.wakeLock || wakeLock || !record || document.hidden) return;
  try {
    const lock = await navigator.wakeLock.request("screen");
    if (!record || wakeLock) {
      lock.release();
      return;
    }
    wakeLock = lock;
    lock.onrelease = () => {
      if (wakeLock === lock) wakeLock = null;
    };
  } catch {}
}
function sessionHead(label, timed = false) {
  return `<div class="modal-head"><small>${label}</small>${timed ? '<strong id="clock"></strong>' : ""}<button class="close" data-step="exit" aria-label="${stage === "recap" || stage === "check" ? "Close" : "Close and save"}">×</button></div>`;
}
function soundToggle() {
  if (!state.profile.cueLevel) return "<small>Timer muted in My profile</small>";
  return `<button class="link" data-step="bell" aria-pressed="${soundOn}">Timer sound ${soundOn ? "on" : "off"}</button>`;
}
function savedStep(d) {
  const s = d.resume;
  if (!s || !["warm","move","rest","cool","bonus"].includes(s.stage) ||
      !Number.isSafeInteger(s.elapsed) || s.elapsed < 0 || s.elapsed > 86400000)
    return null;
  const next = d.plan.findIndex(x => !x.done);
  if (!d.plan.length || s.index !== next) return null;
  if (next < 0) return ["cool","bonus"].includes(s.stage) ? s : null;
  const x = d.plan[next];
  return !["cool","bonus"].includes(s.stage) && x.id === s.id &&
    (x.completedSets || 0) === s.set && !!x.sideTwo === s.side ? s : null;
}
function checkpointStep() {
  const d = getDay(sessionDate);
  const x = d.plan[index];
  d.resume = {stage,index,elapsed:stepTime,id:x?.id || "",
    ...(stage === "rest" ? {restMs:limit} : {}),
    set:x?.completedSets || 0,side:!!x?.sideTwo};
}
function startSession() {
  const d = getDay();
  index = d.plan.findIndex((x) => !x.done);
  const checkpoint = savedStep(d);
  if (index < 0 && !checkpoint) return;
  sessionDate = selected;
  stage = "preview";
  const first = d.plan[index];
  const plannedWarm =
    index === 0 &&
    ["walk", "marchup", "march", "cycle"].includes(first.id) &&
    first.minutes >= 5;
  const resume = checkpoint || completed(d) || timedLog(d);
  session.innerHTML =
    sessionHead("Before you begin") +
    `<h2 id="moveName" tabindex="-1">${planName(d)}</h2>
 <p>${formatted(selected)} · ${d.plan.length - completed(d)} left</p>
 ${checkpoint ? `<div class="tip">Saved at ${duration(checkpoint.elapsed)} · ${checkpoint.stage === "move" ? esc(catalog[first.id].name) + " · Set " + (checkpoint.set + 1) : ({warm:"Warm-up",cool:"Cool down",rest:"Rest",bonus:"Extra walk"})[checkpoint.stage]}. Time away is excluded.</div>` : ""}
 <ol class="lineup">${d.plan.map((x, i) => `<li>
   <div><button class="link" data-guide="${x.id}">${esc(catalog[x.id].name)}</button>
   <b>${x.done ? "✓ Done" : dose(x)}</b></div>
   ${x.done ? "" : loadField(x, i, sessionDate)}
 </li>`).join("")}</ol>
 <div class="tip">${resume ? "After a long break, warm up again." : plannedWarm ? "Start easy. The first 5 minutes are your warm-up." : "Warm up gently for 5 minutes."}</div>
 <div class="step-actions">${plannedWarm && !resume ? "" : '<button data-step="warm" class="secondary">Warm up · 5 min</button>'}<button class="primary" data-step="go">${resume ? "Resume session" : plannedWarm ? "Start warm-up" : "Already warm · Start"}</button></div>
 ${!resume ? '<button class="link" data-step="change">Change workout</button>' : ""}
 <div>${soundToggle()}</div>${musicBar()}`;
  session.showModal();
  el("moveName").focus({ preventScroll: true });
  session.scrollTop = 0;
}
function beginRecord() {
  if (record) return;
  window.beginWorkoutMusic();
  if (soundOn && state.profile.cueLevel) workoutAudio.unlock();
  const d = writeDay(sessionDate);
  d.sessions ??= [];
  record = { start: Date.now(), work: 0, rest: 0 };
  d.sessions.push(record);
  keepAwake();
}
function stopClock() {
  clearInterval(ticker);
  ticker = null;
  if (intervalStart) commitTime();
  workoutAudio.cancel();
}
function commitTime(keepRunning = false, now = Date.now()) {
  if (!intervalStart || !record) return;
  const elapsed = Math.max(0, now - intervalStart);
  const used = limit ? Math.min(remaining, elapsed) : elapsed;
  stepTime += used;
  record[stage === "rest" ? "rest" : "work"] += used;
  if (stage === "move") {
    const x = getDay(sessionDate).plan[index];
    x.logged = (x.logged || 0) + used;
    if (limit) x.part = (x.part || 0) + used;
  }
  remaining = Math.max(0, remaining - used);
  checkpointStep();
  // Move the time origin forward without restarting the scheduled audio cue.
  intervalStart = keepRunning ? now : 0;
  if (!keepRunning && (!limit || remaining > 0)) workoutAudio.cancel();
  persist();
}
function finishRecord(keepStep = false) {
  if (!record) return;
  stopClock();
  window.endWorkoutMusic();
  if (!keepStep) delete getDay(sessionDate).resume;
  record.end = Date.now();
  if (!record.work && !record.rest) getDay(sessionDate).sessions.pop();
  record = null;
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  persist();
  render();
}
function endSession() {
  finishRecord();
  stage = "";
  if (session.open) session.close();
}
function startClock() {
  if (intervalStart || clockEnded) return;
  if (soundOn && state.profile.cueLevel) workoutAudio.unlock();
  intervalStart = Date.now();
  if (soundOn && limit) workoutAudio.cue(remaining);
  session.querySelector('[data-step="timer"]').textContent = "Pause";
  updateClock();
}
function updateClock() {
  if (!record || clockEnded || !el("clock")) return;
  const now = Date.now();
  let elapsed = intervalStart ? Math.max(0, now - intervalStart) : 0;
  if (elapsed >= 15000 && (!limit || elapsed < remaining)) {
    commitTime(true, now);
    elapsed = 0;
  }
  const live = limit ? Math.min(remaining, elapsed) : elapsed;
  el("totalElapsed").textContent = duration(record.work + (stage === "rest" ? 0 : live));
  el("clock").textContent = limit
    ? duration(Math.max(0, remaining - live + 999))
    : duration(stepTime + live);
  if (limit) el("timeBar").value = limit - remaining + live;
  if (limit && live >= remaining && !clockEnded) {
    commitTime();
    clockEnded = true;
    clearInterval(ticker);
    el("clock").textContent = stage === "rest" ? "Ready?" : "Time’s up";
    el("clockStatus").textContent =
      stage === "rest"
        ? "Start when you’re ready."
        : "Timer finished. Confirm to continue.";
    const transferFocus = document.activeElement?.matches(
      '[data-step="timer"],[data-step="early"]',
    );
    session.querySelector('[data-step="timer"]').hidden = true;
    const early = session.querySelector('[data-step="early"]');
    if (early) early.hidden = true;
    const next = session.querySelector('[data-step="done"]');
    next.disabled = false;
    if (transferFocus) next.focus();
  }
}
function extendRest() {
  if (stage !== "rest" || !record) return;
  updateClock();
  const restart = clockEnded;
  const running = !!intervalStart;
  limit += 10000;
  remaining += 10000;
  el("timeBar").max = limit;
  el("restTotal").textContent = duration(limit) + " total";
  if (running) commitTime(true);
  else {
    checkpointStep();
    persist();
  }
  if (restart) {
    clockEnded = false;
    session.querySelector('[data-step="timer"]').hidden = false;
    el("clockStatus").textContent = "Start when you’re ready.";
    ticker = setInterval(updateClock, 150);
    startClock();
  } else {
    if (running && soundOn) workoutAudio.cue(remaining);
    updateClock();
  }
}
function showStage(next, auto = true, resumeTime = 0, savedRestMs = 0) {
  stopClock();
  stage = next;
  clockEnded = false;
  stepTime = resumeTime;
  const d = getDay(sessionDate),
    x = d.plan[index],
    active = stage === "move",
    rest = stage === "rest",
    warm = stage === "warm",
    bonus = stage === "bonus";
  const c = active ? catalog[x.id] : null;
  const bilateral = c?.type === "hold" && c.side;
  setNo = active || rest ? (x.completedSets || 0) + 1 : 1;
  limit = active
    ? exerciseSeconds(x) * 1000
    : rest
      ? (Number.isSafeInteger(savedRestMs) && savedRestMs >= 30000 && savedRestMs <= 86400000
        ? savedRestMs : state.profile.restSeconds * 1000)
      : bonus
        ? 120000
        : 300000;
  remaining = Math.max(0, limit - (active ? (x.part || 0) : resumeTime));
  checkpointStep();
  persist();
  const title = active
    ? c.name
    : rest
      ? "Rest break"
      : warm
        ? "Warm up"
        : bonus
          ? "Easy movement"
          : "Cool down";
  const instruction = active
    ? cues[x.id][1] + " " + cues[x.id][2]
    : rest
      ? "Up next · " + catalog[x.id].name + " · " + dose(x)
      : warm
        ? "March gently, then add easy side steps. Gradually build your pace."
        : bonus
          ? "Take an easy walk or march if you feel comfortable."
          : "Walk or march gently. Slow down gradually and let your breathing settle.";
  const done = active
    ? bilateral && !x.sideTwo
      ? "Switch sides"
      : setNo < x.sets
        ? "Finish set"
        : "Complete exercise"
    : rest
      ? "Start next set"
      : warm
        ? "Begin exercises"
        : bonus
          ? "Finish"
          : "Check in";
  const doseLabel = !active
    ? duration(limit)
    : x.minutes
      ? dose(x)
      : "Set " +
        setNo +
        " of " +
        x.sets +
        " · " +
        x.reps +
        (usesSeconds(x)
          ? bilateral
            ? x.sideTwo
              ? " sec · Other side"
              : " sec · First side"
            : " seconds"
          : c.side
            ? " reps per side"
            : " reps");
  session.innerHTML =
    sessionHead(
      `${completed(d)} / ${d.plan.length} done · <span id="totalElapsed"></span> active`, true,
    ) +
    `
 <h2 id="moveName" tabindex="-1">${esc(title)}</h2>
 ${rest ? `<div class="restTools"><b class="set-label" id="restTotal" aria-live="polite">${doseLabel} total</b>
   <button class="secondary" data-step="extend" aria-label="Add 10 seconds to this rest">+10 sec</button></div>` : `<b class="set-label">${doseLabel}</b>`}
 ${rest ? catArt(progressFor()) : demoGuide(active ? x.id : "marchup", active ? x.tempo : "normal")}
 <p>${esc(instruction)}</p>
 ${active ? loadField(x, index, sessionDate) : ""}
 ${limit ? `<progress aria-label="Elapsed time" id="timeBar" max="${limit}" value="0"></progress>` : ""}
 <small id="clockStatus" role="status">${limit ? (rest ? "Start when you’re ready." : "Countdown · Keep this page open.") : "Count your reps. Confirm when you finish."}</small>
 <div class="step-actions"><button class="secondary" data-step="timer">${auto ? "Pause" : "Start other side"}</button>
 <button class="primary" data-step="done" ${active && limit ? "disabled" : ""}>${rest && setNo === 1 ? "Start next exercise" : done}</button></div>
 ${active && limit ? '<button class="link" data-step="early">Finish early</button>' : ""}
 ${soundToggle()} <button class="link" data-step="exit">Save & end</button>${musicBar()}`;
  autoDemo(session);
  ticker = setInterval(updateClock, 150);
  if (auto && (!limit || remaining > 0)) startClock();
  else updateClock();
  el("moveName").focus({ preventScroll: true });
  session.scrollTop = 0;
}
function completeMove() {
  const d = writeDay(sessionDate),
    x = d.plan[index],
    c = catalog[x.id];
  x.part = 0;
  if (c.type === "hold" && c.side && !x.sideTwo) {
    x.sideTwo = true;
    persist();
    return showStage("move", false);
  }
  x.sideTwo = false;
  if (setNo < x.sets) {
    x.completedSets = setNo;
    persist();
    return showStage("rest");
  }
  x.done = true;
  x.completedSets = 0;
  persist();
  index = d.plan.findIndex((m) => !m.done);
  if (index < 0) {
    render();
    celebrate();
    return showStage("cool");
  }
  showStage("rest");
}

function nextOpenDay() {
  const from = sessionDate < today() ? today() : sessionDate;
  for (let i = 1; i <= 28; i++) {
    const k = shift(from, i);
    if (!protectPlan(state.days[k]) && getDay(k).plan.length) return k;
  }
}
function showCompletionNote() {
  sessionDate = selected;
  stage = "recap";
  session.innerHTML =
    sessionHead(formatted(sessionDate)) +
    `<h2 id="moveName" tabindex="-1">Workout complete!</h2>
     ${workoutNoteForm(sessionDate, true)}
     <div class="step-actions"><button class="primary" data-step="exit">Done</button></div>`;
  session.showModal();
  el("moveName").focus({ preventScroll: true });
  session.scrollTop = 0;
}
function finishCheck() {
  finishRecord();
  stage = "check";
  const d = getDay(sessionDate);
  session.innerHTML =
    sessionHead("After your workout") +
    `<h2 id="moveName" tabindex="-1">How did that feel?</h2>
 <p>${completed(d)} exercises · ${clockLabel(timedLog(d, "work"))} guided · ${clockLabel(timedLog(d, "rest"))} rest</p>
 <div class="ratings">${efforts.map((v, i) => `<button class="secondary" data-rate="${v}" aria-pressed="${d.effort === v}">${["Too easy", "Just right", "Too hard"][i]}</button>`).join("")}</div>
 <p id="responseNote" role="status"></p>
 ${workoutNoteForm(sessionDate, true)}
 <label class="feedbackField">Training preference<select id="trainingPreference"><option value="">No preference</option>${trainingPreferences.map((v) => `<option>${v}</option>`).join("")}</select></label>
 <label class="feedbackField">Anything else you want ${buddyName()} to change?<textarea id="trainingRequest" rows="2" maxlength="360" placeholder="Optional · More leg work, shorter sets…"></textarea></label>
 <small>Freehand only and No jumping also update Profile. Your message goes to ${buddyName()} when you request a plan.</small>
 <div class="step-actions"><button class="primary" data-step="suggest">Preview next workout</button><button class="secondary" data-step="exit">Done</button></div>
 <button class="link" data-step="bonus">Something else today? · 2 min easy walk</button>`;
  el("trainingPreference").value = d.preference ?? coachingMemory().preference;
  el("trainingPreference").onchange = (e) => {
    d.preference = e.target.value;
    if (d.preference === "Freehand only") {
      Object.assign(
        state.profile,
        selectedStyle({ ...state.profile, equipment: ["Freehand"] }),
      );
    }
    if (d.preference === "No jumping") state.profile.quiet = true;
    persist();
  };
  updateFeedback();
  el("moveName").focus({ preventScroll: true });
  session.scrollTop = 0;
}
function updateFeedback() {
  const d = getDay(sessionDate);
  el("responseNote").textContent =
    {
      easy: "Try a little more next time, keeping the same weights.",
      steady: "Keep the same level of effort and vary the movements.",
      hard: "Let’s ease back and leave time for recovery.",
    }[d.effort] || "Rate this workout to help " + buddyLabel() + " plan the next one.";
  for (const b of session.querySelectorAll("[data-rate]"))
    b.setAttribute("aria-pressed", b.dataset.rate === d.effort);
  session.querySelector('[data-step="bonus"]').hidden = d.effort === "hard";
}
function requestNext() {
  const day = nextOpenDay(),
    d = getDay(sessionDate);
  if (!day) {
    el("responseNote").textContent =
      "The next four weeks are already reserved. Your feedback is saved.";
    return;
  }
  const note = el("trainingRequest").value.trim();
  const preference = d.preference ?? coachingMemory().preference;
  const request =
    "Please adjust this next scheduled workout. My last workout felt " +
    ({ easy: "too easy", hard: "too hard", steady: "just right" }[d.effort] ||
      "unrated") +
    ". " +
    preference +
    " " +
    note;
  endSession();
  setDate(day);
  navigate("coach");
  sendCoach(request, { d, note });
}
session.oncancel = (e) => {
  e.preventDefault();
  endSession();
};
session.onclose = () => {
  if (!session.open) {
    finishRecord();
    if (document.activeElement === document.body && view === "today")
      document
        .querySelector(".hero-actions button")
        ?.focus({ preventScroll: true });
  }
};
window.addEventListener("pagehide", () => {
  finishRecord(true);
  endSession();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && intervalStart && record) {
    updateClock();
    if (intervalStart && Date.now() > intervalStart) commitTime(true);
  } else if (!document.hidden && record) {
    keepAwake();
    updateClock();
  }
});
session.onclick = (e) => {
  const { step, rate } = e.target.dataset;
  if (rate && stage === "check" && efforts.includes(rate)) {
    writeDay(sessionDate).effort = rate;
    persist();
    render();
    updateFeedback();
    return;
  }
  if (!step) return;
  if (step === "exit") return endSession();
  if (step === "change") {
    endSession();
    navigate("coach");
    el("prompt").focus();
    return;
  }
  if (step === "suggest") return requestNext();
  if (step === "bell") {
    soundOn = !soundOn;
    e.target.textContent = "Timer sound " + (soundOn ? "on" : "off");
    e.target.setAttribute("aria-pressed", soundOn);
    workoutAudio.cancel();
    if (soundOn) {
      workoutAudio.unlock();
      const left = intervalStart && limit ? Math.max(0, remaining - (Date.now() - intervalStart)) : null;
      if (left === null || left > 650) workoutAudio.preview();
      if (left !== null) workoutAudio.cue(left);
    }
    return;
  }
  if (["go", "warm", "bonus"].includes(step)) {
    beginRecord();
    const saved = step === "go" && stage === "preview" && savedStep(getDay(sessionDate));
    if (saved) return showStage(saved.stage, true, saved.elapsed, saved.restMs);
    return showStage(step === "go" ? "move" : step);
  }
  if (step === "extend") return extendRest();
  if (step === "timer") {
    if (intervalStart) {
      commitTime();
      e.target.textContent = "Resume";
      updateClock();
    } else startClock();
    return;
  }
  if (step === "early") {
    if (
      !confirm(
        "Count this shortened set as finished? Only elapsed time will be logged.",
      )
    )
      return;
  } else if (step !== "done") return;
  stopClock();
  if (stage === "move") return completeMove();
  if (stage === "warm" || stage === "rest") return showStage("move");
  if (stage === "cool" || stage === "bonus") return finishCheck();
};
