"use strict";
function routineText(plan) {
  return (
    plan.map((x) => catalog[x.id].name + " " + dose(x)).join(" · ") || "Rest"
  );
}
const strengthPlan = (plan) =>
  plan.some(
    (x) =>
      catalog[x.id].type !== "cardio" && catalog[x.id].pattern !== "Cardio",
  );
const planDigest = (plan) =>
  plan
    .map((x) =>
      [x.id, x.sets, x.reps, x.unit, x.minutes, x.tempo || "normal"].join("/"),
    )
    .join(",");
function protectPlan(day) {
  return (
    !!day &&
    (day.touched ||
      day.sessions?.length ||
      day.plan.some(
        (x) => x.done || x.logged || x.completedSets || x.part || x.kg !== "",
      ))
  );
}
function summarizePlan(plan) {
  return plan.map((x) => x.id + ":" + dose(x)).join(",") || "rest";
}
async function previewReplan() {
  if (!proposal || selected !== coachDay || selected < today() || busy) return;
  const anchor = selected,
    newDay = copy(proposal),
    oldDay = getDay(),
    version = requestVersion;
  const question = messages.filter((x) => !x.chat && x.role === "user").at(-1)?.text || "";
  const panel = el("ripple");
  panel.showModal();
  const head = dialogHead("Review the next weeks");
  const run = (panel.dataset.run = String(Date.now()));
  const close = () =>
    run !== panel.dataset.run ||
    !panel.open ||
    version !== requestVersion ||
    selected !== anchor;
  const weeks = [0, 7, 14].map((n) => weekKeys(shift(anchor, n)));
  const keys = weeks.flat().filter((k) => k > anchor);
  const changes = new Map([[anchor, newDay]]);
  const planAt = (k) => changes.get(k) || getDay(k).plan;
  const memory = coachingMemory(anchor);
  const style = pendingStyle?.style || trainingStyle();
  memory.trainingStyle = style;
  if (["No jumping", "Freehand only"].includes(memory.preference))
    memory.preference = "";
  const short =
    memory.scaleBack || /tired|fatigue|easier|exhaust/i.test(question);
  const target = Math.min(
    30,
    Math.max(10, state.profile.goal - (short ? 5 : 0)),
  );
  const adaptive = {
    request: question.slice(-450),
    date: anchor,
    before: summarizePlan(oldDay.plan),
    after: summarizePlan(newDay),
    memory,
  };
  let calls = 0;
  for (const week of weeks) {
    if (close()) return;
    const open = week.filter((k) => k > anchor && !protectPlan(state.days[k]));
    if (!open.length) continue;
    panel.innerHTML =
      head +
      `<p role="status" class="pendingLine">Reviewing ${formatted(week[0])} to ${formatted(week[6])}…</p><p>Checking recovery days and preserving saved workouts.</p>`;
    let choices = null;
    if (!aiBlock() && state.profile.mode === "ai" && state.profile.model) {
      try {
        const recent = week.map((k) => ({
          date: k,
          routine: summarizePlan(planAt(k)),
          fixed: !open.includes(k),
        }));
        const response = await api("/api/week", {
          method: "POST",
          body: JSON.stringify({
            model: state.profile.model,
            minutes: target,
            strength: state.profile.weekly,
            preference: "Respect the change and retain recovery days",
            recent,
            memory,
            adjustment: adaptive,
          }),
        });
        const answer = await response.json();
        if (response.ok && answer.blocks?.length === 7) {
          choices = answer.blocks;
          calls++;
        }
      } catch {}
    }
    if (close()) return;
    let left =
      Math.min(3, state.profile.weekly) -
      week.filter((k) => !open.includes(k) && strengthPlan(planAt(k))).length;
    for (const k of open) {
      const i = week.indexOf(k),
        old = getDay(k).plan;
      let block = choices?.[i];
      if (!old.length) block = "rest";
      let routine = block ? buildRoutine(block, target) : copy(old);
      if (!choices && routine.length && short)
        routine = buildRoutine(
          strengthPlan(routine)
            ? "gentle"
            : routine.some((x) => x.id === "cycle")
              ? "bike"
              : "walk",
          target,
        );
      if (strengthPlan(routine)) {
        const next = shift(k, 1);
        if (
          left <= 0 ||
          strengthPlan(planAt(shift(k, -1))) ||
          ((protectPlan(state.days[next]) || next > keys.at(-1)) &&
            strengthPlan(planAt(next)))
        ) {
          routine = buildRoutine("mobility", 5);
        } else {
          left--;
          if (short) routine = buildRoutine("gentle", target);
        }
      }
      if (
        !choices &&
        newDay.some((x) => x.id === "cycle") &&
        routine.length === 1 &&
        routine[0].id === "walk" &&
        !/today only/i.test(question)
      )
        routine = [item("cycle", 1, 0, routine[0].minutes)];
      const slot = week
        .slice(0, i)
        .filter(
          (day) =>
            planAt(day).length &&
            strengthPlan(planAt(day)) === strengthPlan(routine),
        ).length;
      routine = styleRoutine(routine, style, target, slot);
      if (planDigest(old) !== planDigest(routine))
        changes.set(k, normalizePlan(adjustRoutine(routine, memory), true));
    }
  }
  if (close()) return;
  const protectedCount = keys.filter((k) => protectPlan(state.days[k])).length;
  panel.innerHTML =
    head +
    `<p>${calls ? "AI reviewed " + calls + " week" + (calls === 1 ? "" : "s") + "." : "Offline review."} Recovery checks applied through ${formatted(keys.at(-1))}. ${protectedCount} saved days protected.</p>
 <p>${short ? "The review uses a lighter target based on your request or recent effort. " : ""}Select a date below to compare the exercises. Nothing is saved yet.</p>
 ${[...changes].map(([k, plan]) => `<details class="ripple-day" ${k === anchor ? "open" : ""}><summary><b>${formatted(k)}</b> · ${planName({ plan })}</summary><p><small>Before</small><br>${esc(routineText(getDay(k).plan))}</p><p><small>Proposed</small><br>${esc(routineText(plan))}</p></details>`).join("")}
 <footer><button class="primary" id="useChanges">Apply ${changes.size} day${changes.size === 1 ? "" : "s"}</button> <button class="secondary" data-close>Cancel</button></footer>`;
  el("useChanges").onclick = () => {
    if (close()) return panel.close();
    if (completed(oldDay) || oldDay.plan.some((x) => x.logged || x.kg !== "")) {
      if (
        !confirm(
          "Replace the selected day’s checkmarks and weights? Session time and notes stay saved.",
        )
      )
        return;
    }
    for (const [k, plan] of changes) {
      if (k !== anchor && protectPlan(state.days[k])) continue;
      state.days[k] = {
        ...getDay(k),
        plan,
        source: calls ? "ai" : "offline",
        touched: k === anchor,
      };
    }
    persist();
    panel.close();
    proposal = null;
    messages = [];
    navigate("today");
    notify("Schedule updated");
  };
}
