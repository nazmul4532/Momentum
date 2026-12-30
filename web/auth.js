"use strict";
const gate = document.getElementById("gate");
if (window.isSecureContext && navigator.serviceWorker)
  navigator.serviceWorker.register("/worker.js").catch(() => {});
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  const button = document.getElementById("installApp");
  button.hidden = false;
  button.onclick = async () => {
    button.hidden = true;
    await e.prompt();
  };
});
const sessionKey = "momentum-session";
const legacyKey = "momentum-fitness-v1";
let loginToken = sessionStorage.getItem(sessionKey) || "",
  identity = null,
  ownerPC = false,
  phone = false;
let termsSections, termsDate;
const assets = [
  "studio",
  "phone",
  "guides",
  "planner",
  "session",
  "movements",
  "atlas",
  "home",
  "figure",
  "angles",
  "motion",
  "library",
  "weight",
  "checkins",
  "cats",
  "companion",
  "sound",
  "music",
  "profile",
  "habits",
  "personal",
  "training",
  "help",
  "views",
  "editor",
  "coach-tools",
  "analytics",
  "coach",
  "replan",
  "schedule",
  "diary",
  "app",
];
function leave() {
  sessionStorage.removeItem(sessionKey);
  for (const key of ["momentumNotify", "momentumDismiss", "momentumNotified"])
    sessionStorage.removeItem(key);
  loginToken = "";
  location.replace(location.pathname + location.search);
}
async function api(path, options = {}) {
  const headers = { ...options.headers };
  if (loginToken) headers.Authorization = "Bearer " + loginToken;
  const measure = ["/api/chat", "/api/week", "/api/coach"].includes(path);
  const start = performance.now();
  let response;
  try {
    response = await fetch(path, { ...options, headers, cache: "no-store" });
    if (typeof syncAIAvailability === "function" && typeof busy !== "undefined")
      syncAIAvailability(response.headers.get("X-Momentum-AI"));
    if (response.status === 401 && loginToken) leave();
    return response;
  } finally {
    if (measure && typeof recordCoachRequest === "function")
      recordCoachRequest(performance.now() - start, response);
  }
}
async function postAccount(action, data = {}) {
  const r = await api("/api/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await r.json();
  if (!r.ok)
    throw Object.assign(new Error(result.error || "Could not save changes."), {
      status: r.status,
    });
  return result;
}
const account = (action, data) => postAccount("account/" + action, data);
function pendingButton(button, label) {
  const original = button.textContent;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  button.textContent = label;
  return () => {
    button.textContent = original;
    button.removeAttribute("aria-busy");
    button.disabled = false;
  };
}
function authScreen(action) {
  const first = action === "setup",
    login = action === "login";
  gate.innerHTML = `<section class="login"><img src="buddy.svg" alt=""><div class="eyebrow">Momentum · Home fitness</div>
 <h1>${first ? "Set up your account" : login ? "Welcome back" : "Join your family"}</h1>
 ${login ? "" : first ? "<p>As owner, you manage family accounts and phone access.</p>" : "<p>Use your one-time invitation code.</p>"}
 <form id="enter"><label>Username<input required name="name" autocomplete="username" pattern="[A-Za-z0-9][A-Za-z0-9._\\-]{2,31}" title="3 to 32 letters, digits, dots, underscores or hyphens. Begin with a letter or number." autocapitalize="none" spellcheck="false" maxlength="32"></label>
 ${action === "join" ? '<label>Invitation code<input required name="code" autocomplete="off" autocapitalize="none" spellcheck="false"></label>' : ""}
 <label>Password<input required type="password" name="password" autocomplete="${login ? "current" : "new"}-password" minlength="15" maxlength="256"></label>
 ${login ? "" : '<small>Use at least 15 characters. Save it in your password manager.</small><label>Confirm password<input name="again" type="password" autocomplete="new-password" required></label>'}
 <p role="alert" class="error"></p>
 <button class="primary">${first ? "Create owner account" : login ? "Sign in" : "Create my account"}</button></form>
 ${first ? "" : '<button class="link" id="other">' + (login ? "Have an invitation? Join here" : "Already a member? Sign in") + "</button>"}</section>`;
  const form = document.getElementById("enter");
  if (!first) signInOptions(form);
  if (!first)
    document.getElementById("other").onclick = () =>
      authScreen(login ? "join" : "login");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const error = form.querySelector(".error");
    if (!login && data.password !== data.again) {
      error.textContent = "Passwords don’t match.";
      return;
    }
    delete data.again;
    error.textContent = "";
    const restore = pendingButton(
      form.querySelector("button"),
      login ? "Signing in…" : "Creating account…",
    );
    try {
      const response = await account(action, data);
      sessionStorage.setItem(sessionKey, response.token);
      location.reload();
    } catch (err) {
      error.textContent = err.message;
      restore();
    }
  };
}
async function boot() {
  if (await googleReturn()) return;
  if (!loginToken) {
    const status = (deviceStatus = await account("status"));
    return authScreen(status.configured || status.remote ? "login" : "setup");
  }
  document.getElementById("bootStatus").textContent =
    "Opening your training day…";
  identity = await account("journal");
  document.documentElement.classList.toggle(
    "still",
    identity.state?.profile?.still === true,
  );
  phone = identity.remote;
  ownerPC = identity.owner && !phone;
  if (ownerPC && identity.revision === 0 && localStorage.getItem(legacyKey)) {
    if (
      confirm(
        "Import the existing workouts, settings and weight log from this browser into your owner account? The old browser record will be removed after the PC saves it.",
      )
    ) {
      const old = JSON.parse(localStorage.getItem(legacyKey));
      await account("journal", { revision: 0, state: old });
      identity = await account("journal");
      localStorage.removeItem(legacyKey);
    }
  }
  setTimeout(leave, Math.max(0, identity.expires * 1000 - Date.now()));
  const progress = document.getElementById("bootProgress");
  ({termsSections, termsDate} = await import("./terms.mjs"));
  progress.max = assets.length;
  progress.value = 0;
  for (const name of assets)
    await new Promise((ok, fail) => {
      const script = document.createElement("script");
      script.src = name + ".js";
      script.onload = () => {
        progress.value++;
        ok();
      };
      script.onerror = () =>
        fail(
          new Error(
            "Momentum couldn’t finish loading. Check the PC connection and try again.",
          ),
        );
      document.head.append(script);
    });
  document.body.classList.remove("locked");
  gate.remove();
  if (sessionStorage.getItem("momentum-link-complete")) {
    sessionStorage.removeItem("momentum-link-complete");
    if (identity.linked) {
      notify("Google linked to your Momentum account");
      await profileDialog();
      el("googleStatus")?.scrollIntoView({ block: "center" });
    }
  }
  if (!storageError && !state.profile.setup) openProfile(true);
  welcomePrivacy();
}
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
boot().catch((err) => {
  if (!gate.isConnected) return notify(err.message);
  gate.innerHTML =
    '<section class="login"><h1>Couldn’t open Momentum</h1><p role="alert"></p></section>';
  gate.querySelector("p").textContent = err.message;
  const retry = document.createElement("button");
  retry.className = "secondary";
  retry.textContent = loginToken ? "Return to Momentum" : "Return to sign-in";
  retry.onclick = () => location.reload();
  gate.querySelector(".login").append(retry);
});
