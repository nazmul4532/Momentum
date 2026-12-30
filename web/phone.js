"use strict";
let revision = identity.revision,
  writingState = false,
  dirty = false,
  syncing = null,
  conflicted = false;
const saveStatus = (text) => (el("saveStatus").textContent = text);
function queueSync() {
  dirty = true;
  saveStatus("Saving…");
  syncNow();
}
function syncNow() {
  if (syncing || conflicted) return syncing;
  syncing = syncJournal().finally(() => {
    syncing = null;
  });
  return syncing;
}
async function syncJournal() {
  try {
    do {
      const push = dirty;
      writingState = push;
      dirty = false;
      let result;
      try {
        result = await account(
          "journal",
          push ? { revision, state } : { revision },
        );
      } catch (err) {
        dirty ||= push;
        throw err;
      } finally {
        writingState = false;
      }
      if (!push && result.state) {
        if (
          dirty ||
          document.querySelector("dialog[open]") ||
          document.activeElement?.matches("input,select,textarea")
        ) {
          saveStatus("New changes on another device");
          return;
        }
        state = normalizeState(result.state);
        el("checkNudge").hidden = true;
        stopVoice();
        requestVersion++;
        proposal = null;
        busy = false;
        messages = [];
        render();
      }
      if (result.checkpoint) {
        identity.checkpoint = result.checkpoint;
        const line = el("backupHealth");
        if (line) line.textContent = checkpointText();
      }
      revision = result.revision;
      saveStatus(saveDestination().status);
    } while (dirty);
  } catch (err) {
    if (err.status === 409) {
      conflicted = true;
      const panel = el("syncAlert");
      panel.hidden = false;
      panel.querySelector("button").onclick = () => exportData();
      panel.querySelector("button:last-child").onclick = () =>
        location.reload();
      saveStatus("Conflicting edits");
    } else saveStatus(dirty ? "Unsaved · reconnect to PC" : "PC disconnected");
  }
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) syncNow();
});
setInterval(() => {
  if (dirty || !document.hidden) syncNow();
}, 6000);
window.addEventListener("beforeunload", (e) => {
  if (
    dirty ||
    writingState ||
    conflicted ||
    (typeof noteDrafts !== "undefined" && noteDrafts.size)
  ) {
    e.preventDefault();
    e.returnValue = "";
  }
});
async function flush() {
  if (syncing) await syncing;
  if (dirty) await syncNow();
  if (dirty || conflicted) {
    notify("Unsaved changes. Reconnect or export before leaving.");
    return false;
  }
  return true;
}
function dialogHead(title) {
  return `<div class="modal-head"><h2>${esc(title)}</h2><button class="close" data-close aria-label="Close">×</button></div>`;
}
async function phoneLink() {
  const dialog = el("pair");
  if (!dialog.open) dialog.showModal();
  dialog.innerHTML =
    dialogHead("Phone access") +
    '<p class="pendingLine" role="status">Checking the PC…</p>';
  try {
    const info = await postAccount("sharing");
    dialog.innerHTML =
      dialogHead("Phone access") +
      (info.active
        ? `<p>Scan with your phone on the same Tailscale network and sign in.</p>
           <img alt="Phone sign-in address" src="${esc(info.qr)}">
           <input readonly aria-label="Phone sign-in address" value="${esc(info.url)}">
           <p>In Android Chrome, choose ⋮ → Add to Home screen → Install.</p>
           <p class="tip">Keep Momentum open or minimized to stay connected.</p>`
        : `<p>Connect both devices to your personal Tailscale network.</p>
           <small>Requires Tailscale HTTPS certificates. Certificate logs include your PC’s DNS name.</small>`) +
      `<button id="shareAction" class="${info.active ? "danger" : "primary"}">${info.active ? "Stop phone access" : "Enable HTTPS"}</button><p class="error" role="alert"></p>`;
    el("shareAction").onclick = async (e) => {
      const restore = pendingButton(
        e.currentTarget,
        info.active ? "Stopping…" : "Connecting…",
      );
      try {
        await postAccount(info.active ? "stop-share" : "share-https");
        if (dialog.open) await phoneLink();
      } catch (err) {
        dialog.querySelector(".error").textContent = err.message;
        restore();
      }
    };
  } catch (err) {
    dialog.innerHTML =
      dialogHead("Phone access") + "<p>Unable to reach the PC.</p>";
  }
}
async function profileDialog() {
  const dialog = el("accountPanel");
  if (!dialog.open) dialog.showModal();
  dialog.innerHTML =
    dialogHead("Your account") +
    `<p><b>${esc(identity.name)}</b> · ${identity.owner ? "Owner" : identity.googleOnly ? "Family member · Google sign-in" : "Family member"}</p>
 ${ownerPC && location.search === "?studio" ? '<div class="familyButtons"><button class="secondary" id="lockHost">Sign out & minimize</button></div>' : ""}
 <div id="security"></div><details><summary>Change password</summary><form id="passwordForm" class="setting"><label>Current password<input type="password" name="old" required autocomplete="current-password"></label><label>New password · 15 or more characters<input name="password" type="password" required minlength="15" maxlength="256" autocomplete="new-password"></label><button class="secondary">Change and sign out everywhere</button></form></details>
 <p class="error" role="alert"></p>`;
  const warn = (err) =>
    (dialog.querySelector(":scope > .error").textContent = err.message);
  if (el("lockHost"))
    el("lockHost").onclick = async () => {
      if (await flush()) {
        try {
          await postAccount("lock");
          leave();
        } catch (err) {
          warn(err);
        }
      }
    };
  if (identity.googleOnly) {
    const form = el("passwordForm");
    if (phone) form.closest("details").hidden = true;
    else {
      form.closest("details").querySelector("summary").textContent =
        "Add a Momentum password";
      form.querySelector("label").remove();
      form.insertAdjacentHTML(
        "afterbegin",
        "<p>Within five minutes of signing in with Google, add a separate password for PC and phone. Both methods open this account. Never enter your Google password here.</p>",
      );
      form
        .querySelector("button")
        .insertAdjacentHTML(
          "beforebegin",
          '<label>Confirm new password<input name="again" type="password" required autocomplete="new-password"></label>',
        );
      form.querySelector("button").textContent =
        "Add password and sign out everywhere";
    }
  }
  el("passwordForm").onsubmit = async (e) => {
    e.preventDefault();
    if (!(await flush())) return;
    try {
      const data = Object.fromEntries(new FormData(e.target));
      if (identity.googleOnly && data.password !== data.again)
        throw Error("Passwords do not match.");
      delete data.again;
      e.target.reset();
      await account("password", data);
      leave();
    } catch (err) {
      warn(err);
    }
  };
  securityOptions(dialog, warn);
}

