"use strict";
// Keep personal writing out of the fitness state, exports and AI prompts.
(() => {
  const dialog = el("diary");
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
  const changed = () => dialog.open && entry().value !== original;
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
    el("pageList").innerHTML =
      days
        .map(
          (k) =>
            `<button data-page="${esc(k)}" aria-pressed="${k === day}">${formatted(k, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</button>`,
        )
        .join("") || "<p>Saved days will appear here.</p>";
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
        status(changed() ? "Unsaved changes" : "Saved on PC");
        return true;
      })
      .catch((err) => {
        conflict = err.status === 409;
        status(
          conflict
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
    if (!dialog.open || loading) return;
    clearTimeout(timer);
    loading = true;
    entry().disabled = true;
    const field = entry();
    const current = () => dialog.open && field === entry();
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
      status(version ? "Saved on PC" : "A fresh page");
      dialog.scrollTop = 0;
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
  async function close() {
    if (loading && entry().hasAttribute("aria-busy") && !changed())
      return dialog.close();
    if (loading) return;
    if (!(await save()) || loading) return;
    dialog.close();
  }
  function open() {
    day = today();
    original = version = baseline = "";
    editing = false;
    revisions = [];
    conflict = loading = false;
    days = null;
    prompt = parseDate(day).getDate() % prompts.length;
    dialog.innerHTML = `<div class="modal-head"><h2 id="diaryTitle">Journal</h2>
    <button id="pageArchive" class="link">Saved days <span id="pageCount"></span></button>
    <button id="pageClose" class="close" aria-label="Close journal">×</button></div>
    <div class="pageDates"><button id="pagePrev" aria-label="Previous journal day">‹</button>
      <input id="pageDate" type="date" aria-label="Journal date">
      <button id="pageNext" aria-label="Next journal day">›</button><button id="pageToday">Today</button>
      <span id="pageHeading"></span>
    </div>
    <textarea autocomplete="off" spellcheck="false" autocorrect="off" maxlength="20000" id="pageText" aria-label="Private journal entry" placeholder="${prompts[prompt]}" disabled></textarea>
    <div class="pageInfo"><span id="pageStatus" role="status"></span><span id="wordCount"></span></div>
    <p id="pageConflict" hidden>Copy your draft before discarding it to load the version on the PC.</p>
    <div class="pageActions">
      <button class="link" id="showHistory" hidden>Version history</button>
      <button class="link" id="pageIdea" hidden>Another prompt</button>
      <button class="link" id="pageOptions" hidden>Options</button>
      <button class="primary" id="pageEdit" hidden>Edit entry</button>
      <button class="primary" id="pageSave" hidden>Done</button>
    </div>
    <dialog id="savedDays" aria-label="Saved days">
      <div class="modal-head"><h2>Saved days</h2><button class="close" aria-label="Close saved days">×</button></div>
      <div id="pageList"></div><p>Autosaved to your account on the PC. Entries stay out of AI prompts and fitness exports.</p>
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
    dialog.showModal();
    // Android keyboards shrink the visual viewport even when dvh stays fixed.
    const viewport = window.visualViewport;
    const fit = () => {
      dialog.style.setProperty("--available", (viewport?.height || innerHeight) + "px");
    };
    fit();
    viewport?.addEventListener("resize", fit);
    dialog.addEventListener("close", () => viewport?.removeEventListener("resize", fit), {once:true});
    el("pageClose").onclick = close;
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
      if (!(await save()) || !dialog.open || current !== entry() || loading) {
        if (dialog.open && current === entry()) update();
        return;
      }
      editing = false;
      baseline = original;
      showVersions();
      status("Saved on PC");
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
  dialog.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  dialog.onclose = () => {
    if (dialog.open) return;
    clearTimeout(timer);
    dialog.replaceChildren();
    original = version = baseline = "";
    editing = false;
    revisions = [];
    days = null;
  };
  el("openDiary").onclick = open;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && changed()) save();
  });
  window.addEventListener("beforeunload", (e) => {
    if (changed()) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
})();
