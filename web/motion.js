"use strict";
// A cycle is a full repetition, stride, pedal revolution or breathing cue.
// Durations describe the demonstration only, never the workout countdown.
const demoPeriods = {
  walk: 1080,
  cycle: 940,
  march: 850,
  marchup: 1260,
  suitmarch: 1250,
  highknees: 720,
  buttkicks: 475,
  climber: 600,
  punches: 540,
  sidestep: 2100,
  jack: 1220,
  jumpjack: 1120,
  heel: 970,
  stepknee: 1400,
  flutter: 830,
  bearsteps: 1000,
  tapplank: 1320,
  bridgemarch: 1580,
  ankle: 1750,
  mobility: 2750,
  shrug: 1800,
  calf: 2000,
  dbcalf: 2000,
  freecalf: 2000,
  rock: 2800,
  squatcalf: 2900,
  bird: 2800,
  singlerdl: 2800,
  singlehinge: 2800,
  deadbug: 2750,
  dbbug: 2750,
};
const swapLegs = new Set([
  "climber",
  "bearsteps",
  "bridgemarch",
  "dbbug",
  "deadbug",
  "toetap",
  "bird",
  "legreach",
  "planklift",
  "slide",
  "buttkicks",
  "march",
  "heel",
]);
const swapArms = new Set([
  "deadbug",
  "reach",
  "tapplank",
  "punches",
  "buttkicks",
]);
const mirrorMoves = new Set([
  "jack",
  "suitmarch",
  "altcurl",
  "altpress",
  "crosscurl",
]);
const plantedHands = new Set([
  "push",
  "kneepush",
  "shortwall",
  "shortknee",
  "tablepush",
  "lowincline",
  "narrowpush",
  "narrowknee",
  "incline",
  "wall",
  "pike",
]);
function canPlay(id) {
  return Object.hasOwn(poses, id) && Object.hasOwn(catalog, id);
}
const easeDemo = (f) =>
  (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, f)))) / 2;
