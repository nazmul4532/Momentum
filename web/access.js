"use strict";
const redirectKey = "momentum-oidc";
let deviceStatus = {};
async function googleStart(action, password, name) {
  const data = await account("google-" + action, { password, name });
  sessionStorage.setItem(
    redirectKey,
    JSON.stringify({
      action,
      state: data.state,
      studio: location.search === "?studio",
    }),
  );
  const redirect = new URL(data.url);
  if (
    redirect.origin !== "https://accounts.google.com" ||
    redirect.pathname !== "/o/oauth2/v2/auth"
  )
    throw Error("Invalid Google sign-in address");
  location.assign(redirect.href);
}
async function googleReturn() {
  const params = new URLSearchParams(location.search);
  if (!params.has("state") && !params.has("code") && !params.has("error"))
    return false;
  const expected = JSON.parse(sessionStorage.getItem(redirectKey) || "null");
  sessionStorage.removeItem(redirectKey);
  history.replaceState(null, "", expected?.studio ? "/?studio" : "/");
  if (
    !expected ||
    params.get("state") !== expected.state ||
    !params.get("code")
  )
    throw Error("Google sign-in was cancelled or expired.");
  document.getElementById("bootStatus").textContent =
    expected.action === "link"
      ? "Verifying your Google link… Keep Momentum open until you see Linked."
      : "Verifying Google sign-in…";
  const result = await account("google-finish", {
    state: expected.state,
    code: params.get("code"),
  });
  if (result.pending) {
    gate.innerHTML =
      '<section class="login"><h1>Request sent</h1><p>Show the owner this reference so they can approve your account under Account → Family access within 48 hours.</p><h2></h2><p>Once approved, choose Continue with Google on this PC.</p><button class="primary">Back to sign-in</button></section>';
    gate.querySelector("h2").textContent =
      result.pending.name + " · " + result.pending.ref;
    gate.querySelector("button").onclick = () => location.reload();
    return true;
  }
  sessionStorage.setItem(sessionKey, result.token);
  if (expected.action === "link")
    sessionStorage.setItem("momentum-link-complete", "1");
  location.replace(location.href);
  return true;
}
function signInOptions(form) {
  const error = form.querySelector(".error");
  if (deviceStatus.google && location.host === "127.0.0.1:8765") {
    form.insertAdjacentHTML(
      "beforebegin",
      '<button class="secondary provider">Continue with Google</button><p>For returning Google members</p><details class="handoff"><summary>Join with Google</summary><form id="googleJoin"><label>Choose a Momentum username<input required minlength="3" maxlength="32" autocomplete="off" autocapitalize="none"></label><p>The owner approves your request. No invitation or separate password needed.</p><button class="primary">Request access with Google</button><p class="error" role="alert"></p></form></details>',
    );
    form.insertAdjacentHTML(
      "beforebegin",
      '<div class="passwordLogin">Or use your Momentum password</div>',
    );
    gate.querySelector("#googleJoin").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const restore = pendingButton(
        f.querySelector("button"),
        "Opening Google…",
      );
      try {
        await googleStart("join", undefined, f.querySelector("input").value);
      } catch (err) {
        restore();
        f.querySelector(".error").textContent = err.message;
      }
    };
    gate.querySelector(".provider").onclick = async (event) => {
      const restore = pendingButton(event.currentTarget, "Opening Google…");
      try {
        await googleStart("start");
      } catch (e) {
        restore();
        error.textContent = e.message;
      }
    };
  }
  if (deviceStatus.remote) {
    form.insertAdjacentHTML(
      "beforebegin",
      '<details class="handoff"><summary>Use a phone code from your PC</summary><form><label>Two-minute code<input required autocomplete="one-time-code" maxlength="20" autocapitalize="none" spellcheck="false"></label><button class="primary">Connect this phone</button><p role="alert" class="error"></p></form></details>',
    );
    gate.querySelector(".handoff form").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const restore = pendingButton(f.querySelector("button"), "Connecting…");
      try {
        const r = await account("redeem", {
          code: f
            .querySelector("input")
            .value.replaceAll(" ", "")
            .toLowerCase(),
        });
        sessionStorage.setItem(sessionKey, r.token);
        location.reload();
      } catch (err) {
        restore();
        f.querySelector(".error").textContent = err.message;
      }
    };
  }
}
function securityOptions(dialog, warn) {
  const area = dialog.querySelector("#security");
  area.innerHTML =
    '<button class="link" id="endSessions">Sign out on all devices</button>';
  el("endSessions").onclick = async () => {
    try {
      if (await flush()) {
        await account("logout-all");
        leave();
      }
    } catch (e) {
      warn(e);
    }
  };
  if (phone) return;
  area.insertAdjacentHTML(
    "beforeend",
    '<details><summary>Connect my phone</summary><p>The owner must enable Phone access first. Open the private address on your phone and choose “Use a phone code”. Anyone with this code on your network can sign in as you.</p><button class="secondary" id="handoff">Create phone code</button><output id="handCode"></output></details>',
  );
  el("handoff").onclick = async () => {
    try {
      const { code } = await account("phone-code");
      const output = el("handCode");
      output.textContent = code.match(/.{4}/g).join(" ");
      setTimeout(() => {
        if (output.textContent.replaceAll(" ", "") === code)
          output.textContent = "Expired";
      }, 120000);
    } catch (e) {
      warn(e);
    }
  };
  if (identity.google)
    area.insertAdjacentHTML(
      "beforeend",
      `<p id="googleStatus" role="status"><strong>Google sign-in</strong> · ${identity.linked ? "✓ Linked" : "Not linked"}</p>`,
    );
  if (identity.googleOnly) return;
  if ((!identity.google && !ownerPC) || location.host !== "127.0.0.1:8765")
    return;
  const config = !identity.google,
    linked = identity.linked;
  const title = config
    ? "Set up Google sign-in"
    : linked
      ? "Unlink Google"
      : "Link Google";
  area.insertAdjacentHTML(
    "beforeend",
    `<details><summary>${title}</summary><form id="googlePanel" class="setting">
 ${config ? googleSetupSteps() : linked ? "<p>Removing Google signs you out everywhere. Use your Momentum password next time.</p>" : "<p>Enter your Momentum password again, press Link Google and choose your account. Keep this window open until you see “Google linked”. Momentum stores a digest of the account ID. It requests no email, profile or fitness data from Google.</p>"}
 <label>Momentum password<input type="password" required autocomplete="current-password"></label><button class="secondary">${title}</button><p role="alert" class="error"></p></form></details>`,
  );
  if (config)
    el("copyCallback").onclick = async (e) => {
      const button = e.currentTarget,
        uri = el("callbackUri");
      try {
        await navigator.clipboard.writeText(uri.textContent);
        button.textContent = "Copied";
      } catch {
        const r = document.createRange();
        r.selectNodeContents(uri);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(r);
        button.textContent = "Selected";
      }
    };
  el("googlePanel").onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    if (!(await flush())) return;
    const restore = pendingButton(
      form.querySelector("button.secondary:not([type=button])"),
      config ? "Setting up…" : linked ? "Unlinking…" : "Opening Google…",
    );
    const password = form.querySelector("[type=password]").value;
    form.querySelector("[type=password]").value = "";
    try {
      if (config) {
        const web = await readGoogleClient(
          form.querySelector("[type=file]").files[0],
        );
        await account("google-config", { web, password });
        identity.google = true;
        await profileDialog();
        el("googlePanel").closest("details").open = true;
        el("googlePanel").scrollIntoView({ block: "nearest" });
        notify("Google ready. Choose Link Google.");
      } else if (linked) {
        await account("google-unlink", { password });
        leave();
      } else await googleStart("link", password);
    } catch (err) {
      restore();
      form.querySelector(".error").textContent = err.message;
    }
  };
}

