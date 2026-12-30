"use strict";
const blocks = {
  freehand: ["air", "kneepush", "bridge", "proney", "bird", "crunch"],
  legday: ["air", "bridge", "goodmorning", "donkey", "sumoair", "slide"],
  coreday: ["bird", "toetap", "crunch", "kneeside", "slide", "kneeplank"],
  armday: [
    "curl",
    "vraise",
    "triceps",
    "hammer",
    "lateralraise",
    "reversecurl",
  ],
  lightweights: [
    "suitcase",
    "floor",
    "row",
    "dbcalf",
    "neutralpress",
    "altcurl",
  ],
  stability: ["chair", "incline", "proneW", "sideleg", "calf", "kneeplank"],
  dumbbells: ["squat", "floor", "row", "rdl", "hammer", "lateralraise"],
  standing: ["chair", "wall", "row", "kickback", "legcurl", "front"],
  mat: ["bridge", "kneepush", "proneW", "reach", "toetap", "legreach"],
  gentle: ["chair", "wall", "hinge", "extend", "reach", "slide"],
  foundation: ["squat", "floor", "row", "rdl", "press", "plank"],
  supported: ["chair", "wall", "row", "bridge", "curl", "bird"],
  bodyweight: ["chair", "wall", "bridge", "bird", "plank"],
};
function adjustRoutine(plan, memory) {
  const used = new Set(plan.map((x) => x.id));
  return plan.map((x) => {
    if (x.done || x.logged || x.completedSets || x.part) return x;
    if (
      memory.preference === "Freehand only" &&
      catalog[x.id].equipment !== "Bodyweight"
    ) {
      const alternative = catalog[x.id].family?.find(
        (k) => catalog[k].equipment === "Bodyweight" && !used.has(k),
      );
      const next = blocks.freehand.concat(blocks.mat).find((k) => !used.has(k));
      x = x.minutes
        ? item("marchup", 1, 0, x.minutes)
        : alternative
          ? item(alternative, x.sets, x.reps)
          : item(next || "bird", 1, 6);
      used.add(x.id);
    }
    const previous = memory.progression?.[x.id];
    const advance =
      memory.readyForMore &&
      previous &&
      previous.kg === Number(x.kg) &&
      previous.sets === x.sets &&
      previous.tempo === (x.tempo || "normal") &&
      previous.minutes === x.minutes &&
      previous.reps === x.reps &&
      previous.timed === usesSeconds(x);
    if (x.minutes) {
      const delta =
        memory.scaleBack || memory.preference === "Shorter sessions"
          ? -Math.ceil(x.minutes / 4)
          : advance && plan.length === 1
            ? 1
            : 0;
      return { ...x, minutes: Math.min(30, Math.max(1, x.minutes + delta)) };
    }
    const seconds = usesSeconds(x);
    if (memory.scaleBack || memory.preference === "Shorter sessions")
      return {
        ...x,
        sets: 1,
        reps: Math.max(seconds ? 10 : 5, Math.floor(x.reps * 0.75)),
      };
    if (advance)
      return {
        ...x,
        reps: Math.min(seconds ? 60 : 15, x.reps + (seconds ? 5 : 1)),
      };
    return x;
  });
}
function buildRoutine(block, minutes) {
  const timed = (id, n) => item(id, 1, 0, n);
  if (Object.hasOwn(blocks, block)) {
    const count = minutes < 15 ? 3 : minutes < 20 ? 4 : 6;
    return [
      timed(
        [
          "bodyweight",
          "freehand",
          "legday",
          "coreday",
          "armday",
          "lightweights",
          "dumbbells",
          "mat",
          "standing",
          "stability",
        ].includes(block)
          ? "marchup"
          : block === "gentle"
            ? "march"
            : "walk",
        5,
      ),
      ...blocks[block]
        .slice(0, count)
        .map((id) =>
          item(
            id,
            1,
            catalog[id].type === "hold" ? 15 : catalog[id].side ? 6 : 10,
          ),
        ),
    ];
  }
  if (block === "lowimpact") {
    const n = Math.floor(minutes / 3);
    return [
      timed("marchup", n),
      timed("sidestep", n),
      timed("heel", minutes - 2 * n),
    ];
  }
  if (block === "mix")
    return [
      timed("walk", Math.ceil(minutes / 2)),
      timed("cycle", Math.floor(minutes / 2)),
    ];
  if (block === "rest") return [];
  const id = {
    walk: "walk",
    bike: "cycle",
    mobility: "mobility",
    stroll: "walk",
  }[block];
  if (!id) throw Error("Invalid program");
  return [
    timed(id, block === "mobility" ? 5 : block === "stroll" ? 10 : minutes),
  ];
}
let planning = false;
function weekStartControl(id) {
  return `<label>Week starts on<select id="${id}" name="weekStart">
    <option>Monday</option><option ${state.personal?.weekStart === "Sunday" ? "selected" : ""}>Sunday</option>
  </select></label>`;
}
function remainingWeek(start, weekStart) {
  return weekKeys(start, weekStart).filter((k) => k >= start);
}
function planRangeLabel(keys) {
  const label = (day) =>
    formatted(day, { weekday: "short", month: "short", day: "numeric" });
  return keys.length === 1 ? label(keys[0]) + " · 1 day" :
    label(keys[0]) + " to " + label(keys.at(-1)) + " · " + keys.length + " days";
}
function weekPanel() {
  const week = weekKeys();
  return `<section class="card planner"><div class="card-head"><div><h2>Weekly plan</h2><p>${formatted(week[0], { month: "short", day: "numeric" })} to ${formatted(week[6], { month: "short", day: "numeric" })}</p></div>
 <button class="secondary" data-act="plan-week">Plan my week</button></div>
 ${week
   .map((k) => {
     const d = getDay(k);
     return `<button data-act="open-day" data-date="${k}" class="weekline ${k === selected ? "picked" : ""}"><b>${formatted(k, { weekday: "short" })}</b><span>${planName(d)}</span><small>${isSession(d) ? "✓ Done" : d.source === "ai" ? "AI" : d.plan.length ? d.plan.length + (d.plan.length === 1 ? " move" : " moves") : "Rest"}</small></button>`;
   })
   .join("")}</section>`;
}
function openPlanner() {
  const dialog = el("planner");

  const ai = !aiBlock() && state.profile.mode === "ai" && state.profile.model;
  dialog.innerHTML = `<div class="modal-head"><h2>Plan my week</h2><button class="close" aria-label="Close" data-close>×</button></div>
 <form id="planOptions" class="setting">
 ${weekStartControl("planWeekStart")}
 <label>Plan from<input type="date" name="start" required min="${today()}" max="9999-12-25" value="${selected < today() ? today() : selected}"></label>
 <div class="weekStarts"><button class="secondary" type="button" data-start="${today()}">Today</button>
 <button class="secondary" type="button" data-start="" id="nextPlanWeek">Next week</button></div>
 <div id="planRange" aria-live="polite"></div>
 <div class="planTargets"><label>Session length<select name="minutes">${[10, 15, 20, 25, 30].map((n) => `<option ${n === Math.min(30, Math.max(10, Math.round(state.profile.goal / 5) * 5)) ? "selected" : ""} value="${n}">${n} min</option>`).join("")}</select></label>
 <label>Strength days/week<select name="strength">${[1, 2, 3].map((n) => `<option ${n === Math.min(state.profile.weekly, 3) ? "selected" : ""}>${n}</option>`).join("")}</select></label>
 </div>
 <label>Preference<select name="preference" aria-describedby="planStyle"><option value="profile">My profile</option><option>Balanced variety</option><option>More cycling</option><option>More walking</option><option>Bodyweight strength</option><option>Supported strength</option><option>Freehand</option><option>Dumbbells</option><option>Leg day</option><option>Arm workout</option><option>Core</option></select></label>
 <small id="planStyle">${esc(styleText(state.profile))}</small>
 <p>Completed workouts count. Edits and logs stay intact.</p>
 <footer><button class="primary" type="submit">${ai ? "Generate with AI" : "Build offline plan"}</button></footer></form><div id="weekResult" role="status"></div>`;
  dialog.showModal();
  dialog.scrollTop = 0;
  const form = el("planOptions"),
    field = form.elements.start;
  function update() {
    const boundary = form.elements.weekStart.value;
    el("nextPlanWeek").dataset.start = shift(weekKeys(today(), boundary)[0], 7);
    const valid =
      validDate(field.value) &&
      field.value >= today() &&
      field.value <= "9999-12-25";
    el("planRange").textContent = valid
      ? planRangeLabel(remainingWeek(field.value, boundary))
      : "Choose today or a later date.";
    for (const b of form.querySelectorAll("[data-start]"))
      b.setAttribute("aria-pressed", String(b.dataset.start === field.value));
  }
  form.elements.preference.onchange = () => {
    el("planStyle").hidden = form.elements.preference.value !== "profile";
  };
  form.elements.weekStart.onchange = field.oninput = update;
  form.onclick = (e) => {
    const b = e.target.closest("[data-start]");
    if (b) {
      field.value = b.dataset.start;
      update();
    }
  };
  update();
  form.onsubmit = generateWeek;
}
function lockedDay(k) {
  return k < today() || !!protectPlan(state.days[k]);
}
async function generateWeek(e) {
  e.preventDefault();
  if (planning) {
    notify("Wait for the current plan to finish");
    return;
  }
  const form = e.target,
    values = Object.fromEntries(new FormData(form)),
    start = values.start;
  if (!validDate(start) || start < today() || start > "9999-12-25") return;
  const memory = coachingMemory(today());
  const minutes =
      memory.scaleBack || memory.preference === "Shorter sessions"
        ? Math.max(10, +values.minutes - 5)
        : +values.minutes,
    n = +values.strength,
    pref = values.preference;
  let style = trainingStyle();
  if (pref !== "profile") {
    if (pref === "Freehand") style.equipment = ["Freehand"];
    if (pref === "Dumbbells") style.equipment = ["Dumbbells"];
    if (pref === "Supported strength")
      style.equipment = ["Freehand", "Chair", "Wall", "Dumbbells"];
    if (pref === "Bodyweight strength")
      style.equipment = ["Freehand", "Chair", "Wall"];
    style = withFocus(style, [
      focusOptions.includes(pref) ? pref : "Balanced variety",
    ]);
  }
  memory.trainingStyle = style;
  if (["Freehand only", "No jumping"].includes(memory.preference))
    memory.preference = "";
  const boundary = values.weekStart;
  const keys = remainingWeek(start, boundary);
  const slots = scheduleSlots(keys, n, boundary);
  const last = slots.at(-1);
  if (last?.kind === "easy" && last.date === keys.at(-1)) last.kind = "rest";
  const ai = !aiBlock() && state.profile.mode === "ai" && state.profile.model;
  const output = el("weekResult");
  const version = requestVersion;
  planning = true;
  for (const input of form.elements) input.disabled = true;
  output.classList.add("pendingLine");
  output.textContent = ai
    ? buddyLabel() + " is planning your week…"
    : "Preparing your week…";
  let source = "offline", lift = 0, cardio = 0;
  let chosen = slots.map(({kind}) => {
    if (kind === "strength") return ["foundation", "supported", "bodyweight"][lift++];
    if (kind === "cardio") return cardio++ % 2 ? "bike" : "walk";
    return kind === "rest" ? "rest" : "mobility";
  });
  try {
    if (ai && slots.length) {
      const recent = weekKeys(start, boundary).map((k) => {
        const d = getDay(shift(k, -7));
        return { done: completed(d), minutes: activeMinutes(d) };
      });
      const response = await api("/api/week", {
        method: "POST",
        body: JSON.stringify({
          ...values,
          slots,
          preference: pref === "profile" ? styleText(style) : pref,
          minutes,
          model: state.profile.model,
          recent,
          memory,
        }),
      });
      const answer = await response.json();
      if (!response.ok || answer.blocks?.length !== slots.length) throw Error();
      chosen = answer.blocks;
      source = "ai";
    }
  } catch {
  } finally {
    planning = false;
    output.classList.remove("pendingLine");
    for (const input of form.elements) input.disabled = false;
  }
  if (version !== requestVersion || !output.isConnected || !el("planner").open)
    return;
  const byDate = new Map(slots.map((slot, i) => [slot.date, chosen[i]]));
  const preferences = {
    Freehand: ["freehand", "mat"],
    Dumbbells: ["lightweights", "dumbbells"],
    "Leg day": ["legday"],
    "Arm workout": ["armday"],
    Core: ["coreday"],
  };
  let focusIndex = 0,
    strengthSlot = 0,
    cardioSlot = 0;
  const used = new Set();
  const days = keys.map((key) => {
    if (!byDate.has(key) || lockedDay(key)) return { key, plan: getDay(key).plan, locked: true };
    let block = byDate.get(key);
    const slot = Object.hasOwn(blocks, block)
      ? strengthSlot++
      : ["walk", "bike", "mix", "stroll", "lowimpact"].includes(block)
        ? cardioSlot++
        : 0;
    if (Object.hasOwn(blocks, block)) {
      if (
        ["Balanced variety", "profile"].includes(pref) &&
        !memory.scaleBack &&
        used.has(block)
      ) {
        block =
          Object.keys(blocks).find(
            (b) => !used.has(b) && !["armday", "coreday", "legday"].includes(b),
          ) || block;
      }
      used.add(block);
      const choices = preferences[pref];
      if (choices) block = choices[focusIndex++ % choices.length];
      if (memory.scaleBack) block = "gentle";
      if (pref === "Balanced variety" && memory.preference === "Freehand only")
        block = "freehand";
      if (pref === "Bodyweight strength") block = "bodyweight";
      if (pref === "Supported strength") block = "supported";
    } else if (["walk", "bike", "mix"].includes(block)) {
      if (preferences[pref] || memory.preference === "Freehand only")
        block = "lowimpact";
      if (pref === "More cycling") block = "bike";
      if (pref === "More walking") block = "walk";
    }
    return {
      key,
      plan: adjustRoutine(
        styleRoutine(buildRoutine(block, minutes), style, minutes, slot),
        memory,
      ),
      locked: false,
    };
  });

  form.hidden = true;
  el("planner").scrollTop = 0;
  const kept = days.every((d) => d.locked);
  const strengthDays = days.filter((d) => strengthPlan(d.plan)).length;
  const summary = kept ? "These days are already saved. Choose another date." :
    `${strengthDays} strength ${strengthDays === 1 ? "day" : "days"} in this preview · ${minutes} min target`;
  const sourceLabel = source === "ai" ? "AI plan · " + esc(state.profile.model) :
    ai ? "AI unavailable. Here’s an offline plan to review." : "Offline plan";
  output.innerHTML =
    `<h3>${planRangeLabel(keys)}</h3><p>${summary}</p>${kept ? "" : `<p>${sourceLabel}${memory.scaleBack ? " · Lighter plan based on recent feedback" : ""}</p>`}` +
    days
      .map(
        ({ key, plan, locked }) =>
          `<div class="review"><b>${formatted(key, { weekday: "short", day: "numeric", month: "short" })} · ${planName({ plan })}${locked ? " · Kept" : ""}</b><p>${plan.map((x) => esc(catalog[x.id].name) + " " + dose(x)).join(" · ") || "Rest and recharge"}</p></div>`,
      )
      .join("") +
    `<div class="step-actions"><button class="secondary" data-retry>Change options</button><button class="primary" data-saveweek ${kept ? "disabled" : ""}>Apply plan</button></div>`;
  output.querySelector("[data-retry]").onclick = () => {
    form.hidden = false;
    output.innerHTML = "";
  };
  output.querySelector("[data-saveweek]").onclick = () => {
    for (const { key, plan, locked } of days)
      if (!locked && !lockedDay(key))
        state.days[key] = { ...getDay(key), plan, source, touched: false };
    state.personal ??= normalizePersonal();
    state.personal.weekStart = boundary;
    persist();
    el("planner").close();
    setDate(start);
    navigate("today");
    notify("Weekly routine saved");
  };
}