function demoPeriod(id, tempo) {
  if (catalog[id].type === "hold") return 4000;
  const base = demoPeriods[id] || 2380;
  return tempo === "slow" ? base * 1.5 : tempo === "pause" ? base + 650 : base;
}
function demoFrame(id, elapsed, tempo, dual = true) {
  const period = demoPeriod(id, tempo);
  const cycles = elapsed / period,
    phase = cycles % 1;
  const hold = catalog[id].type === "hold";
  const moving = !hold && tempo === "pause" ? 1 - 650 / period : 1;
  const lift = id === "cycle" || id === "walk" || hold ? 0.5 : 0.45;
  const u = easeDemo(
    Math.min(phase / (moving * lift), (1 - phase) / (moving * (1 - lift))),
  );
  const p = sampleMotion(id, u, phase);
  if (id === "deadbug") {
    // The extending arm and leg belong to opposite sides.
    for (let k = 0; k < 4; k++) [p[10 + k], p[18 + k]] = [p[18 + k], p[10 + k]];
  }
  if (Math.floor(cycles) % 2) {
    const swap = (i, j) => {
      for (let k = 0; k < 4; k++) [p[i + k], p[j + k]] = [p[j + k], p[i + k]];
    };
    if (swapLegs.has(id)) swap(6, 14);
    if (swapArms.has(id)) swap(10, 18);
    if (mirrorMoves.has(id)) {
      for (let i = 0; i < p.length; i += 2) p[i] = 156 - p[i];
      swap(6, 14);
      swap(10, 18);
    }
  }
  return pose(id, u, p, dual ? exerciseAngle(id, u, p, !!(Math.floor(cycles) % 2)) : "");
}
// Solve an elbow or knee between two planted endpoints, preserving the bend direction.
function bend(p, root, joint, end, upper, lower, sign) {
  const dx = p[end] - p[root],
    dy = p[end + 1] - p[root + 1];
  const d = Math.hypot(dx, dy) || 0.001;
  const along = (upper * upper - lower * lower + d * d) / (2 * d);
  const out = sign * Math.sqrt(Math.max(0, upper * upper - along * along));
  p[joint] = p[root] + (dx * along - dy * out) / d;
  p[joint + 1] = p[root + 1] + (dy * along + dx * out) / d;
}
function sampleMotion(id, u, phase = Math.acos(1 - 2 * u) / (2 * Math.PI)) {
  let [a, b] = poses[id];
  // Some guides show just the near arm/leg until the other side moves.
  if (a.length < b.length) a = [...a, ...a.slice(6, 14)];
  if (id === "squatcalf") {
    const middle = poses.air[0];
    if (u < 0.72) {
      b = middle;
      u = easeDemo(u / 0.72);
    } else {
      a = middle;
      u = easeDemo((u - 0.72) / 0.28);
    }
  }
  const p = a.map((v, i) => v + (b[i] - v) * u);
  if (catalog[id].type === "hold") return p;
  if (id === "walk" || id === "cycle") {
    if (id === "walk") {
      const rise = 2.4 * Math.sin(phase * 2 * Math.PI) ** 2;
      for (const j of [1, 3, 5, 11, 13, 19, 21]) p[j] -= rise;
    }
    for (const j of [6, 14]) {
      const t = (phase + (j === 6 ? 0 : 0.5)) % 1;
      if (id === "cycle") {
        const angle = Math.PI * (2 * t + 0.58);
        p[j + 2] = 82 + 16.5 * Math.cos(angle);
        p[j + 3] = 90 + 16.5 * Math.sin(angle);
        bend(p, 4, j, j + 2, 32, 32, -1);
      } else {
        // A stance foot travels with the belt. The other swings clear of it.
        const swing = Math.max(0, 2 * t - 1);
        p[j + 2] = 96 - 46 * (swing ? 1 - easeDemo(swing) : 2 * t);
        p[j + 3] = 114 - 10 * Math.sin(swing * Math.PI);
        bend(p, 4, j, j + 2, 25, 25, -1);
      }
    }
  }
  if (id === "mobility") {
    const drift = 3 * Math.sin(phase * 2 * Math.PI);
    for (const j of [2, 10, 12]) p[j] += drift;
    return p;
  }
  if (id === "sidestep" || id === "stepknee") {
    const right = easeDemo((u - 0.02) / 0.53),
      left = easeDemo((u - 0.45) / 0.55);
    for (let n = 0; n < 4; n++) {
      p[6 + n] = a[6 + n] + (b[6 + n] - a[6 + n]) * right;
      const target =
        id === "sidestep" && n % 2 === 0 ? a[14 + n] + 49 : b[14 + n];
      p[14 + n] = a[14 + n] + (target - a[14 + n]) * left;
    }
    p[9] -= 5 * Math.sin(right * Math.PI);
    p[17] -= 5 * Math.sin(left * Math.PI);
    if (id === "sidestep") {
      // Settle over the new stance instead of crossing the knees.
      for (const n of [0, 2, 4, 10, 12, 18, 20]) {
        p[n] = a[n] + 24.5 * (right + left);
        p[n + 1] = a[n + 1] + 3 * (right - left);
      }
      p[6] = (p[8] + p[4] + 5) / 2 + 2;
      p[14] = (p[16] + p[4] - 5) / 2 - 2;
      p[7] = (p[9] + p[5]) / 2;
      p[15] = (p[17] + p[5]) / 2;
    }
  }
  // Rotate arm segments around their moving joints. A straight point tween
  // would collapse the elbows during curls and overhead arcs.
  function rotate(i, parent, offset = 0) {
    const vec = (q) => [q[i] - q[parent] - offset, q[i + 1] - q[parent + 1]];
    const start = vec(a),
      end = vec(b);
    const theta = Math.atan2(start[1], start[0]),
      diff = Math.atan2(end[1], end[0]) - theta;
    const r = Math.hypot(...start) * (1 - u) + Math.hypot(...end) * u;
    const angle = theta + Math.atan2(Math.sin(diff), Math.cos(diff)) * u;
    p[i] = p[parent] + offset + r * Math.cos(angle);
    p[i + 1] = p[parent + 1] + r * Math.sin(angle);
  }
  if (id === "vup") {
    // The pelvis stays over the mat while both levers lift.
    rotate(2, 4);
    rotate(0, 2);
    rotate(6, 4);
    rotate(8, 6);
  }
  if (plantedHands.has(id)) {
    p[12] = a[12];
    p[13] = a[13];
    p[8] = a[8];
    p[9] = a[9];
    const len = Math.hypot(a[12] - a[2], a[13] - a[3]) / 2;
    bend(p, 2, 10, 12, len, len, 1);
  } else if (id === "rock") {
    p[12] = a[12];
    p[13] = a[13];
    p[10] = (p[2] + p[12]) / 2;
    p[11] = (p[3] + p[13]) / 2;
  } else if (
    ![
      "scapular",
      "climber",
      "planklift",
      "bearsteps",
      "donkey",
      "tapplank",
      "wallslide",
      "calf",
      "kickback",
      "legcurl",
      "sideleg",
      "proneW",
      "sidestep",
      "stepknee",
    ].includes(id)
  ) {
    const x = catalog[id].view === "side" ? 0 : 10;
    rotate(10, 2, x);
    rotate(12, 10);
    if (p.length === 22) {
      rotate(18, 2, -x);
      rotate(20, 18);
    }
  }
  if (id === "sideleg") {
    rotate(6, 4, 5);
    rotate(8, 6);
  }
  if (id === "singlerdl" || id === "singlehinge") {
    rotate(14, 4);
    rotate(16, 14);
    p[8] = a[8];
    bend(p, 4, 6, 8, 23, 23, -1);
  }
  if (id === "singlebridge" || id === "tuckup") {
    rotate(6, 4);
    rotate(8, 6);
    if (id === "singlebridge") {
      p[16] = a[16];
      bend(p, 4, 14, 16, 33, 34, -1);
    }
  }
  if (
    [
      "bird",
      "legreach",
      "deadbug",
      "dbbug",
      "donkey",
      "legcurl",
      "extend",
      "kickback",
      "buttkicks",
      "bridgemarch",
      "toetap",
      "leglower",
    ].includes(id)
  ) {
    const leg = id === "bird" ? 14 : 6;
    rotate(leg, 4);
    rotate(leg + 2, leg);
  }
  if (id === "suitmarch" || id === "march") {
    const leg = id === "march" ? 6 : 14;
    p[leg + 3] -= 3 * Math.sin(Math.PI * u);
  }
  if (["forward", "reverse", "dbforward", "dbreverse"].includes(id)) {
    const foot = id.includes("forward") ? 8 : 16;
    const step = easeDemo(u / 0.72);
    p[foot] = a[foot] + (b[foot] - a[foot]) * step;
    p[foot + 1] -= 6 * Math.sin(step * Math.PI);
  }
  if (id === "climber") {
    // Drive the knee forward without sliding the toes along the mat.
    p[8] = 26 + 53 * u;
    p[9] = 107 - 8 * Math.sin(Math.PI * u);
    const length = Math.hypot(28, 15);
    bend(p, 4, 6, 8, length, length, -1);
  }
  if (id === "marchup" || id === "highknees") {
    const foot = [72, 94, 72, 116];
    for (let i = 0; i < 4; i++) {
      p[6 + i] = a[6 + i] + (foot[i] - a[6 + i]) * Math.min(1, u * 2);
      p[14 + i] = foot[i] + (b[14 + i] - foot[i]) * Math.max(0, 2 * u - 1);
    }
  }
  if (id === "jack") p[9] -= 5 * Math.sin(Math.PI * u);
  if (id === "jumpjack") {
    const rise = 6 * Math.sin(Math.PI * u);
    for (let i = 1; i < p.length; i += 2) p[i] -= rise;
  }
  return p;
}
function demoGuide(id, tempo) {
  const still = movementGuide(id, tempo);
  if (!canPlay(id)) return still;
  const hold = catalog[id].type === "hold";
  return `<div class="demo"><div class="still">${still}</div><div hidden class="motionStage"></div>
    <div class="demoControls"><button type="button" class="link playMotion" data-demo="${id}" data-tempo="${tempo === "slow" || tempo === "pause" ? tempo : "normal"}" aria-pressed="false">${hold ? "▶ Show breathing" : "▶ Play movement"}</button>
    ${hold ? "<small hidden>Hold steady · Breathe normally</small>" : '<select hidden aria-label="Demo speed"><option value="0.75">0.75×</option><option selected value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option></select>'}
    ${angleKinds.has(id) ? '<button hidden type="button" class="link" data-angle aria-label="Second view" aria-pressed="true">2 views</button>' : ""}</div></div>`;
}
function autoDemo(dialog) {
  const button = dialog.querySelector("[data-demo]");
  if (
    !button ||
    state.profile.still ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  playDemo(button);
}
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-demo]");
  if (!button) return;
  if (button.stopMotion) button.stopMotion();
  else playDemo(button);
});
function playDemo(btn) {
  const id = btn.dataset.demo,
    box = btn.closest(".demo"),
    field = box.querySelector(".motionStage"),
    still = box.querySelector(".still"),
    dialog = box.closest("dialog");
  const control = btn.nextElementSibling;
  const angle = box.querySelector("[data-angle]");
  if (angle) {
    angle.hidden = false;
    angle.onclick = () => {
      const dual = angle.getAttribute("aria-pressed") !== "true";
      angle.setAttribute("aria-pressed", String(dual));
      angle.textContent = dual ? "2 views" : "1 view";
    };
  }
  const original = btn.textContent;
  field.hidden = false;
  still.hidden = true;
  control.hidden = false;
  btn.textContent = catalog[id].type === "hold" ? "Still pose" : "Show steps";
  btn.setAttribute("aria-pressed", "true");
  let task,
    previous,
    elapsed = 0;
  function stop() {
    cancelAnimationFrame(task);
    field.hidden = control.hidden = true;
    if (angle) angle.hidden = true;
    field.replaceChildren();
    still.hidden = false;
    btn.textContent = original;
    btn.setAttribute("aria-pressed", "false");
    btn.stopMotion = null;
    dialog.removeEventListener("close", stop);
    document.removeEventListener("visibilitychange", visibility);
  }
  function draw(t) {
    if (!btn.isConnected || !dialog.open) return stop();
    const interval = catalog[id].type === "hold" ? 80 : 1000 / 30;
    if (previous === undefined || t - previous >= interval - 1) {
      const delta = previous === undefined ? 0 : Math.min(80, t - previous);
      previous = t;
      const bounds = field.getBoundingClientRect();
      if (
        bounds.bottom >= 0 &&
        bounds.top <= innerHeight &&
        (dialog.id !== "session" ||
          !document.querySelector("dialog[open]:not(#session)"))
      ) {
        elapsed += delta * (Number(control.value) || 1);
        field.innerHTML = demoFrame(
          id, elapsed, btn.dataset.tempo, angle?.getAttribute("aria-pressed") === "true",
        );
      }
    }
    task = requestAnimationFrame(draw);
  }
  function visibility() {
    cancelAnimationFrame(task);
    previous = undefined;
    if (!btn.isConnected || !dialog.open) stop();
    else if (!document.hidden) task = requestAnimationFrame(draw);
  }
  btn.stopMotion = stop;
  dialog.addEventListener("close", stop);
  document.addEventListener("visibilitychange", visibility);
  visibility();
}
