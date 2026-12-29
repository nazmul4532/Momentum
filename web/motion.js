"use strict";
// Only the focused exercise animates. Lists always use static poses.
function canPlay(id) {
  const [a, b] = poses[id];
  return (
    catalog[id].type !== "hold" &&
    a.length === b.length &&
    ![
      "proneW",
      "cycle",
      "ankle",
      "mobility",
      "seatedpress",
      "sideleg",
      "rock",
      "pike",
      "squatcalf",
      "tuckup",
      "singlebridge",
      "singlerdl",
      "singlehinge",
      "suitmarch",
    ].includes(id)
  );
}
function sampleMotion(id, u) {
  const [a, b] = poses[id],
    p = a.map((v, i) => v + (b[i] - v) * u);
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
  if (
    ![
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
      "scapular",
      "climber",
      "planklift",
      "bearsteps",
      "donkey",
      "tapplank",
      "wallslide",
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
  if (id === "climber" && u > 0 && u < 1) {
    // Bend the knee under the hip before the foot travels forward.
    const angle = (1 - u) * Math.atan2(15, -28) + u * Math.atan2(17, 22);
    const shin = (1 - u) * Math.atan2(15, -28) + u * Math.atan2(13, -25);
    p[6] = 82 + 29 * Math.cos(angle);
    p[7] = 77 + 29 * Math.sin(angle);
    p[8] = p[6] + 29 * Math.cos(shin);
    p[9] = p[7] + 29 * Math.sin(shin);
    if (p[9] > 107) {
      p[8] = p[6] - Math.sqrt(Math.max(0, 29 ** 2 - (107 - p[7]) ** 2));
      p[9] = 107;
    }
  }
  if (id === "marchup" || id === "highknees") {
    const foot = [72, 94, 72, 116];
    for (let i = 0; i < 4; i++) {
      p[6 + i] = a[6 + i] + (foot[i] - a[6 + i]) * Math.min(1, u * 2);
      p[14 + i] = foot[i] + (b[14 + i] - foot[i]) * Math.max(0, 2 * u - 1);
    }
  }
  if (id === "jumpjack") {
    const rise = 6 * Math.sin(Math.PI * u);
    for (let i = 1; i < p.length; i += 2) p[i] -= rise;
  }
  return p;
}
function demoGuide(id, tempo) {
  const still = movementGuide(id, tempo);
  if (!canPlay(id)) return still;
  return `<div class="demo"><div class="still">${still}</div><div hidden class="motionStage"></div><button type="button" class="link playMotion" data-demo="${id}" data-tempo="${tempo === "slow" || tempo === "pause" ? tempo : "normal"}" aria-pressed="false">▶ Play movement</button></div>`;
}
function autoDemo(dialog) {
  const button = dialog.querySelector("[data-demo]");
  if (!button || state.profile.still || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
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
  const tempo = btn.dataset.tempo;
  field.hidden = false;
  still.hidden = true;
  btn.textContent = "■ Show steps";
  btn.setAttribute("aria-pressed", "true");
  let task,
    start,
    last = -60;
  function stop() {
    cancelAnimationFrame(task);
    field.hidden = true;
    field.replaceChildren();
    still.hidden = false;
    btn.textContent = "▶ Play movement";
    btn.setAttribute("aria-pressed", "false");
    btn.stopMotion = null;
    dialog.removeEventListener("close", stop);
    document.removeEventListener("visibilitychange", visibility);
  }
  function draw(t) {
    start ??= t;
    if (!btn.isConnected || !dialog.open) {
      stop();
      return;
    }
    if (t - last >= 50 && (dialog.id !== "session" || !document.querySelector("dialog[open]:not(#session)"))) {
      const phase = (t - start) / (tempo === "slow" ? 2500 : 1600);
      const cycle = phase % 2.6;
      const progress = tempo === "pause" ? Math.min(cycle, 1, 2.6 - cycle) : phase;
      const u = (1 - Math.cos(progress * Math.PI)) / 2;
      field.innerHTML = pose(id, +(u > 0.5), sampleMotion(id, u));
      last = t;
    }
    task = requestAnimationFrame(draw);
  }
  btn.stopMotion = stop;
  dialog.addEventListener("close", stop);
  function visibility() {
    cancelAnimationFrame(task);
    if (!btn.isConnected || !dialog.open) stop();
    else if (!document.hidden) task = requestAnimationFrame(draw);
  }
  document.addEventListener("visibilitychange", visibility);
  visibility();
}
