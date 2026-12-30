"use strict";
const $ = (s) => document.querySelector(s);
// Keep drafts in this signed-in tab only. Saving a note is explicit.
const noteDrafts = new Map();
document.addEventListener("input", (e) => {
  if (e.target.dataset?.kg !== undefined) return recordLoad(e.target);
  const recap = e.target.id === "recapNote";
  if (!recap && e.target.id !== "note") return;
  const date = recap ? sessionDate : selected;
  if (e.target.value === getDay(date).note) noteDrafts.delete(date);
  else noteDrafts.set(date, e.target.value);
  if (recap && selected === date && $("#note")) $("#note").value = e.target.value;
  noteStatus(date, noteDrafts.has(date) ? "Unsaved draft" : "");
});
function noteStatus(date, label) {
  const fields = [];
  if (selected === date) fields.push($("#noteStatus"));
  if ($("#recapNoteStatus") && sessionDate === date) fields.push($("#recapNoteStatus"));
  for (const field of fields)
    if (field && field.textContent !== label) field.textContent = label;
}
document.addEventListener("keydown", (e) => {
  if (
    ["note", "recapNote"].includes(e.target.id) &&
    (e.ctrlKey || e.metaKey) &&
    e.key.toLowerCase() === "s"
  ) {
    e.preventDefault();
    e.target.form.requestSubmit();
  }
});

function timedLog(day, part) {
  return (day.sessions || []).reduce(
    (sum, entry) => sum + (part ? entry[part] || 0 : (entry.work || 0) + (entry.rest || 0)),
    0,
  );
}
function notify(t) {
  let el = $("#toast");
  el.textContent = t;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3300);
}
function manualMinutes(d) {
  // Only use the planned duration when a timed item was checked off manually.
  return (d.extra || 0) + d.plan.reduce(
    (sum, x) => sum + (x.done && !x.logged ? x.minutes || 0 : 0), 0,
  );
}
function activeTime(d) {
  return timedLog(d, "work") + manualMinutes(d) * 60000;
}
function activeMinutes(d) {
  return Math.floor(activeTime(d) / 60000);
}
const completed = (d) => d.plan.filter((x) => x.done).length;
const isSession = (d) => d.plan.length > 0 && completed(d) === d.plan.length;
const strengthSession = (d) =>
  isSession(d) &&
  d.plan.some(
    (x) =>
      catalog[x.id].type !== "cardio" && catalog[x.id].pattern !== "Cardio",
  );
