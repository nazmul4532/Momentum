"use strict";
function normalizeWeights(input) {
  const entries = {};
  for (const [day, value] of Object.entries(input || {})) {
    if (
      validDate(day) &&
      Number.isFinite(value) &&
      value >= 0.1 &&
      value <= 999
    )
      entries[day] = Math.round(value * 10) / 10;
  }
  return entries;
}

let weightRange = 30,
  weightPage = 0;
const weightDate = (day) =>
  formatted(day, { month: "short", day: "numeric", year: "numeric" });
function weightSeries(weights, days, end) {
  const start = days ? shift(end, 1 - days) : "";
  const results = [],
    windowDays = [];
  let sum = 0;
  for (const day of Object.keys(weights)
    .filter((d) => d <= end && validDate(d))
    .sort()) {
    const kg = weights[day];
    if (!Number.isFinite(kg) || kg < 0.1 || kg > 999) continue;
    while (windowDays.length && dateSpan(windowDays[0].day, day) > 7)
      sum -= windowDays.shift().kg;
    sum += kg;
    windowDays.push({ day, kg });
    if (day >= start)
      results.push({
        day,
        kg,
        average: sum / windowDays.length,
        samples: windowDays.length,
      });
  }
  return results;
}
function weightSettings(hidden = state.personal?.hideWeight, weights = state.weights) {
  const started = Object.keys(weights || {}).length > 0;
  const action = started ? "Open weight tracker" : "Log first weight";
  return `<div class="weightSettings">
    <h3>Weight tracking</h3>
    <label class="weightOption"><input type="checkbox" id="showWeight" ${hidden ? "" : "checked"}>Show Weight tab</label>
    <small>Optional. Hiding the tab keeps your entries.</small>
    <button type="button" id="openWeight" class="secondary" ${hidden ? "hidden" : ""} data-view="weight">${action} →</button>
  </div>`;
}
function weightCard() {
  if (state.personal?.hideWeight) return "";
  const rows = weightSeries(state.weights || {}, 0, today()),
    latest = rows.at(-1);
  return `<section class="card weightShortcut"><h2>Body weight</h2>
    ${latest ? `<strong>${latest.kg.toFixed(1)} kg</strong><small>${weightDate(latest.day)}</small>` : "<p>Keep a private log and follow your trend.</p>"}
    <button class="secondary" data-view="weight">Open weight tracker →</button></section>`;
}
function weightChart(rows) {
  if (!rows.length)
    return '<p class="weightEmpty">No entries in this range. Try a longer range or add a weigh-in.</p>';
  if (rows.length === 1)
    return '<p class="weightEmpty">One weigh-in in this range. Add another date or choose a longer range to see a trend.</p>';
  let lo = Infinity,
    hi = 0;
  for (const r of rows) {
    lo = Math.min(lo, r.kg, r.average);
    hi = Math.max(hi, r.kg, r.average);
  }
  const pad = Math.max(0.3, (hi - lo) * 0.15);
  lo = Math.max(0, Math.floor((lo - pad) * 10) / 10);
  hi = Math.ceil((hi + pad) * 10) / 10;
  const span = dateSpan(rows[0].day, rows.at(-1).day) - 1;
  const x = (r) =>
    (((dateSpan(rows[0].day, r.day) - 1) * 1000) / span).toFixed(2);
  const y = (v) => (((hi - v) * 200) / (hi - lo)).toFixed(2);
  const series = (key, color, width) =>
    `<polyline fill="none" vector-effect="non-scaling-stroke" stroke="${color}" stroke-dasharray="${key === "kg" ? "5 4" : "none"}" stroke-linejoin="round" stroke-width="${width}" points="${rows.map((r) => x(r) + "," + y(r[key])).join(" ")}"/>`;
  const ticks = [hi, (hi + lo) / 2, lo];
  const trend = rows.some((r) => r.samples > 1);
  return `<div class="weightLegend"><span>● Weigh-in</span>${trend ? "<span>━ 7-day average</span>" : ""}</div>
  <div class="weightPlot">
    <div class="weightTicks">${ticks.map((k) => `<span>${k.toFixed(1)}</span>`).join("")}</div>
    <div id="weightGraph" tabindex="0" role="slider" aria-label="Weigh-in by date" aria-valuemin="1" aria-valuemax="${rows.length}" aria-valuenow="${rows.length}" aria-valuetext="${weightDate(rows.at(-1).day)}, ${rows.at(-1).kg} kg">
    <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 0H1000M0 100H1000M0 200H1000" stroke="var(--line)" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>
    ${series("kg", "var(--weightDot)", 2)}${trend ? series("average", "var(--weightLine)", 3) : ""}
    </svg>
    ${rows.map((r, i) => `<i data-sample="${i}" data-day="${r.day}" data-average="${r.average.toFixed(1)}" style="left:${+x(r) / 10}%;top:${+y(r.kg) / 2}%" ${i === rows.length - 1 ? 'class="picked"' : ""}></i>`).join("")}
    </div>
  </div>
  <div class="weightEnds"><small>${weightDate(rows[0].day)}</small><small>${weightDate(rows.at(-1).day)}</small></div>
  <div id="weightPoint" aria-live="polite">${pointDetail(rows.at(-1))}</div>
  <small>Tap the chart or use arrow keys. Averages include only days you logged.</small>`;
}
function pointDetail(r) {
  return `<button class="link" data-weigh="${r.day}">${weightDate(r.day)} · ${r.kg.toFixed(1)} kg</button><span>7-day avg ${Number(r.average).toFixed(1)} kg</span>`;
}
function renderWeight() {
  const end = today(),
    weights = state.weights || {},
    all = weightSeries(weights, 0, end);
  const latest = all.at(-1),
    rows = weightRange ? weightSeries(weights, weightRange, end) : all;
  const change =
    rows.length > 1
      ? Math.round((rows.at(-1).kg - rows[0].kg) * 10) / 10
      : null;
  weightPage = Math.min(
    weightPage,
    Math.max(0, Math.ceil(all.length / 10) - 1),
  );
  const entries = all
    .slice()
    .reverse()
    .slice(weightPage * 10, weightPage * 10 + 10);
  return `<div class="weightLayout">
    <section class="card weightEntry"><h2>Log weight</h2>
    <form id="weightLog"><label>Date<input type="date" name="day" required max="${end}" value="${end}"></label>
    <label>Weight (kg)<input name="kg" type="number" inputmode="decimal" required min="0.1" max="999" step="0.1" placeholder="kg" value="${weights[end] ?? ""}"></label><button class="primary">${weights[end] ? "Update" : "Save"} weight</button></form>
    <small>One entry per date. Weigh-ins stay out of automatic AI prompts.</small></section>
    <section class="card weightTrend"><div class="weightHeading"><h2>Weight trend</h2>
    <div class="weightRanges">${[7, 30, 90, 0].map((d) => `<button data-weight-range="${d}" aria-pressed="${weightRange === d}">${d ? d + "D" : "All"}</button>`).join("")}</div></div>
    <div class="weightStats"><div><small>Latest</small><strong>${latest ? latest.kg.toFixed(1) + " kg" : "N/A"}</strong><small>${latest ? weightDate(latest.day) : "No entries"}</small></div>
    <div><small>Change</small><strong>${change === null ? "N/A" : (change > 0 ? "+" : "") + change.toFixed(1) + " kg"}</strong><small>${weightRange ? "Last " + weightRange + " days" : "All time"}</small></div>
    <div><small>Weigh-ins</small><strong>${rows.length}</strong><small>In range</small></div></div>
    ${latest ? weightChart(rows) : '<p class="weightEmpty">Add your first weigh-in to get started. Your trend appears after two dated entries.</p>'}</section>
    ${
      entries.length
        ? `<section class="card weightHistory"><div class="weightHeading"><h2>All entries · ${all.length}</h2>
    ${all.length > 10 ? `<div><button class="link" data-weight-page="-1" ${weightPage ? "" : "disabled"}>Newer</button><button class="link" data-weight-page="1" ${(weightPage + 1) * 10 >= all.length ? "disabled" : ""}>Older</button></div>` : ""}</div>
    ${entries.map((r) => `<div class="weightRow"><span>${weightDate(r.day)}</span><b>${r.kg.toFixed(1)} kg</b><button class="link" data-weigh="${r.day}">Edit</button><button class="link" data-remove-weight="${r.day}">Remove</button></div>`).join("")}</section>`
        : ""
    }
  </div>`;
}
function selectWeightPoint(e) {
  const graph = e.target.closest?.("#weightGraph");
  if (!graph) return;
  const points = Array.from(graph.querySelectorAll("i"));
  let index = Number(graph.getAttribute("aria-valuenow")) - 1;
  if (e.type === "keydown") {
    if (
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowDown",
        "ArrowUp",
        "Home",
        "End",
      ].includes(e.key)
    )
      return;
    e.preventDefault();
    index =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? points.length - 1
          : index + (["ArrowLeft", "ArrowDown"].includes(e.key) ? -1 : 1);
  } else {
    const rect = graph.getBoundingClientRect(),
      target = (100 * (e.clientX - rect.left)) / rect.width;
    let nearest = Infinity;
    for (const [i, point] of points.entries()) {
      const distance = Math.abs(parseFloat(point.style.left) - target);
      if (distance < nearest) {
        index = i;
        nearest = distance;
      }
    }
  }
  const point = points[clamp(index, 0, points.length - 1)];
  graph.querySelector(".picked")?.classList.remove("picked");
  point.classList.add("picked");
  const { day, average, sample } = point.dataset,
    kg = state.weights[day];
  graph.setAttribute("aria-valuenow", Number(sample) + 1);
  graph.setAttribute("aria-valuetext", weightDate(day) + ", " + kg + " kg");
  el("weightPoint").innerHTML = pointDetail({ day, kg, average });
}
document.addEventListener("keydown", selectWeightPoint);
document.addEventListener("click", selectWeightPoint);