function adminPage() {
  return `<div class="adminPage">
 <section class="card"><div class="adminRow"><h2>Pending requests</h2><button class="secondary" id="refreshMembers">Refresh</button></div>
 <p role="alert" class="error"></p><div id="joinRequests" role="status">Loading requests…</div></section>
 <section class="card"><h2>Family members</h2><div id="familyList">Loading members…</div></section>
 <section class="card"><div class="adminRow"><h2>Local AI</h2><button class="secondary" id="aiControl" disabled>Checking…</button></div>
 <p id="aiStatus" role="status">Controls the AI worker for everyone on this PC and connected phones.</p></section>
 <section class="card"><h2>Invite with a code</h2><p>Single use · Expires in 24 hours</p>
 <div class="familyButtons"><button class="secondary" id="invite">Create invite</button><button class="link" id="cancelInvites">Cancel pending invites</button></div>
 <output id="inviteCode"></output></section></div>`;
}

function familyDirectory(container, rows, label, renderRow, empty) {
  if (rows.length <= 8) {
    container.innerHTML = rows.map(renderRow).join("") || `<p>${empty}</p>`;
    return;
  }
  container.innerHTML = `<div class="familySearch">
    <input type="search" aria-label="${label}" placeholder="${label}" autocomplete="off">
    <div class="adminRow"><button class="link" type="button" disabled>Previous</button>
      <small role="status"></small><button class="link" type="button">Next</button></div>
    </div><div class="familyRows"></div>`;
  const field = container.querySelector("input");
  const [prev,next] = container.querySelectorAll("button");
  let page = 0;
  function update() {
    const query = field.value.trim().toLowerCase();
    const matches = rows.filter(r => [r.name,r.ref].some(v => v?.toLowerCase().includes(query)));
    const start = page*8;
    const visible = matches.slice(start,start+8);
    prev.disabled = !page;
    next.disabled = start+8 >= matches.length;
    container.querySelector("small").textContent = matches.length
      ? `${start+1} to ${start+visible.length} of ${matches.length}` : "No matches";
    container.querySelector(".familyRows").innerHTML = visible.map(renderRow).join("");
  }
  field.oninput = () => { page=0; update(); };
  prev.onclick = () => { page--; update(); };
  next.onclick = () => { page++; update(); };
  update();
}

