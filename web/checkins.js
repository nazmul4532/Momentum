"use strict";
const efforts = ["easy", "steady", "hard"];
function normalizeWeights(input) {
  const entries = {};
  for (const [day, value] of Object.entries(input || {})) {
    if (validDate(day) && Number.isFinite(value) && value > 0 && value <= 999)
      entries[day] = Math.round(value * 10) / 10;
  }
  return entries;
}
function weightCard() {
  const weights = state.weights || {};
  const dates = Object.keys(weights)
    .filter((k) => k <= today())
    .sort();
  const recent = dates.slice(-14),
    values = recent.map((k) => weights[k]);
  const low = Math.min(...values),
    range = Math.max(0.1, Math.max(...values) - low);
  const points = values.map((v, i) => [
    6 + (i * 308) / Math.max(1, values.length - 1),
    65 - (52 * (v - low)) / range,
  ]);
  const date = selected > today() ? today() : selected;
  return `<section class="card weights"><div class="card-head"><div><h2>Weight log</h2><p>${recent.length ? "Latest · " + formatted(recent.at(-1), { month: "short", day: "numeric", year: "numeric" }) : "One entry per day."}</p></div>
 <strong>${values.length ? values.at(-1).toFixed(1) + " kg" : "—"}</strong></div>
 ${points.length > 1 ? `<svg viewBox="0 0 320 76" role="img" aria-label="Last ${values.length} entries in kilograms: ${values.join(", ")}"><path d="M6 13H314 M6 39H314 M6 65H314" stroke="var(--line)" stroke-dasharray="4 3"/><polyline fill="none" stroke="var(--green)" stroke-width="2.5" points="${points.map((v) => v.join(",")).join(" ")}"/>${points.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="3.5" fill="var(--green)"><title>${recent[i]} · ${values[i]} kg</title></circle>`).join("")}</svg><div class="ends"><small>${recent[0]}</small><small>${recent.at(-1)}</small></div>` : ""}
 <form id="weightLog" class="field"><label>Date<input type="date" name="day" required max="${today()}" value="${date}"></label><label>Weight (kg)<input required name="kg" type="number" inputmode="decimal" min="0.1" max="999" step="0.1" placeholder="kg" value="${weights[date] ?? ""}"></label><button class="primary">Save</button></form>
 ${
   dates.length
     ? `<details><summary>View all entries (${dates.length})</summary>${dates
         .reverse()
         .map(
           (k) =>
             `<div class="history-row"><button data-weigh="${k}">${k}</button><b>${weights[k].toFixed(1)} kg</b><button data-remove-weight="${k}">Remove</button></div>`,
         )
         .join("")}</details>`
     : ""
 }
 <p>Optional. No effect on XP or coaching.</p></section>`;
}
function effortPicker(day) {
  return `<div class="effort"><h3>How did it feel?</h3><div>${efforts.map((value) => `<button class="secondary" data-effort="${value}" aria-pressed="${day.effort === value}">${value}</button>`).join("")}</div><p>Coach adapts future plans.</p></div>`;
}
// Require two comparable, completed days. Never infer an increase from a
// single rating, an unfinished set, a different tempo or a heavier load.
function progressionHistory(logs) {
  const seen = new Map(),
    eligible = {};
  for (const [date, day] of logs) {
    for (const x of day.plan) {
      if (seen.has(x.id)) continue;
      const matches = day.plan.filter((y) => y.id === x.id);
      const comparable =
        isSession(day) &&
        day.effort === "easy" &&
        x.done &&
        matches.length === 1;
      const prev = logs.find(
        ([d, other]) => d < date && other.plan.some((y) => y.id === x.id),
      )?.[1];
      seen.set(x.id, true);
      if (!comparable || !prev || !isSession(prev) || prev.effort !== "easy")
        continue;
      const before = prev.plan.filter((y) => y.id === x.id);
      if (before.length !== 1) continue;
      const last = before[0];
      if (
        x.sets !== last.sets ||
        x.reps !== last.reps ||
        x.minutes !== last.minutes ||
        (x.tempo || "normal") !== (last.tempo || "normal") ||
        Number(x.kg) !== Number(last.kg) ||
        usesSeconds(x) !== usesSeconds(last)
      )
        continue;
      eligible[x.id] = {
        timed: usesSeconds(x),
        sets: x.sets,
        reps: x.reps,
        minutes: x.minutes,
        tempo: x.tempo || "normal",
      };
    }
  }
  return eligible;
}
// A suggestion is derived, never written to a workout until the user confirms.
function loadAdvice(x, day, rack = availableLoads()) {
  if (!reportAccess().history || !catalog[x.id]?.equipment?.startsWith("Dumbbell")) return null;
  const dates = Object.keys(state.days).filter(k => k < day && k <= today()).sort().reverse();
  for (const date of dates) {
    const session = state.days[date];
    const completed = session.plan.filter(m => m.id === x.id && m.done);
    if (!completed.length) continue;
    const last = completed[0];
    const kg = Number(last.kg);
    if (completed.length !== 1 || !(kg > 0)) return null;
    if (!rack.length) return { kg, label: "Last", reason: "Last recorded" };
    if (date < shift(day, -28)) return null;
    const harder = x.sets > last.sets || x.reps > last.reps ||
      (x.tempo || "normal") !== (last.tempo || "normal");
    const ease = session.effort === "hard" || harder;
    const size = rack.filter(n => ease ? n < kg : n <= kg).at(-1);
    if (!size) return null;
    return { kg: size, label: "Use", reason: session.effort === "hard" ?
      "Easier after a hard session" : harder ? "Lighter for a changed routine" :
      size === kg ? "Same as last time" : "Closest lighter size" };
  }
  return null;
}
function coachingMemory(end = selected) {
  const last = end > today() ? today() : end;
  const days = Object.keys(state.days)
    .filter((k) => k <= last && k > shift(last, -28))
    .sort()
    .reverse();
  const logs = days
    .map((k) => [k, state.days[k]])
    .filter(
      ([, d]) =>
        completed(d) ||
        d.effort ||
        activeMinutes(d) ||
        d.plan.some((x) => x.completedSets || x.part || x.logged),
    );
  const rated = logs
    .map(([, d]) => d.effort)
    .filter(Boolean)
    .slice(0, 3);
  const loads = {};
  for (const [, day] of logs)
    for (const x of day.plan) {
      if (
        x.done &&
        Number(x.kg) > 0 &&
        catalog[x.id].group.includes("Dumbbell")
      )
        loads[x.id] ??= Number(x.kg);
    }
  const done = logs.filter(([, d]) => isSession(d));
  const scaleBack =
    rated[0] === "hard" || rated.filter((v) => v === "hard").length >= 2;
  const progression = scaleBack ? {} : progressionHistory(logs);
  let preference =
    logs.find(([, d]) => typeof d.preference === "string")?.[1].preference ||
    "";
  if (
    (preference === "Freehand only" && state.profile.gear !== preference) ||
    (preference === "No jumping" && !state.profile.quiet)
  )
    preference = "";
  return {
    companion: coachPreferences(),
    trainingStyle: trainingStyle(),
    availableDumbbellsKg: availableLoads(),
    completedDays: done.length,
    daysLogged: logs.length,
    lastRatings: rated,
    preference,
    readyForMore: Object.keys(progression).length > 0,

    scaleBack,
    progression,
    recent: logs.slice(0, 4).map(([date, d]) => ({
      date,
      completed: d.plan.filter((x) => x.done).map((x) => x.id),
      doses: d.plan.filter((x) => x.done).map((x) => dose(x)),
      effort: d.effort || "unrated",
      activeMinutes: activeMinutes(d),
    })),
    kgPerDumbbell: reportAccess().history ? loads : {},
  };
}
function memoryPanel() {
  const memory = coachingMemory();
  return `<section class="card memory"><h2>Training history</h2><p>28 days through ${formatted(selected > today() ? today() : selected, { day: "numeric", month: "short" })}</p>
 <strong>${memory.completedDays} workouts completed</strong>
 <p>${memory.lastRatings.length ? "Recent effort · " + memory.lastRatings.join(" · ") : "Rate a session on Today to personalize your next week."}</p>
 ${memory.preference ? `<p>Training preference · ${esc(memory.preference)}</p>` : ""}
 ${
   memory.readyForMore
     ? `<p>Two matching sessions felt easy. Eligible for a small increase · ${Object.keys(
         memory.progression,
       )
         .map((id) => esc(catalog[id].name))
         .join(", ")}</p>`
     : ""
 }
 ${memory.scaleBack ? '<div class="tip">You marked a recent session hard. Your next weekly plan will ease back.</div>' : ""}
 ${Object.entries(memory.kgPerDumbbell)
   .map(
     ([id, kg]) =>
       `<div class="history-row"><span>${catalog[id].name}</span><b>${kg} kg</b></div>`,
   )
   .join("")}
 <p>Coach sees recent activity and dumbbell loads. Journals stay private. Manage report access in Coach preferences.</p></section>`;
}
document.addEventListener("change", (e) => {
  if (e.target.form?.id === "weightLog" && e.target.name === "day")
    e.target.form.elements.kg.value = state.weights?.[e.target.value] ?? "";
});
document.addEventListener("submit", (e) => {
  if (e.target.id !== "weightLog") return;
  e.preventDefault();
  const k = e.target.elements.day.value,
    kg = Number(e.target.elements.kg.value);
  if (!validDate(k) || k > today() || !(kg > 0 && kg <= 999)) return;
  state.weights ??= {};
  state.weights[k] = Math.round(kg * 10) / 10;
  persist();
  render();
  notify("Weight saved for " + k);
});
document.addEventListener("click", (e) => {
  const { weigh, removeWeight, effort } = e.target.dataset;
  if (weigh) {
    const form = el("weightLog");
    form.elements.day.value = weigh;
    form.elements.kg.value = state.weights[weigh];
    form.elements.kg.focus();
  }
  if (
    removeWeight &&
    confirm("Remove the weight entry for " + removeWeight + "?")
  ) {
    delete state.weights[removeWeight];
    persist();
    render();
  }
  if (efforts.includes(effort)) {
    const day = writeDay();
    day.effort = day.effort === effort ? "" : effort;
    persist();
    render();
    document
      .querySelector(`[data-effort="${effort}"]`)
      ?.focus({ preventScroll: true });
    notify(day.effort ? "Effort saved" : "Rating removed");
  }
});
