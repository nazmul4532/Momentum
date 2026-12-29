"use strict";
const $ = (selector) => document.querySelector(selector);
const routines = [
  ["Easy start", "Chair and wall", ["mobility", "chair", "wall", "mobility"]],
  ["Mat session", "Bodyweight", ["mobility", "bridge", "bird", "mobility"]],
  [
    "Dumbbell basics",
    "Light weights",
    ["mobility", "squat", "floor", "mobility"],
  ],
];
let filter = "All",
  limit = 12,
  steps = [],
  index = 0,
  interval,
  remaining,
  origin,
  backTo,
  scroll;
function button(label, act) {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = act;
  return b;
}
function note(b, label) {
  const detail = document.createElement("small");
  detail.textContent = label;
  b.append(detail);
}
for (const [title, equipment, moves] of routines) {
  const b = button(title, () => openSession(moves, b));
  note(b, equipment + " · 4 steps  →");
  $(".routines").append(b);
}
for (const label of ["All", "Bodyweight", "Dumbbells"]) {
  const b = button(label, () => {
    filter = label;
    limit = 12;
    renderList();
  });
  $("#filters").append(b);
}
function renderList() {
  for (const b of $("#filters").children)
    b.setAttribute("aria-pressed", String(filter === b.textContent));
  const terms = $("#search")
    .value.toLowerCase()
    .replaceAll("-", " ")
    .split(/\s+/);
  const ids = Object.keys(catalog).filter((id) => {
    const c = catalog[id];
    if (filter === "Dumbbells" && !/dumbbell/i.test(c.equipment)) return false;
    if (filter === "Bodyweight" && !/bodyweight/i.test(c.equipment))
      return false;
    const text = [c.name, c.group, c.equipment, cues[id][0]]
      .join(" ")
      .toLowerCase()
      .replaceAll("-", " ");
    return terms.every((term) => text.includes(term));
  });
  $("#count").textContent = ids.length
    ? ids.length + " movements · Select one to see the guide"
    : "No match. Try a shorter search or All.";
  $("#results").replaceChildren();
  for (const id of ids.slice(0, limit)) {
    const b = button("", () => openSession([id], b));
    b.innerHTML = pose(id, 0);
    const name = document.createElement("span");
    name.textContent = catalog[id].name;
    note(name, catalog[id].equipment || catalog[id].group);
    b.append(name);
    $("#results").append(b);
  }
  $("#more").hidden = limit >= ids.length;
}
$("#search").oninput = () => {
  limit = 12;
  renderList();
};
$("#more").onclick = () => {
  limit += 12;
  renderList();
  $("#results").children[limit - 12]?.focus();
};
function openSession(moves, trigger) {
  steps = moves;
  index = 0;
  backTo = trigger;
  scroll = window.scrollY;
  $("#choose").hidden = true;
  $("#session").hidden = false;
  renderStep();
}
function closeSession() {
  clearInterval(interval);
  $("#session").hidden = true;
  $("#choose").hidden = false;
  backTo.focus({ preventScroll: true });
  window.scrollTo(0, scroll);
}
function renderStep() {
  clearInterval(interval);
  window.scrollTo(0, 0);
  const panel = $("#session"),
    single = steps.length === 1;
  if (index === steps.length) {
    panel.innerHTML =
      '<img src="buddy.svg" alt="" width="96" height="96"><h1 tabindex="-1">Session complete!</h1><p>All four steps checked off. Take a breather with Neko.</p>';
    panel.append(button("Back to sessions", closeSession));
    panel.querySelector("h1").focus();
    return;
  }
  const id = steps[index],
    c = catalog[id],
    timed = id === "mobility";
  panel.innerHTML =
    '<button id="exit">← Back</button><h1 tabindex="-1"></h1><p id="target"></p><div class="frames"></div><p id="guide"></p><p id="cue"></p><div class="actions"></div>';
  $("#exit").onclick = closeSession;
  panel.querySelector("h1").textContent = c.name;
  panel.querySelector("h1").focus();
  $("#target").textContent = cues[id][0] + " · " + (c.equipment || c.group);

  $(".frames").innerHTML = [0, 1]
    .map(
      (i) =>
        "<figure>" +
        pose(id, i) +
        "<figcaption>" +
        (i ? "Move" : "Start") +
        "</figcaption></figure>",
    )
    .join("");
  $("#guide").textContent = cues[id].slice(1).join(" ");
  $("#cue").textContent = c.cue;
  if (single) return;
  const dose = document.createElement("p");
  dose.className = "dose";
  dose.textContent =
    "Step " +
    (index + 1) +
    " / 4 · " +
    (timed ? "30 seconds" : "6 reps" + (c.side ? " per side" : ""));
  $(".actions").before(dose);
  const next = button(
    index === steps.length - 1 ? "Finish session" : "Done · Next",
    () => {
      index++;
      renderStep();
    },
  );
  next.className = "primary";
  if (timed) {
    remaining = 30000;
    const timer = button("Start timer", () => {
      if (interval) {
        remaining = Math.max(0, origin - performance.now());
        clearInterval(interval);
        interval = null;
        timer.textContent = "Resume · " + Math.ceil(remaining / 1000) + "s";
        return;
      }
      origin = performance.now() + remaining;
      const tick = () => {
        remaining = Math.max(0, origin - performance.now());
        timer.textContent = "Pause · " + Math.ceil(remaining / 1000) + "s";
        if (remaining === 0) {
          clearInterval(interval);
          interval = null;
          timer.disabled = true;
          timer.textContent = "Time’s up";
          next.focus();
        }
      };
      interval = setInterval(tick, 150);
      tick();
    });
    interval = null;
    timer.id = "timer";
    $(".actions").append(timer);
  }
  $(".actions").append(next);
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("#session").hidden) closeSession();
});
renderList();