function bindAdmin() {
  const page = document.querySelector(".adminPage");
  const warn = (err) => {
    page.querySelector(".error").textContent = err.message;
  };
  const requests = el("joinRequests"),
    list = el("familyList"),
    code = el("inviteCode");

  if (!ownerPC) return;
  const toggle = el("aiControl"),
    label = el("aiStatus");
  function showAI(info) {
    if (typeof info.paused !== "boolean") {
      toggle.hidden = true;
      label.textContent = "Available in the Windows app.";
      return;
    }
    const paused = info.paused;
    toggle.disabled = false;
    toggle.textContent = paused ? "Resume AI" : "Pause AI";
    label.textContent =
      !paused && info.retryAfter
        ? aiBlock()
        : paused
          ? "Paused for everyone until resumed. Offline tools still work."
          : "Pausing stops active AI requests and releases Momentum’s worker for everyone.";
    toggle.onclick = async () => {
      if (
        !paused &&
        !confirm("Stop AI for everyone, including active requests?")
      )
        return;
      toggle.disabled = true;
      try {
        showAI(await postAccount("ai-control", { paused: !paused }));
      } catch (err) {
        warn(err);
        toggle.disabled = false;
      }
    };
  }
  api("/api/models")
    .then((r) => r.json())
    .then(showAI)
    .catch(warn);
  el("invite").onclick = async () => {
    try {
      const info = await account("invite");
      code.innerHTML = `<input aria-label="One-time code" readonly value="${esc(info.code)}"><small>Share privately. This code won’t be shown again.</small>`;
    } catch (err) {
      warn(err);
    }
  };
  el("cancelInvites").onclick = async () => {
    try {
      await account("cancel-invites");
      code.textContent = "All unused codes cancelled.";
    } catch (err) {
      warn(err);
    }
  };
  const refresh = el("refreshMembers");
  refresh.onclick = loadMembers;
  loadMembers();
  async function loadMembers() {
    if (!ownerPC || !page.isConnected) return;
    refresh.disabled = true;
    page.querySelector(".error").textContent = "";
    try {
      const { members, pending } = await account("members");
      if (identity.google) {
        familyDirectory(requests,pending,"Find name or reference",r =>
          `<div class="adminRow"><b>${esc(r.name)} · ${esc(r.ref)}</b><button class="secondary" data-approve="yes" data-ref="${esc(r.ref)}">Approve</button><button class="link" data-approve="no" data-ref="${esc(r.ref)}">Decline</button></div>`,
          "No pending Google requests.");
        if (pending.length) requests.insertAdjacentHTML("afterbegin","<p>Verify the reference before approving.</p>");
      } else requests.innerHTML = "<p>Set up Google sign-in under Account &amp; security to accept requests.</p>";
      requests.onclick = async (e) => {
        const { ref, approve } = e.target.dataset;
        if (!ref) return;
        try {
          await account("review-google", { ref, approve: approve === "yes" });
          await loadMembers();
        } catch (err) {
          warn(err);
        }
      };
      familyDirectory(list,members,"Find a member",m =>
        `<div class="adminRow"><b>${esc(m.name)}</b><button class="secondary" data-member="${esc(m.name)}">${m.disabled ? "Restore access" : "Disable access"}</button><button class="link" data-remove="${esc(m.name)}">Delete</button></div>`,
        "No family members yet.");
      list.onclick = async (e) => {
        const target = members.find((m) => m.name === e.target.dataset.remove);
        if (target) {
          const row = e.target.closest(".adminRow");
          row.innerHTML = `<form class="removeMember">
            <strong>Delete ${esc(target.name)} permanently?</strong>
            <p>Erases this account, journal, workouts and settings. Backup cleanup runs on the next backup with G: connected.</p>
            <label>Type ${esc(target.name)} to confirm<input required autocomplete="off" name="confirm"></label>
            <div class="adminRow"><button type="button" class="secondary">Cancel</button>
            <button type="submit" class="primary" disabled>Delete permanently</button></div></form>`;
          const form = row.querySelector("form");
          const field = form.elements.namedItem("confirm");
          const submit = form.querySelector('[type="submit"]');
          form.querySelector('[type="button"]').onclick = loadMembers;
          field.oninput = () => { submit.disabled = field.value !== target.name; };
          form.onsubmit = async (event) => {
            event.preventDefault();
            if (field.value !== target.name) return;
            submit.disabled = true;
            try {
              await account("delete-member", {id:target.id, name:target.name, confirm:field.value});
              await loadMembers();
            } catch (err) {
              submit.disabled = false;
              warn(err);
            }
          };
          field.focus();
          return;
        }
        const member = members.find((m) => m.name === e.target.dataset.member);
        if (!member) return;
        try {
          await account("access", {
            name: member.name,
            disabled: !member.disabled,
          });
          await loadMembers();
        } catch (err) {
          warn(err);
        }
      };
    } catch (err) {
      requests.textContent = "Couldn’t load requests.";
      list.textContent = "Couldn’t load members.";
      warn(err);
    } finally {
      refresh.disabled = false;
    }
  }
}
el("syncLabel").hidden = !ownerPC;
el("syncLabel").onclick = phoneLink;
async function signOut(warn) {
  if (
    noteDrafts.size &&
    !confirm("Discard unsaved workout notes and sign out?")
  )
    return;
  if (await flush()) {
    try {
      await account("logout");
      noteDrafts.clear();
      leave();
    } catch (err) {
      warn(err);
    }
  }
}
el("menuLogout").onclick = () => signOut((err) => notify(err.message));