const ratio = (a, b) => Math.min(100, b ? Math.round((a / b) * 100) : 0);
function weekKeys(s = selected, start = state.personal?.weekStart) {
  const n = (parseDate(s).getDay() + (start === "Sunday" ? 0 : 6)) % 7;
  return Array.from({ length: 7 }, (_, i) => shift(s, i - n));
}
function planName(d) {
  if (!d.plan.length) return "Rest day";
  if (
    d.plan.length === 1 &&
    !["walk", "cycle", "mobility"].includes(d.plan[0].id)
  )
    return catalog[d.plan[0].id].name;
  if (d.plan.every((x) => catalog[x.id].pattern === "Mobility"))
    return "Mobility session";
  if (
    d.plan.some(
      (x) =>
        catalog[x.id].type !== "cardio" && catalog[x.id].pattern !== "Cardio",
    )
  ) {
    if (d.plan.some((x) => catalog[x.id].interval)) return "Cardio & strength";
    const lifts = d.plan.filter((x) => !x.minutes);
    if (
      lifts.length >= 3 &&
      lifts.every(
        (x) =>
          blocks.legday.includes(x.id) ||
          ["squat", "weightedbridge", "rdl", "dbcalf"].includes(x.id),
      )
    )
      return "Leg day";
    const parts = new Set(
      d.plan
        .map((x) => catalog[x.id].pattern)
        .filter((x) => !["Cardio", "Mobility"].includes(x)),
    );
    if (
      [...parts].every((p) => ["Squat & lunge", "Hinge & glutes"].includes(p))
    )
      return "Leg day";
    if (parts.size === 1 && parts.has("Core")) return "Core workout";
    if (
      [...parts].every((p) => ["Push", "Pull", "Arms & shoulders"].includes(p))
    )
      return "Upper-body strength";
    return "Full-body strength";
  }
  if (
    d.plan.some(
      (x) =>
        catalog[x.id].pattern === "Cardio" && catalog[x.id].type === "strength",
    )
  )
    return "Bodyweight cardio";
  if (d.plan.every((x) => x.id === "mobility")) return "Gentle mobility";
  if (d.plan.some((x) => x.id === "cycle"))
    return d.plan.length > 1 ? "Mixed cardio" : "Easy cycling";
  return d.plan.some((x) => x.id === "walk")
    ? "Walking & recovery"
    : "Low-impact cardio";
}
function dose(x) {
  let c = catalog[x.id];
  return c.type === "cardio"
    ? x.minutes + " min"
    : usesSeconds(x)
      ? x.sets +
        " × " +
        x.reps +
        (c.side && !c.interval ? " sec / side" : " sec")
      : x.sets + " × " + x.reps + (c.side ? " reps / side" : " reps");
}
function setDate(s) {
  if (!validDate(s)) return;
  const changed = selected !== s;
  if (changed) expandedRoutineDate = null;
  if (changed) {
    $("#prompt").value = "";
    $("#coachMode").value = "auto";
    proposal = null;
    messages = [];
    requestVersion++;
    busy = false;
    coachDay = s;
  }
  selected = s;
  render();
  if (changed) $(".hero")?.classList.add("viewEnter");
}
function showHelpReply(question,answer) {
  messages.push({role:"user",text:question,chat:true,privateReport:true},
    {role:"assistant",text:answer,chat:true,privateReport:true});
  paintCoach();
}
function paintCoach() {
  $("#coachDate").textContent = formatted(selected, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  $("#chatSource").textContent = coachSource();
  const stream = $("#coachStream");
  stream.innerHTML = renderCoach();
  $("#chatForm button").disabled = busy;
  const preview = stream.querySelector(".proposal");
  $("#coachMode").disabled = busy;
  const last = stream.querySelector("#chatLog .bubble:last-child");
  stream.scrollTop =
    messages.at(-1)?.chat && last
      ? last.offsetTop - stream.offsetTop - 10
      : preview && preview.offsetHeight > stream.clientHeight
        ? preview.offsetTop - stream.offsetTop
        : stream.scrollHeight;
  if (typeof syncTools === "function") syncTools();
}
function resetBrowseScroll() {
  window.scrollTo(0, 0);
  $(".shell").scrollTop = 0;
}
const browsePage = v => v === "library" || v === "help";
let helpSection = "Guide";
async function navigate(v, fromHistory = false) {
  if (v === "admin" && !ownerPC) return;
  if (v === "coach") {
    const panel = $("#coachPanel");
    if (!panel.open) panel.showModal();
    paintCoach();
    if (typeof window !== "undefined" && matchMedia("(pointer: fine)").matches)
      $("#prompt").focus();
    return;
  }
  if (view === "journal" && v !== view && !(await journalPage.leave())) return;
  if (v === "habits" || v === "journal" || v === "weight") {
    if ($("#personalPanel").open) $("#personalPanel").close();
  }
  if ($("#coachPanel").open) $("#coachPanel").close();
  const changed = view !== v;
  if (changed && !fromHistory && typeof window !== "undefined" && (browsePage(v) || browsePage(view))) {
    history.replaceState({ ...history.state, momentumPage: view }, "");
    history.pushState({ momentumPage: v }, "");
  }
  view = v;
  render();
  if (changed) {
    const page = browsePage(v) ? $(v === "help" ? "#aboutPanel" : "#library") : $("#content").firstElementChild;
    page?.classList.add("viewEnter");
  }
  if (typeof window !== "undefined") {
    resetBrowseScroll();
    $("#heading").focus({ preventScroll: true });
  }
  if (v === "settings" && state.profile.mode === "ai") refreshModels();
}
function render() {
  applyProfile();
  $("#weightNav").hidden = !!state.personal?.hideWeight;
  if (view === "weight" && state.personal?.hideWeight) view = "history";
  $("#adminTab").hidden = typeof ownerPC === "undefined" || !ownerPC;
  document.querySelectorAll(".nav").forEach((b) => {
    const current = b.dataset.view === view;
    b.classList.toggle("active", current);
    if (current) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  $("#topDate").textContent = formatted(view === "weight" ? today() : selected, {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const journal = view === "journal", habits = view === "habits";
  $("#calendarButton").hidden = !["today","history"].includes(view);
  $("#topDate").hidden = journal || habits || browsePage(view);
  $("#browseBack").hidden = !browsePage(view);
  const enteringHelp = view === "help" && $("#aboutPanel").hidden;
  $("#aboutPanel").hidden = view !== "help";
  $("#library").hidden = view !== "library";
  $("#pageArchive").hidden = !journal;
  $("#content").hidden = journal || habits || browsePage(view);
  if (!habits) $("#habitBoard").hidden = true;
  if (!$("#calendarDialog").open) $("#date").value = selected;
  $("#heading").textContent = {
    today: "Your training day",
    library: "Exercises",
    help: "Help center",
    history: "Your progress",
    weight: "Body weight",
    journal: "Journal",
    habits: "Habits",
    settings: "My profile",
    admin: "Admin",
  }[view];
  if (typeof syncTools === "function") syncTools();
  $("#content").innerHTML =
    (storageError
      ? '<div class="tip">This journal could not be read. Reconnect to the PC before editing.</div>'
      : "") +
    {
      today: renderToday,
      library: () => "",
      help: () => "",
      history: renderHistory,
      weight: renderWeight,
      habits: () => "",
      journal: () => "",
      settings: renderSettings,
      admin: () => (ownerPC ? adminPage() : ""),
    }[view]();
  if (view === "history") bindDatePager(el("workoutDays"), workoutDays);
  if (view === "library" && !$("#library").firstElementChild) mountLibrary();
  if (enteringHelp) mountHelp(helpSection);
  if (journal) journalPage.open();
  if (habits) showHabitPage();
  if (view === "admin" && ownerPC) bindAdmin();
  if (typeof identity !== "undefined" && !document.hidden) reminderTick();
  if ($("#coachPanel").open) paintCoach();
}
function exportData() {
  let b = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    }),
    a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = "momentum-backup-" + today() + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  notify("Backup exported");
}
document.addEventListener("click", async (e) => {
  if (e.target.closest("#chatTools")) {
    $("#coachUtilities").innerHTML = coachUtilities();
    $("#coachOptions").showModal();
    $("#coachOptions").scrollTop = 0;
    return;
  }
  if (e.target.closest("#coachOptions [data-personal],#coachOptions [data-act],#coachOptions [data-report],#coachOptions [data-about]"))
    $("#coachOptions").close();
  if (e.target.closest("#browseBack")) return history.back();
  if (e.target.closest("[data-about]")) {
    helpSection = e.target.closest("#chatSource") ? "FAQ" : "Guide";
    if (view === "help") mountHelp(helpSection);
    return navigate("help");
  }
  const explain = e.target.closest("[data-explain]");
  if (explain) {
    const topic = allHelpTopics().find(([id]) => id === explain.dataset.explain);
    if (!topic || busy) return;
    if (!$("#coachPanel").open) navigate("coach");
    showHelpReply(topic[1],topic[2]);
    return;
  }
  const rack = e.target.closest("[data-rack-turn]");
  if (rack) {
    const sizes = messages[+rack.dataset.rackTurn]?.inventory;
    if (sizes) openProfile(false, sizes);
    return;
  }
  const reuse = e.target.closest(".reuseLoad");
  if (reuse) {
    const input = reuse.parentElement.querySelector("input");
    input.value = reuse.dataset.last;
    return recordLoad(input);
  }
  if (e.target.closest("[data-home]")) {
    if (selected !== today()) setDate(today());
    navigate("today");
    return;
  }
  let nav = e.target.closest("[data-view]");
  if (nav) {
    if (
      nav.dataset.view === "today" &&
      view === "today" &&
      selected !== today()
    )
      setDate(today());
    if (nav.dataset.view === "help") helpSection = "Guide";
    navigate(nav.dataset.view);
    return;
  }
  let b = e.target.closest("[data-act]");
  if (b) {
    let a = b.dataset.act;
    if (a === "edit") openEditor();
    if (a === "session") startSession();
    if (a === "routine-list" || a === "focus-workout") {
      expandedRoutineDate = a === "routine-list" && expandedRoutineDate === selected ? null : selected;
      $("#routinePreview").innerHTML = routinePreview(getDay());
      $('#workout [data-act="routine-list"]')?.focus({preventScroll:true});
    }
    if (a === "focus-workout")
      $("#workout")?.scrollIntoView({
        behavior:
          state.profile.still ||
          matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
      });
    if (a === "toggle") {
      let x = writeDay().plan[+b.dataset.i];
      if (x) {
        delete writeDay().resume;
        x.completedSets = 0;
        x.part = 0;
        x.sideTwo = false;
        x.done = !x.done;
        persist();
        render();
        const check = $(`[data-act="toggle"][data-i="${b.dataset.i}"]`);
        if (!check) $('#workout [data-act="toggle"]')?.focus({preventScroll:true});
        check?.focus({ preventScroll: true });
        if (x.done) check?.classList.add("checkedNow");
        if (x.done && isSession(getDay())) {
          celebrate();
          showCompletionNote();
        }
      }
    }
    if (a === "day") {
      setDate(b.dataset.date);
      $(".day.selected")?.focus({ preventScroll: true });
    }
    if (a === "open-day") {
      setDate(b.dataset.date);
      navigate("today");
    }
    if (a === "coach" || a === "settings") navigate(a);
    if (b.id === "customize") openProfile();
    if (
      a === "clear-chat" &&
      !busy &&
      confirm(
        "Clear this conversation and its previews? Saved workouts stay unchanged.",
      )
    ) {
      messages = [];
      proposal = null;
      pendingStyle = null;
      requestVersion++;
      $("#coachMode").value = "auto";
      paintCoach();
      $("#prompt").focus();
    }
    if (a === "open-destination") {
      const entry = coachDestinations().get(
        messages[Number(b.dataset.turn)]?.destination,
      );
      if (!entry) return;
      $("#coachPanel").close();
      await entry.open();
      return;
    }
    if (a === "enable-chat") {
      if (!models.length) await refreshModels();
      if (!models.length) return navigate("settings");
      if (!models.includes(state.profile.model))
        state.profile.model = preferredModel(models);
      switchAI("ai", true);
      $("#prompt").focus();
    }
    if (a === "resolve-intent") {
      if ($("#prompt").value.trim()) return notify("Send or clear your draft first.");
      return resolveClarification(b.dataset.choice);
    }
    if (a === "draft-question") {
      const question = messages.at(-1)?.followups?.[Number(b.dataset.index)];
      const field = $("#prompt");
      if (question && (!field.value.trim() || confirm("Replace your draft?"))) {
        field.value = question;
        field.focus();
      }
      return;
    }
    if (a === "prompt") {
      $("#coachMode").value = "auto";
      sendCoach(b.dataset.prompt, null, b.hasAttribute("data-plan-request"));
    }
    if (a === "replan") previewReplan();
    if (a === "apply" && proposal && coachDay === selected) {
      if (
        confirm(
          "Replace this day’s routine and reset its exercise completion and weight logs?",
        )
      ) {
        writeDay().plan = copy(proposal);
        if (pendingStyle?.scope === "save")
          Object.assign(state.profile, pendingStyle.style);
        pendingStyle = null;
        writeDay().source = state.profile.mode;
        persist();
        proposal = null;
        messages.push({
          role: "assistant",
          text: "Your routine has been updated.",
        });
        navigate("today");
        notify("Suggested routine applied");
      }
    }
    if (a === "applySchedule") applySchedule();
    if (a === "dismiss") {
      schedule = null;
      proposal = null;
      render();
    }
    if (a === "refresh-models") refreshModels();
    if (a === "export") exportData();
    if (a === "import") $("#importFile").click();
    if (
      a === "erase" &&
      confirm(
        "Delete all fitness data, goals, saved memories, reminders and settings? Your private Journal stays separate. Export a backup first if you want to keep them.",
      )
    ) {
      noteDrafts.clear();
      state = copy(defaults);
      messages = [];
      proposal = null;
      requestVersion++;
      busy = false;
      persist();
      render();
      notify("Data reset");
    }
    return;
  }
  let rem = e.target.closest("[data-remove]");
  if (rem) {
    editorSync();
    editorItems.splice(+rem.dataset.remove, 1);
    renderEditor();
  }
});
$("#calendarButton").onclick = () => {
  $("#date").value = selected;
  $("#calendarDialog").showModal();
  $("#date").focus();
};
function offsetDay(n) {
  const input = $("#date");
  input.value = shift(validDate(input.value) ? input.value : selected, n);
}
$("#prev").onclick = () => offsetDay(-1);
$("#next").onclick = () => offsetDay(1);
$("#jump").onclick = () => {
  $("#calendarDialog").close();
  setDate(today());
};
$("#dateForm").onsubmit = (e) => {
  e.preventDefault();
  if (validDate($("#date").value)) {
    $("#calendarDialog").close();
    setDate($("#date").value);
  }
};
$("#closeEditor").onclick = () => $("#editor").close();
$("#addBtn").onclick = () => {
  editorSync();
  if (editorItems.length >= 8) {
    $("#editorError").textContent = "Maximum 8 exercises.";
    return;
  }
  let id = $("#addExercise").value,
    c = catalog[id];
  editorItems.push(
    item(
      id,
      1,
      c.type === "cardio" ? 0 : c.type === "hold" ? 20 : c.interval || 10,
      c.type === "cardio" ? 5 : 0,
    ),
  );
  renderEditor();
};
$("#resetPlan").onclick = () => {
  editorItems = defaultPlan(selected);
  renderEditor();
  $("#editorError").textContent = "";
};
$("#editorForm").onsubmit = (e) => {
  e.preventDefault();
  saveEdited();
};
function recordLoad(t) {
  if (t.validity.badInput) return;
  if (t.validity.rangeOverflow || t.validity.rangeUnderflow) {
    notify("Enter a weight from 0 to 200 kg.");
    return;
  }
  const day = t.dataset.day, i = +t.dataset.kg;
  const value = t.value === "" ? "" : clampDecimal(t.value, 0, 200);
  const suggestion = t.closest(".loadField").querySelector(".reuseLoad");
  if (suggestion) suggestion.hidden = value !== "" || getDay(day).plan[i].done;
  if (getDay(day).plan[i].kg === value) return;
  writeDay(day).plan[i].kg = value;
  persist();
}
document.addEventListener("change", async (e) => {
  let t = e.target;
  if (t.dataset.task !== undefined) {
    const card = messages[Number(t.dataset.turn)]?.card;
    if (card?.kind === "checklist")
      card.checked[Number(t.dataset.task)] = t.checked;
    return;
  }
  if (t.dataset.swap !== undefined)
    return swapVariation(+t.dataset.swap, t.value);
  if (t.id === "recovery") {
    writeDay().recovery = t.checked;
    refreshStreak(true);
    persist();
  }
  if (t.dataset.kg !== undefined) {
    const x = getDay(t.dataset.day).plan[+t.dataset.kg];
    t.value = x.kg;
  }
  if (t.id === "mode") {
    switchAI(t.value);
  }
  if (t.id === "model") {
    state.profile.model = t.value;
    persist();
    syncTools();
  }
  if (t.id === "importFile" && t.files[0]) {
    try {
      if (t.files[0].size > 5000000) throw Error("Backup exceeds 5 MB.");
      let s = normalizeState(JSON.parse(await t.files[0].text()));
      if (
        confirm(
          "Replace fitness data, trackers, memories and reminders with this backup?",
        )
      ) {
        noteDrafts.clear();
        state = s;
        proposal = null;
        messages = [];
        requestVersion++;
        busy = false;
        persist();
        render();
        notify("Backup restored");
      }
    } catch (err) {
      notify("Import failed: " + err.message);
    } finally {
      t.value = "";
    }
  }
});
document.addEventListener("submit", async (e) => {
  let f = e.target;
  if (f.id === "editorForm") return;
  e.preventDefault();
  if (f.id === "minutesForm") {
    writeDay().extra = clamp($("#extraMinutes").value, 0, 600);
    persist();
    render();
    $(".otherActivity summary").focus({ preventScroll: true });
    notify("Activity saved");
  }
  if (f.id === "noteForm" || f.id === "recapNoteForm") {
    const date = f.id === "noteForm" ? selected : sessionDate;
    const value = f.querySelector("textarea").value;
    writeDay(date).note = value.trim();
    noteDrafts.delete(date);
    noteStatus(date, "Saving…");
    persist();
    const ok = await flush();
    if (!noteDrafts.has(date) && getDay(date).note === value.trim()) {
      if (!ok) noteDrafts.set(date, value);
      noteStatus(date, ok ? saveDestination().status : "Unsaved · Retry");
    }
  }
  if (f.id === "settingsForm") {
    state.profile.goal = clamp($("#goal").value, 5, 120);
    state.personal ??= normalizePersonal();
    state.personal.weekStart = $("#weekStart").value;
    state.profile.weekly = clamp($("#weekly").value, 1, 6);
    persist();
    render();
    notify("Goals saved");
  }
  if (f.id === "chatForm") sendCoach($("#prompt").value);
});
function openCoachSetup() {
  if (location.hash !== "#setup-coach") return;
  history.replaceState(null, "", location.pathname);
  navigate("coach");
  refreshModels(true);
}
render();
if (typeof window !== "undefined") {
  $("#coachPanel").addEventListener("click", (event) => {
    if (event.target !== event.currentTarget) return;
    const r = event.target.getBoundingClientRect();
    if (
      event.clientX < r.left ||
      event.clientY < r.top ||
      event.clientX > r.right ||
      event.clientY > r.bottom
    )
      event.target.close();
  });
  window.addEventListener("popstate", event => {
    const target = event.state?.momentumPage;
    if (!target || (!browsePage(view) && !browsePage(target))) return;
    if (document.querySelector("dialog[open]")) {
      history.pushState({ momentumPage: view }, "");
      return;
    }
    navigate(target, true);
  });
  window.addEventListener("hashchange", openCoachSetup);
  if (location.hash === "#setup-coach") openCoachSetup();
  else refreshModels(!storageError && !identity.state);
}
