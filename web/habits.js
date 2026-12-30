"use strict";

function habitStats(track, end, start = "") {
  const hits = Object.keys(track.hits)
    .filter((day) => day >= start && day <= end && track.hits[day])
    .sort();
  let best = 0,
    run = 0,
    prev;
  for (const day of hits) {
    run = prev && shift(prev, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return { hits, best, current: prev === end ? run : 0 };
}

function habitWeek(day) {
  return weekKeys(day);
}

function habitRows(tracks, dates, now) {
  if (!tracks.length)
    return '<div class="habitEmpty"><h3>Try a 10-minute walk or a daily read</h3><button class="primary" data-add-habit>Add your first habit</button></div>';
  return tracks
    .map((track, i) => {
      const { hits, best, current } = habitStats(track, now);
      const count = hits.length,
        target = track.target;
      const name = esc(track.name);
      const week = dates.filter((d) => d <= now && track.hits[d]).length;
      return `<article class="habitCard">
    <div class="habitLine"><h3>${name}</h3><button class="link" data-edit-habit="${i}" aria-label="Edit ${name}">Edit</button></div>
    <div class="habitMeta"><span><b>${week}/7</b> days</span><span><b>${count}</b> ${count === 1 ? "day" : "days"} total</span><span>Streak <b>${current}</b></span><span>Best <b>${best}</b></span></div>
    ${target ? `<div class="habitTarget"><progress aria-label="Target days" max="${target}" value="${Math.min(count, target)}"></progress><span>${count >= target ? "Goal reached" : count + " / " + target + (target === 1 ? " day" : " days")}</span></div>` : ""}
    <div class="habitDays">${dates
      .map((day) => {
        const checked = day <= now && !!track.hits[day];
        return `<button data-track="${i}" data-date="${day}" aria-label="${name}, ${formatted(day)}" aria-pressed="${checked}" ${day === now ? 'aria-current="date"' : ""} ${day > now ? "disabled" : ""}>
        <small>${formatted(day, { weekday: "short" })}</small><b>${parseDate(day).getDate()}</b><span aria-hidden="true">${checked ? "✓" : day > now ? "·" : "○"}</span></button>`;
      })
      .join("")}</div></article>`;
    })
    .join("");
}

let showHabitPage;
function setupHabits() {
  const board = el("habitBoard"),
    editor = el("habitEditor");
  let anchor,
    editing,
    saveId = 0;
  const tracks = () => state.personal.tracks;
  function draw() {
    const now = today(),
      dates = habitWeek(anchor);
    const label = (day) =>
      formatted(day, { month: "short", day: "numeric", year: "numeric" });
    board.querySelector("header").hidden = !tracks().length;
    const from = dates[0].slice(0,4) === dates[6].slice(0,4)
      ? formatted(dates[0], { month: "short", day: "numeric" }) : label(dates[0]);
    el("habitRange").textContent = from + " to " + label(dates[6]);
    el("habitNext").disabled = dates[6] >= now;
    el("habitToday").disabled = dates.includes(now);
    el("habitPrev").disabled = dates[0] <= "0001-01-07";
    el("addHabit").hidden = !tracks().length || tracks().length >= 16;
    el("habitCount").textContent =
      tracks().filter((t) => t.hits[now]).length +
      " of " +
      tracks().length +
      " done today";
    el("habitList").innerHTML = habitRows(tracks(), dates, now);
  }
  showHabitPage = () => {
    state.personal ??= normalizePersonal();
    if (board.hidden) {
      anchor = today();
      el("habitStatus").textContent = "";
      board.hidden = false;
    }
    draw();
  };
  async function save() {
    persist();
    draw();
    if (view === "today") render();
    if (
      el("personalPanel").open &&
      el("personalPanel").dataset.page === "goals"
    ) {
      const draft = el("newTrack")?.elements.title.value;
      openPersonal("goals");
      if (draft && el("newTrack")) el("newTrack").elements.title.value = draft;
    }
    const n = ++saveId;
    el("habitStatus").textContent = "Saving…";
    const ok = await flush();
    if (n === saveId)
      el("habitStatus").textContent = ok
        ? saveDestination().status
        : "Unsaved · check your connection";
  }
  function edit(i) {
    editing = tracks()[i];
    if (!editing && tracks().length >= 16) return;
    el("habitEditorTitle").textContent = editing ? "Edit habit" : "New habit";
    el("habitName").value = editing?.name || "";
    el("habitName").setCustomValidity("");
    el("habitTarget").value = editing?.target || "";
    el("removeHabit").hidden = !editing;
    editor.showModal();
    el("habitName").focus();
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-habits]")) navigate("habits");
  });
  board.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-add-habit")) return edit();
    if (b.hasAttribute("data-edit-habit")) return edit(+b.dataset.editHabit);
    if (b.dataset.track !== undefined) {
      const day = b.dataset.date,
        track = tracks()[+b.dataset.track];
      if (!track || !validDate(day) || day > today()) return;
      toggleHabit(track, day);
      save();
      board
        .querySelector(`[data-track="${+b.dataset.track}"][data-date="${day}"]`)
        ?.focus({ preventScroll: true });
      return;
    }
    if (b.id === "habitToday") anchor = today();
    else if (b.id === "habitPrev" || b.id === "habitNext")
      anchor = shift(anchor, b.id === "habitPrev" ? -7 : 7);
    else return;
    draw();
  };
  el("habitName").oninput = (e) => e.target.setCustomValidity("");
  el("habitForm").onsubmit = (e) => {
    e.preventDefault();
    const field = el("habitName"),
      name = field.value.trim(),
      target = Number(el("habitTarget").value);
    if (!name) {
      field.setCustomValidity("Enter a habit name.");
      field.reportValidity();
      return;
    }
    if (editing) Object.assign(editing, { name, target });
    else if (tracks().length < 16) {
      tracks().push({ name, target, hits: {} });
      anchor = today();
    }
    editor.close();
    save();
    if (!editing)
      el("habitList").lastElementChild?.scrollIntoView({ block: "nearest" });
  };
  el("removeHabit").onclick = () => {
    const i = tracks().indexOf(editing);
    if (
      i < 0 ||
      !confirm("Delete “" + editing.name + "” and all its checkmarks?")
    )
      return;
    tracks().splice(i, 1);
    editor.close();
    save();
  };
}