function googleSetupSteps() {
  return `<div class="oauthSteps"><p>Optional · Keep using your Momentum password if you prefer.</p>
 <ol>
 <li>Open <a target="_blank" rel="noopener noreferrer" href="https://console.cloud.google.com/auth/branding">Google Auth Platform</a>. Choose or create a project. If prompted, select <b>Get started</b>, name it Momentum and enter your contact email.</li>
 <li>For personal Gmail accounts, choose <b>External</b>. In <a target="_blank" rel="noopener noreferrer" href="https://console.cloud.google.com/auth/audience">Audience</a>, add your family’s Google addresses under <b>Test users</b> while testing.</li>
 <li>Go to <a target="_blank" rel="noopener noreferrer" href="https://console.cloud.google.com/auth/clients">Clients → Create client</a>. Choose <b>Web application</b>. Under <b>Authorized redirect URIs</b>, add this exact address, including the final slash.
 <div class="callbackRow"><code id="callbackUri">http://127.0.0.1:8765/</code><button class="secondary" type="button" id="copyCallback">Copy</button></div></li>
 <li>Click <b>Create</b> and download the JSON immediately. Keep it private. Choose it below and confirm with your Momentum password.</li>
 </ol><p>Setup is done once for the family. Then choose <b>Link Google</b> to connect your own profile. Windows protects the client ID and secret on the PC.</p></div>
 <label>Web client JSON<input type="file" accept=".json,application/json" required></label>`;
}
async function readGoogleClient(file) {
  if (!file || file.size > 65536)
    throw Error(
      "Select the small JSON file downloaded from Google Auth Platform.",
    );
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw Error(
      "This file is not valid JSON. Download the client JSON from Google again.",
    );
  }
  const client = parsed?.web;
  if (!client)
    throw Error(
      "Choose a Web application OAuth client. A Desktop app or service account file won’t work.",
    );
  const { client_id, client_secret, redirect_uris } = client;
  if (!client_id || !client_secret)
    throw Error(
      "Missing client ID or secret. Choose the original downloaded web client JSON.",
    );
  const callback = el("callbackUri").textContent;
  if (!Array.isArray(redirect_uris) || !redirect_uris.includes(callback))
    throw Error(
      "Add " +
        callback +
        " under Authorized redirect URIs, then download the updated JSON.",
    );
  return { client_id, client_secret, redirect_uris: [callback] };
}
