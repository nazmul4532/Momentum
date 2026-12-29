"use strict";
// No Personal API, bearer credentials or browser persistence on the hosted beta.
const accountCode = document.body.dataset.member;
const identity = {
  name: "You",
  state: null,
  expires: Number(document.body.dataset.until),
};
const ownerPC = false,
  phone = false,
  loginToken = "";
const cloudAI = document.body.dataset.coach === "yes";
const flush = async () => true;
function queueSync() {
  el("saveStatus").textContent = "This tab only · Export to keep";
}
function profileDialog() {
  const box = el("accountPanel");
  box.innerHTML =
    '<div class="modal-head"><h2>Cloud account</h2><button data-close class="close" aria-label="Close">×</button></div>' +
    "<p>Account code <strong>" +
    esc(accountCode) +
    "</strong></p><p>Workouts and settings reset when you reload. Export a copy from Profile to keep them.</p>" +
    "<p>Google sign-in · Your Personal account is separate.</p>";
  box.showModal();
}
function leave() {
  location.replace("/beta");
}
async function account(action) {
  if (action !== "logout") throw Error("Unavailable in the cloud beta.");
  const r = await fetch("/beta/logout", {
    method: "POST",
    body: new URLSearchParams(),
    redirect: "follow",
  });
  if (!r.ok) throw Error("Couldn’t sign out. Please retry.");
}
async function api(path, opts = {}) {
  if (path === "/api/models")
    return Response.json({
      connected: cloudAI,
      models: cloudAI ? ["Gemma 4"] : [],
    });
  if (path !== "/api/chat")
    return Response.json(
      { error: "Use the built-in planner." },
      { status: 503 },
    );
  const question = JSON.parse(opts.body).prompt;
  if (!question || question.length > 480)
    return Response.json(
      { unavailable: true, error: "Use up to 480 characters." },
      { status: 400 },
    );
  const r = await fetch("/beta/ask", {
    method: "POST",
    headers: { Accept: "application/json", "X-Momentum-Account": accountCode },
    body: new URLSearchParams({ question }),
    redirect: "manual",
  });
  if (r.type === "opaqueredirect" || r.status === 401 || r.status === 403)
    return Response.json(
      {
        unavailable: true,
        error: "Session expired. Export your workouts before signing in again.",
      },
      { status: 401 },
    );
  if (r.ok) return r;
  return Response.json(
    {
      unavailable: true,
      error:
        r.status === 429
          ? "Coach limit reached. Try later or use Workout mode."
          : "Coach is temporarily unavailable. Workouts still work.",
    },
    { status: r.status },
  );
}
function installCloudUI() {
  el("syncLabel").hidden = true;
  el("openDiary").hidden = true;
  el("prompt").maxLength = 480;
  el("prompt").placeholder = "Ask Neko · 480 characters";
  setTimeout(
    () => location.replace("/beta"),
    Math.max(0, identity.expires * 1000 - Date.now()),
  );
  const info = document.createElement("small");
  info.className = "cloudHint";
  info.textContent =
    "Chat sends your question to Cloudflare AI · 5/day. Workout plans run in this tab.";
  el("chatForm").before(info);
  if (document.body.dataset.admin === "yes") {
    const admin = el("adminTab");
    admin.removeAttribute("data-view");
    admin.hidden = false;
    admin.onclick = () => window.open("/beta/admin", "_blank", "noopener");
  }
  el("gate").remove();
  document.body.classList.remove("locked");
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });
  queueSync();
}