function feedbackPlan(plan, d, note) {
  const memory = coachingMemory();
  if (/pain|injur|dizz|chest|faint|breathless|sick/i.test(note))
    return offlineAnswer("pain");
  if (/\brest\b|exhaust/i.test(note)) return offlineAnswer("rest");
  const preference = d.preference ?? memory.preference;
  const easier = d.effort === "hard" || memory.scaleBack;
  const text = note.toLowerCase();
  const light =
    /shorter|less time/.test(text) || preference === "Shorter sessions";
  const free =
    /freehand|bodyweight|no equipment|without weights/.test(text) ||
    preference === "Freehand only";
  let block = /more leg|leg day/.test(text)
    ? "legday"
    : /more core|core work/.test(text)
      ? "coreday"
      : !free && /more arm|arm day/.test(text)
        ? "armday"
        : "";
  if (
    !block &&
    (free ||
      preference === "More variety" ||
      preference === "No jumping" ||
      easier)
  )
    block = plan.some((x) => !x.minutes && catalog[x.id].pattern !== "Cardio")
      ? free
        ? "freehand"
        : easier
          ? "gentle"
          : "mat"
      : "lowimpact";
  if (block) plan = buildRoutine(block, light ? 10 : 15);
  return {
    reply:
      "Offline preview based on your rating and training preferences. Check the exercises before applying. Local AI can interpret more detailed requests.",
    plan: normalizePlan(
      adjustRoutine(plan, {
        ...memory,
        preference: free ? "Freehand only" : preference,
        scaleBack: easier || light,
        readyForMore: memory.readyForMore && d.effort === "easy",
      }),
      true,
    ),
  };
}