const accountMenu = el("userMenu"), accountTrigger = el("userButton");
const nativeMenu = typeof accountMenu.showPopover === "function";
function menuVisible() {
  return nativeMenu ? accountMenu.matches(":popover-open") : !accountMenu.hidden;
}
function closeAccountMenu() {
  if (nativeMenu) accountMenu.hidePopover();
  else {
    accountMenu.hidden = true;
    accountTrigger.setAttribute("aria-expanded", "false");
  }
}
function positionAccountMenu() {
  if (!menuVisible()) return;
  const trigger = accountTrigger.getBoundingClientRect();
  const height = accountMenu.offsetHeight;
  accountMenu.style.top =
    Math.max(8, Math.min(trigger.bottom + 6, innerHeight - height - 8)) + "px";
  accountMenu.style.right = Math.max(8, innerWidth - trigger.right) + "px";
}
if (nativeMenu) accountMenu.addEventListener("toggle", positionAccountMenu);
else {
  accountMenu.removeAttribute("popover");
  accountTrigger.removeAttribute("popovertarget");
  accountTrigger.setAttribute("aria-controls", "userMenu");
  closeAccountMenu();
  accountTrigger.onclick = () => {
    if (menuVisible()) return closeAccountMenu();
    accountMenu.hidden = false;
    accountTrigger.setAttribute("aria-expanded", "true");
    positionAccountMenu();
  };
  const dismissOutside = e => {
    if (menuVisible() && !el("accountControls").contains(e.target)) closeAccountMenu();
  };
  document.addEventListener("pointerdown", dismissOutside);
  document.addEventListener("focusin", dismissOutside);
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape" || !menuVisible()) return;
    closeAccountMenu();
    accountTrigger.focus();
  });
}
accountMenu.addEventListener("click", e => {
  if (e.target.closest("button")) closeAccountMenu();
});
window.addEventListener("resize", positionAccountMenu);
el("profileButton").onclick = profileDialog;
el("accountPanel").addEventListener("close", () =>
  el("userButton").focus({ preventScroll: true }),
);

// Keep a single control and handler for each action across layouts.
const compactNav = matchMedia("(max-width: 900px)");
function arrangeNavigation() {
  const tools = el("tools");
  const accountControls = el("accountControls");
  const music = el("audioDock");
  const controls = [el("theme"), el("syncLabel"), el("quit")];
  if (menuVisible()) closeAccountMenu();
  if (compactNav.matches) {
    tools.prepend(music);
    el("deviceActions").append(...controls);
    tools.append(accountControls);
  } else {
    document.querySelector(".userActions").prepend(music);
    document.querySelector(".userActions").append(accountControls);
    tools.append(...controls);
  }
}
compactNav.addEventListener("change", arrangeNavigation);
arrangeNavigation();
