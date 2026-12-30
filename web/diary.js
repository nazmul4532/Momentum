"use strict";
// Keep personal writing out of the fitness state, exports and AI prompts.
const journalPage = (() => {
  const pageRoot = el("diary");
  let leaving = false, releaseViewport;
  const prompts = [
    "What would you love to remember about today?",
    "What made you smile, even for a moment?",
    "What felt heavy today? What helped?",
    "What would you tell tomorrow’s you?",
    "What tiny win deserves a little celebration?",
  ];
  let day, version, original, days, writing, timer, loading, conflict, prompt;
  let editing, checkpoint, baseline, revisions;
  const entry = () => el("pageText");
  const changed = () => !pageRoot.hidden && entry().value !== original;
  const status = (text) => {
    const label = el("pageStatus");
    label.textContent = text;
    label.classList.toggle(
      "pendingLine",
      ["Saving…", "Opening…", "Deleting…"].includes(text),
    );
  };
  function beginEdit() {
    baseline = original;
    checkpoint = true;
    editing = true;
    el("pageHistory").close();
  }
  function showVersions() {
    const picker = el("pageVersions");
    picker.replaceChildren(...revisions.map((_, index) =>
      new Option(index ? (index + 1) + " edits ago" : "Previous version", index)
    ));
    picker.onchange = () => {
      el("pagePreview").textContent = revisions[picker.selectedIndex] || "";
      el("pagePreview").scrollTop = 0;
    };
    picker.onchange();
  }
  function update() {
    const body = entry().value.trim();
    el("wordCount").textContent =
      (body ? body.split(/\s+/u).length : 0) + " words";
    const pending = loading || !!writing;
    entry().readOnly = !editing;
    el("pageIdea").hidden = !editing || !!body;
    el("pageOptions").hidden = !editing || (!version && !changed());
    el("pageEdit").hidden = editing || !version;
    el("pageEdit").disabled = pending;
    el("showHistory").hidden = editing || !revisions.length;
    el("pageArchive").disabled = loading;
    el("pageRestore").disabled = pending;
    el("removePage").hidden = !version || !editing;
    el("removePage").disabled = pending || conflict;
    el("pageSave").hidden = !editing;
    el("pageSave").disabled = pending || conflict || !body;
    el("undoPage").hidden = !editing || !baseline || entry().value === baseline;
    el("undoPage").disabled = pending || conflict;
    el("pageConflict").hidden = !conflict;
    el("discardPage").hidden = !changed();
    el("discardPage").disabled = loading || !!writing;
  }
  function archive() {
    const list = el("pageList");
    const rows = (month, index) => datedRows(days, k =>
      `<button data-page="${esc(k)}" aria-pressed="${k === day}">${formatted(k, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</button>`,
      "Saved days will appear here.", month, index);
    list.innerHTML = rows();
    bindDatePager(list, rows);
    el("pageCount").textContent = days.length;
  }
  async function save() {
    clearTimeout(timer);
    if (writing) await writing;
    if (!changed()) return true;
    if (conflict || loading || !entry().value.trim()) return false;
    const body = entry().value;
    const keep = checkpoint;
    status("Saving…");
    writing = account("diary", { day, version, body, checkpoint: keep, op: "write" })
      .then((result) => {
        if (keep && version) revisions = [original, ...revisions].slice(0, 5);
        if (!version) baseline = body;
        checkpoint = false;
        version = result.version;
        original = body;
        if (!days.includes(day)) {
          days.unshift(day);
          days.sort().reverse();
          archive();
        }
        status(changed() ? "Unsaved changes" : saveDestination().status);
        return true;
      })
      .catch((err) => {
        conflict = err.status === 409;
        status(
          err.status === 401 || err.status === 403
            ? "Sign in to the same account in another tab, then retry here."
            : conflict
            ? err.message
            : "Unsaved · Check your connection and try again.",
        );
        return false;
      })
      .finally(() => {
        writing = null;
        update();
      });
    update();
    const ok = await writing;
    return ok && (!changed() || save());
  }
  async function loadPage(k, discard = false) {
    if (loading || !validDate(k)) return;
    el("pageDate").value = day;
    if (!discard && !(await save())) return;
    if (pageRoot.hidden || loading) return;
    clearTimeout(timer);
    loading = true;
    entry().disabled = true;
    const field = entry();
    const current = () => !pageRoot.hidden && field === entry();
    field.setAttribute("aria-busy", "true");
    status("Opening…");
    update();
    try {
      const page = await account("diary", { day: k });
      if (!current()) return;
      day = k;
      days = page.days;
      version = page.version;
      original = page.body;
      revisions = page.history || [];
      el("pageHistory").close();
      showVersions();
      editing = !version;
      baseline = original;
      checkpoint = true;
      conflict = false;
      el("pageDate").value = k;
      el("pageHeading").textContent = formatted(k, {
        weekday: "long",
        month: "long",
        day: "numeric",
      });
      entry().value = original;
      entry().scrollTop = 0;
      entry().disabled = false;
      archive();
      status(version ? saveDestination().status : "A fresh page");
      pageRoot.scrollTop = 0;
    } catch (err) {
      if (!current()) return;
      status("Couldn’t open that day. Try again.");
      entry().disabled = !days;
    } finally {
      if (current()) {
        loading = false;
        field.removeAttribute("aria-busy");
        update();
      }
    }
  }
  async function leave() {
    if (leaving || (loading && !entry().hasAttribute("aria-busy"))) return false;
    leaving = true;
    try {
      if (!(await save()) || changed()) return false;
      clearTimeout(timer);
      releaseViewport?.();
      pageRoot.hidden = true;
      pageRoot.classList.remove("expanded");
      pageRoot.replaceChildren();
      el("pageArchive").onclick = null;
      el("pageCount").textContent = "";
      original = version = baseline = "";
      editing = false;
      revisions = [];
      days = null;
      return true;
    } finally {
      leaving = false;
    }
  }
  function open() {
    if (!pageRoot.hidden) return;
    pageRoot.hidden = false;
    day = today();
    original = version = baseline = "";
    editing = false;
    revisions = [];
    conflict = loading = false;
    days = null;
    prompt = parseDate(day).getDate() % prompts.length;
    pageRoot.innerHTML = `<div class="pageDates"><button id="pagePrev" aria-label="Previous journal day">‹</button>
      <input id="pageDate" type="date" aria-label="Journal date">
      <button id="pageNext" aria-label="Next journal day">›</button><button id="pageToday">Today</button>
      <span id="pageHeading"></span>
    </div>
    <textarea autocomplete="off" spellcheck="false" autocorrect="off" maxlength="20000" id="pageText" aria-label="Private journal entry" placeholder="${prompts[prompt]}" disabled></textarea>
    <div class="pageInfo"><span id="pageStatus" role="status"></span><span id="wordCount"></span></div>
    <p id="pageConflict" hidden>Copy your draft before loading the saved version.</p>
    <div class="pageActions">
      <button class="link" id="focusEntry" aria-label="Expand journal" title="Expand journal" aria-pressed="false">
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>
        </svg>
      </button>
      <button class="link" id="showHistory" hidden><span>Version </span>history</button>
      <button class="link" id="pageIdea" hidden>Another prompt</button>
      <button class="link" id="pageOptions" hidden>Options</button>
      <button class="primary" id="pageEdit" hidden>Edit entry</button>
      <button class="primary" id="pageSave" hidden>Done</button>
    </div>
    <dialog id="savedDays" aria-label="Saved days">
      <div class="modal-head"><h2>Saved days</h2><button class="close" aria-label="Close saved days">×</button></div>
      <div id="pageList"></div><p>${saveDestination().journal} Excluded from AI prompts and fitness exports.</p>
    </dialog>
    <dialog id="pageHistory" aria-label="Version history">
      <div class="modal-head"><h2>Version history</h2><button class="close" aria-label="Close history">×</button></div>
      <select id="pageVersions" aria-label="Previous journal versions"></select>
      <pre id="pagePreview" tabindex="0" aria-label="Previous entry preview"></pre>
      <button id="pageRestore" class="secondary">Restore this version</button>
    </dialog>
    <dialog id="draftOptions" aria-label="Entry options">
      <div class="modal-head"><h2>Entry options</h2><button class="close" aria-label="Close options">×</button></div>
      <button class="link" id="undoPage" hidden>Undo edits</button>
      <button class="link" id="discardPage">Discard draft</button>
      <button class="link" id="removePage">Delete entry</button>
    </dialog>`;
    for(const [button,id] of [["pageArchive","savedDays"],["showHistory","pageHistory"],["pageOptions","draftOptions"]]){
      const sheet=el(id);
      el(button).onclick=()=>sheet.showModal();
      sheet.querySelector(".close").onclick=()=>sheet.close();
      sheet.oncancel=e=>e.stopPropagation();
      sheet.onclose=e=>e.stopPropagation();
    }
    const focusButton = el("focusEntry");
    function expand(on) {
      pageRoot.classList.toggle("expanded", on);
      focusButton.setAttribute("aria-pressed", String(on));
      focusButton.title = on ? "Return to tabs" : "Expand journal";
      focusButton.setAttribute("aria-label", focusButton.title);
      focusButton.querySelector("path").setAttribute("d", on
        ? "M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5"
        : "M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5");
    }
    focusButton.onclick = () => expand(!pageRoot.classList.contains("expanded"));
    pageRoot.onkeydown = e => {
      if (e.key === "Escape" && !pageRoot.querySelector("dialog[open]")) expand(false);
    };
    // Android keyboards shrink the visual viewport even when dvh stays fixed.
    const viewport = window.visualViewport;
    const fit = () => {
      pageRoot.closest(".shell").style.setProperty("--journal-room", (viewport?.height || innerHeight) + "px");
    };
    fit();
    viewport?.addEventListener("resize", fit);
    releaseViewport = () => {
      viewport?.removeEventListener("resize", fit);
      pageRoot.closest(".shell").style.removeProperty("--journal-room");
    };
    el("pageEdit").onclick = () => {
      beginEdit();
      update();
      status("Editing · Autosave on");
      entry().focus();
    };
    async function finish() {
      if (loading || writing || !editing) return;
      const current = entry();
      current.readOnly = true;
      if (!(await save()) || pageRoot.hidden || current !== entry() || loading) {
        if (!pageRoot.hidden && current === entry()) update();
        return;
      }
      editing = false;
      baseline = original;
      showVersions();
      status(saveDestination().status);
      update();
      el("pageEdit").focus();
    }
    el("pageSave").onclick = finish;
    el("undoPage").onclick = () => {
      if (writing || loading || conflict || !baseline ||
          !confirm("Return to the text you started with? Unsaved typing will be discarded.")) return;
      el("draftOptions").close();
      clearTimeout(timer);
      entry().value = baseline;
      checkpoint = true;
      finish();
    };
    el("pageRestore").onclick = () => {
      const prior = revisions[el("pageVersions").selectedIndex];
      if (!prior || writing || loading || editing ||
          !confirm("Restore this version? Your current entry will be kept in version history.")) return;
      beginEdit();
      entry().value = prior;
      finish();
    };
    el("pageDate").onchange = (e) => loadPage(e.target.value);
    el("pagePrev").onclick = () => loadPage(shift(day, -1));
    el("pageNext").onclick = () => loadPage(shift(day, 1));
    el("pageToday").onclick = () => loadPage(today());
    el("pageList").onclick = (e) => {
      if (e.target.dataset.page) { el("savedDays").close(); loadPage(e.target.dataset.page); }
    };
    el("pageIdea").onclick = () =>
      (entry().placeholder = prompts[++prompt % prompts.length]);
    entry().oninput = () => {
      if (!editing) return;
      clearTimeout(timer);
      update();
      if (conflict) return;
      status(
        !changed()
          ? "No changes"
          : entry().value.trim()
            ? "Unsaved changes"
            : "Use Delete entry or discard this draft.",
      );
      if (changed() && entry().value.trim()) timer = setTimeout(save, 800);
    };
    el("discardPage").onclick = async () => {
      if (
        loading ||
        writing ||
        !confirm("Discard your unsaved writing and reload this day?")
      )
        return;
      el("draftOptions").close();
      clearTimeout(timer);
      if (writing) await writing;
      loadPage(day, true);
    };
    el("removePage").onclick = async () => {
      if (
        loading ||
        writing ||
        conflict ||
        !confirm("Delete this entry, all its saved versions and any draft? This cannot be undone.")
      )
        return;
      el("draftOptions").close();
      clearTimeout(timer);
      loading = true;
      entry().disabled = true;
      status("Deleting…");
      try {
        if (writing) await writing;
        await account("diary", { day, version, op: "delete" });
        days = days.filter((k) => k !== day);
        archive();
        original = entry().value = version = "";
        revisions = [];
        showVersions();
        beginEdit();
        status("Entry deleted");
      } catch (e) {
        status(
          e.status === 409
            ? "Another device edited this day. Reopen it before deleting."
            : "Couldn’t delete. Please retry.",
        );
      } finally {
        loading = false;
        entry().disabled = false;
        update();
      }
    };
    loadPage(day);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && changed()) save();
  });
  window.addEventListener("beforeunload", (e) => {
    if (changed()) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
  return {open, leave};
})();
