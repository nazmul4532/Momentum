"use strict";
function illustrations(id) {
  const hold = catalog[id].type === "hold";
  return `<div class="frames ${hold ? "single" : ""}"><figure>${pose(id, 0)}<figcaption>${hold ? "Hold" : "01 · Start"}</figcaption></figure>${hold ? "" : '<span aria-hidden="true">→</span><figure>' + pose(id, 1) + "<figcaption>02 · Move</figcaption></figure>"}</div>`;
}
function atlasFacts(c) {
  return `<div class="facts"><span>${c.pattern}</span><span>${c.level}</span><span>${c.view} view</span>${c.interval ? "<span>Timed interval</span>" : c.side ? (c.type === "hold" ? "<span>Hold each side</span>" : "<span>Reps per side</span>") : ""}</div>`;
}
function variationPanel(id) {
  const c = catalog[id],
    family = c.family;
  if (!family) return "";
  const button = (k) =>
    `<button class="variant" data-guide="${k}"><b>${catalog[k].name}</b><small>${catalog[k].equipment} · ${catalog[k].level}</small></button>`;
  if (family !== pushupFamily)
    return `<section class="variationPanel"><h3>${c.equipment === "Bodyweight" ? "Try with dumbbells" : "With or without weights"}</h3><div>${family
      .filter((k) => k !== id)
      .map(button)
      .join("")}</div></section>`;
  const picks = {
    shortwall: ["wall", "tablepush"],
    wall: ["shortwall", "incline"],
    incline: ["wall", "lowincline"],
    tablepush: ["shortwall", "shortknee"],
    shortknee: ["tablepush", "kneepush"],
    kneepush: ["shortknee", "push"],
    lowincline: ["incline", "push"],
    push: ["kneepush", "lowincline"],
  }[id] || [c.alt || "wall", "shortwall"];
  return `<section class="variationPanel"><h3>Find your push-up</h3><div>${[...new Set(picks)].map(button).join("")}</div><p>Start with a wall or a high, fixed surface. Try a lower support or a larger range when you can keep your body steady.</p></section>`;
}
function openGuide(id, tempo) {
  const c = catalog[id],
    [muscle, setup, move] = cues[id],
    guide = el("guide");
  const related = Object.keys(catalog)
    .filter((k) => k !== id && k !== c.alt && catalog[k].pattern === c.pattern)
    .slice(0, 2);
  const link = (key, label) =>
    `<button class="link" data-guide="${key}">${label} · ${catalog[key].name} →</button>`;
  guide.innerHTML = `<div class="modal-head"><div><h2 id="guideHeading" tabindex="-1">${c.name}</h2><p>${c.group}</p></div><button class="close" data-close aria-label="Close">×</button></div>
 ${atlasFacts(c)}${demoGuide(id, tempo)}
 <div class="instructions"><h3>Set up</h3><p>${setup}</p><h3>${c.type === "hold" ? "Hold" : "Move"}</h3><p>${move}</p>
 <h3>Form check</h3><p>${c.cue}</p></div>
 <div class="tip">Stop if you feel pain or dizziness. ${c.interval ? "Work at your own pace for the interval." : c.side ? (c.type === "hold" ? "Repeat the hold on the other side." : "Complete the listed reps on each side.") : ""}</div>
 ${variationPanel(id)}${c.family ? (c.alt && !c.family.includes(c.alt) ? link(c.alt, "Alternative") : "") : `<div class="related">${c.alt ? link(c.alt, "Alternative") : ""}${related.map((k) => link(k, "Related")).join("")}</div>`}
 <footer>${el("library").open && state.profile.mode === "ai" ? '<button class="primary" id="useMove">Ask ' + buddyName() + ' to include this</button>' : ""}<button class="secondary" data-close>Done</button></footer>`;
  if (!guide.open) guide.showModal();
  autoDemo(guide);
  el("guideHeading").focus({ preventScroll: true });
  guide.scrollTop = 0;
  if (el("useMove"))
    el("useMove").onclick = () => {
      guide.close();
      el("library").close();
      navigate("coach");
      el("coachMode").value="plan";
      const field = el("prompt");
      field.value =
        "Please adapt this day's routine to include " +
        c.name +
        " (" +
        id +
        ").";
      field.focus();
      field.scrollIntoView({ block: "center" });
    };
}
const shelves = {
  "Start here": "air bridge marchup wall bird jack",
  "Push-ups": pushupFamily.join(" "),
  "Weight options": (c) => c.family && c.family !== pushupFamily,
  Freehand: (c) => c.equipment === "Bodyweight",
  Dumbbells: (c) => c.equipment.startsWith("Dumbbell"),
  "Leg day": (c) =>
    ["Squat & lunge", "Hinge & glutes"].includes(c.pattern) ||
    c === catalog.extend,
  "Arm workout": (c) =>
    c.pattern === "Arms & shoulders" || /biceps|triceps/i.test(c.group),
  Core: (c) => c.pattern === "Core" || /core|obliques/i.test(c.group),
  "Chest & back": (c) => c.pattern === "Pull" || /chest/i.test(c.group),
  Cardio: (c) => c.pattern === "Cardio",
  Mobility: (c) => c.pattern === "Mobility",
  All: () => true,
};
function openLibrary() {
  let shelf = "Start here",
    limit = 12;
  const dialog = el("library");
  const select = (key, label) =>
    `<select aria-label="${label}" data-facet="${key}"><option value="">${label}</option>${[
      ...new Set(
        Object.values(catalog).map((c) =>
          key === "equipment"
            ? c[key].replace("Dumbbells", "Dumbbell")
            : c[key],
        ),
      ),
    ]
      .sort()
      .map((v) => `<option>${v}</option>`)
      .join("")}</select>`;
  dialog.innerHTML = `<header><div class="modal-head"><div><div class="eyebrow">Training atlas</div><h2>Exercise library</h2></div><button class="close" data-close aria-label="Close">×</button></div>
 <input aria-label="Search exercises" placeholder="Search by movement, muscle or equipment" type="search" id="findMove">
 <div class="shelves">${Object.keys(shelves)
   .map((v) => `<button data-shelf="${v}" aria-pressed="false">${v}</button>`)
   .join("")}</div>
 <details class="filters"><summary>Refine by movement, equipment or level</summary><div class="facets">${select("pattern", "All movements")}${select("equipment", "All equipment")}${select("level", "All levels")}</div></details>
 <div class="count"><b id="matches" aria-live="polite"></b><button class="link" id="resetSearch">Reset</button></div></header>
 <p id="shelfNote" hidden></p><div class="move-grid"></div><button class="secondary" id="moreMoves">Show more</button><p class="tip">Simplified illustrations. For more instruction see <a href="https://www.acefitness.org/resources/everyone/exercise-library/" target="_blank" rel="noopener">ACE</a>, <a href="https://www.nhs.uk/live-well/exercise/strength-exercises/" target="_blank" rel="noopener">NHS strength exercises</a> and <a href="https://acsm.org/resistance-training-guidelines-update-2026/" target="_blank" rel="noopener">ACSM guidance</a>.</p>`;
  const selectors = [...dialog.querySelectorAll("select")];
  function filter(expand = false) {
    if (!expand) limit = 12;
    for (const button of dialog.querySelectorAll("[data-shelf]"))
      button.setAttribute("aria-pressed", button.dataset.shelf === shelf);
    const note = el("shelfNote");
    note.textContent =
      shelf === "Push-ups"
        ? "Choose one to practise. Start at the wall for less load, or try tabletop on a mat. Use a stable, fixed support for inclines."
        : shelf === "Weight options"
          ? "Open a movement to compare weighted and bodyweight versions. You can also swap it in Edit routine."
          : "";
    note.hidden = !note.textContent;
    const matches = shelves[shelf];
    const ids = typeof matches === "string" ? matches.split(" ") : null;
    const words = el("findMove")
      .value.toLowerCase()
      .split(/[\s-]+/);
    const list = Object.entries(catalog)
      .filter(([id, c]) => {
        if (ids ? !ids.includes(id) : !matches(c)) return false;
        const text = [
          id,
          c.family === pushupFamily ? "pushup pushups push ups" : "",
          id === "incline"
            ? "incline elevated"
            : id === "kneepush"
              ? "modified kneeling"
              : "",
          id === "vup"
            ? "v ups v sit jackknife"
            : id === "vraise"
              ? "v raises scaption"
              : id === "climber"
                ? "mountain climb"
                : id === "jumpjack"
                  ? "jumping jack star jumps"
                  : id === "air"
                    ? "free squat"
                    : "",
          c.name,
          c.group,
          c.pattern,
          c.type,
          c.equipment,
          cues[id][0],
          c.side ? "unilateral single" : "",
          c.equipment === "Bodyweight"
            ? "no equipment freehand free hand bodyweight"
            : "",
        ]
          .join(" ")
          .toLowerCase()
          .replaceAll("-", " ");
        return (
          words.every((q) =>
            q.length === 1
              ? text.split(" ").includes(q)
              : text.includes(q) ||
                text.replaceAll(" ", "").includes(q) ||
                (q.length > 3 &&
                  q.endsWith("s") &&
                  text.includes(q.slice(0, -1))),
          ) &&
          selectors.every(
            (s) =>
              !s.value ||
              c[s.dataset.facet].replace("Dumbbells", "Dumbbell") === s.value,
          )
        );
      })
      .sort((a, b) =>
        ids
          ? ids.indexOf(a[0]) - ids.indexOf(b[0])
          : ["Beginner", "Intermediate", "Advanced"].indexOf(a[1].level) -
              ["Beginner", "Intermediate", "Advanced"].indexOf(b[1].level) ||
            a[1].name.localeCompare(b[1].name),
      );
    el("moreMoves").hidden = list.length <= limit;
    el("moreMoves").textContent =
      "Show " + Math.min(12, Math.max(0, list.length - limit)) + " more";
    el("matches").textContent =
      shelf === "Start here"
        ? "6 ideas · Pick one to explore"
        : Math.min(limit, list.length) + " of " + list.length + " exercises";
    dialog.querySelector(".move-grid").innerHTML =
      list
        .slice(0, limit)
        .map(
          ([id, c]) =>
            `<button data-guide="${id}" class="tile"><div class="pair">${pose(id, 0)}${c.type === "hold" ? "" : pose(id, 1)}</div><span>${c.pattern} · ${c.level}</span><b>${c.name}</b><small>${c.group}</small></button>`,
        )
        .join("") || "<p>No matches. Clear a filter or try another muscle.</p>";
    if (!expand) dialog.scrollTop = 0;
  }
  for (const b of dialog.querySelectorAll("[data-shelf]"))
    b.onclick = () => {
      shelf = b.dataset.shelf;
      el("findMove").value = "";
      selectors.forEach((s) => (s.value = ""));
      filter();
    };
  el("moreMoves").onclick = () => {
    limit += 12;
    filter(true);
  };
  el("findMove").oninput = () => {
    if (shelf === "Start here") shelf = "All";
    filter();
  };
  selectors.forEach(
    (s) =>
      (s.onchange = () => {
        if (shelf === "Start here") shelf = "All";
        filter();
      }),
  );
  el("resetSearch").onclick = () => {
    shelf = "Start here";
    el("findMove").value = "";
    selectors.forEach((s) => (s.value = ""));
    filter();
  };
  filter();
  dialog.showModal();
  dialog.scrollTop = 0;
}