function fillWeight(day) {
  const form = el("weightLog");
  form.elements.day.value = day;
  form.elements.kg.value = state.weights?.[day] ?? "";
  form.querySelector("button").textContent = state.weights?.[day]
    ? "Update weight"
    : "Save weight";
}
document.addEventListener("change", (e) => {
  if (e.target.form?.id === "weightLog" && e.target.name === "day")
    fillWeight(e.target.value);
  if (e.target.id === "showWeight") {
    state.personal ??= normalizePersonal();
    state.personal.hideWeight = !e.target.checked;
    el("weightNav").hidden = state.personal.hideWeight;
    el("openWeight").hidden = state.personal.hideWeight;
    persist();
  }
});
document.addEventListener("submit", (e) => {
  if (e.target.id !== "weightLog") return;
  e.preventDefault();
  const day = e.target.elements.day.value,
    kg = Number(e.target.elements.kg.value);
  if (!validDate(day) || day > today() || !(kg >= 0.1 && kg <= 999)) return;
  state.weights ??= {};
  state.weights[day] = Math.round(kg * 10) / 10;
  if (weightRange && dateSpan(day, today()) > weightRange) weightRange = 0;
  weightPage = 0;
  persist();
  render();
  notify("Weight saved for " + weightDate(day));
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || view !== "weight") return;
  const {
    weigh,
    removeWeight,
    weightRange: range,
    weightPage: page,
  } = b.dataset;
  if (weigh) {
    fillWeight(weigh);
    el("weightLog").elements.kg.focus();
  } else if (
    removeWeight &&
    confirm("Remove the weight entry for " + weightDate(removeWeight) + "?")
  ) {
    delete state.weights[removeWeight];
    persist();
    render();
  } else if (range !== undefined || page !== undefined) {
    if (range !== undefined) weightRange = Number(range);
    else weightPage += Number(page);
    // Keep the log form mounted so exploring the chart preserves an unsaved entry.
    const holder = document.createElement("template");
    holder.innerHTML = renderWeight();
    const region = range !== undefined ? ".weightTrend" : ".weightHistory";
    document
      .querySelector(region)
      .replaceWith(holder.content.querySelector(region));
    document
      .querySelector(
        range !== undefined
          ? `[data-weight-range="${range}"]`
          : `[data-weight-page="${page}"]:not(:disabled)`,
      )
      ?.focus({ preventScroll: true });
  }
});
