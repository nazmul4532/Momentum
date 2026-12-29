"use strict";
function openEditor() {
  editorItems = copy(getDay().plan);
  $("#editorError").textContent = "";
  $("#addExercise").innerHTML = [
    ...new Set(Object.values(catalog).map((c) => c.pattern)),
  ]
    .map(
      (pattern) =>
        `<optgroup label="${esc(pattern)}">${Object.entries(catalog)
          .filter(([, c]) => c.pattern === pattern)
          .map(([id, c]) => `<option value="${id}">${esc(c.name)}</option>`)
          .join("")}</optgroup>`,
    )
    .join("");
  renderEditor();
  $("#editor").showModal();
}
function renderEditor() {
  $("#editRows").innerHTML = editorItems.length
    ? editorItems
        .map((x, i) => {
          let c = catalog[x.id];
          return `<div class="edit-item"><div><h3>${esc(c.name)}</h3><p style="font-size:11px">${esc(c.group)}</p></div><label>${c.type === "cardio" ? "Minutes" : "Sets"}<input type="number" data-edit="${i}" data-field="${c.type === "cardio" ? "minutes" : "sets"}" min="1" max="${c.type === "cardio" ? 30 : 3}" value="${c.type === "cardio" ? x.minutes : x.sets}" required></label>${c.type === "cardio" ? "<span></span>" : `<label>${usesSeconds(x) ? "Seconds" : "Reps"}<input type="number" data-edit="${i}" data-field="reps" min="${usesSeconds(x) ? 10 : 5}" max="${usesSeconds(x) ? 60 : 15}" value="${x.reps}" required></label>`}<button type="button" data-remove="${i}" aria-label="Remove ${esc(c.name)}">×</button>${c.family && !x.done && !x.logged && !x.completedSets ? `<label class="swapRow">Swap variation<select data-swap="${i}" aria-label="Variation for ${esc(c.name)}">${c.family.map((k) => `<option value="${k}" ${k === x.id ? "selected" : ""}>${esc(catalog[k].name)} · ${catalog[k].level}</option>`).join("")}</select></label>` : ""}</div>`;
        })
        .join("")
    : '<div class="empty">Rest day. Add an exercise if you want.</div>';
}
function swapVariation(index, id) {
  editorSync();
  const x = editorItems[index];
  if (
    !x ||
    x.done ||
    x.logged ||
    x.completedSets ||
    !catalog[x.id].family?.includes(id) ||
    id === x.id
  )
    return;
  editorItems[index] = { ...item(id, x.sets, x.reps), tempo: x.tempo };
  renderEditor();
  document.querySelector('[data-swap="' + index + '"]')?.focus();
}
function editorSync() {
  document.querySelectorAll("[data-edit]").forEach((el) => {
    let x = editorItems[+el.dataset.edit];
    if (x) x[el.dataset.field] = Number(el.value);
  });
}
function saveEdited() {
  editorSync();
  try {
    let normalized = normalizePlan(editorItems, true);
    let d = writeDay();
    d.source = "edited";
    delete d.resume;
    d.plan = normalized.map((x, i) => {
      let old = getDay().plan[i];
      if (
        !old ||
        old.id !== x.id ||
        old.sets !== x.sets ||
        old.reps !== x.reps ||
        old.minutes !== x.minutes ||
        old.unit !== x.unit
      ) {
        x.done = false;
        x.completedSets = 0;
        x.part = 0;
        x.sideTwo = false;
        x.logged = 0;
      }
      return x;
    });
    persist();
    $("#editor").close();
    render();
    notify("Routine saved");
  } catch (e) {
    $("#editorError").textContent = e.message;
  }
}
