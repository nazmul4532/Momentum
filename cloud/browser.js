"use strict";
// No Personal API, bearer credentials or browser persistence on the hosted beta.
const accountCode = document.body.dataset.member;
const identity = {
  name: "You",
  suggestions: JSON.parse(decodeURIComponent(document.body.dataset.hints || "{}")),
  state: null,
  expires: Number(document.body.dataset.until),
};
delete document.body.dataset.hints;
const ownerPC = false,
  phone = false,
  loginToken = accountCode;
const cloudAI = document.body.dataset.coach === "yes";
const gpuAvailable = document.body.dataset.admin === "yes" && document.body.dataset.relay === "yes";
let localOnly = false;
const backupOffered = document.body.dataset.admin !== "yes" && document.body.dataset.offer === "yes";
let pendingChoice;
function chooseBackup() {
  if (pendingChoice) return pendingChoice;
  pendingChoice = new Promise(resolve=>{
    const dialog=document.createElement("dialog");
    dialog.setAttribute("aria-labelledby","backupTitle");
    dialog.innerHTML=`<form method="dialog" class="card">
      <h2 id="backupTitle">Keep AI available during outages?</h2>
      <p>If Cloud AI fails, the site owner’s PC can process your message and the same chat context. The owner could read that text.</p>
      <p>Change this anytime in Chat tools.</p>
      <div class="actions"><button class="secondary" value="no" autofocus>Cloud only</button>
      <button class="primary" value="yes">Allow backup</button></div></form>`;
    dialog.addEventListener("submit",e=>e.stopPropagation());
    dialog.addEventListener("close",()=>{
      state.profile.hostChoice=dialog.returnValue==="yes"?"yes":"no";
      dialog.remove();
      persist();
      pendingChoice=null;
      resolve();
    },{once:true});
    document.body.append(dialog);
    dialog.showModal();
  });
  return pendingChoice;
}
// Avoid splitting a supplementary character at a context boundary.
function clipPrompt(value, limit) {
  const s = String(value);
  return limit < 0 ? s.slice(limit).replace(/^[\udc00-\udfff]/, "") :
    s.slice(0, limit).replace(/[\ud800-\udbff]$/, "");
}
function profileDialog() {
  const box = el("accountPanel");
  box.innerHTML =
    '<div class="modal-head"><h2>Cloud account</h2><button data-close class="close" aria-label="Close">×</button></div>' +
    "<p>Account code <strong>" +
    esc(accountCode) +
    "</strong></p>" +
    (synced
      ? "<p>Sync · " + esc(el("saveStatus").textContent) + "</p>"
      : "<p>Tab only · Export before reloading.</p>") +
    "<p>Google sign-in · Separate from Personal</p>";
  box.showModal();
}
function leave() {
  location.replace("/beta");
}
async function account(action, data) {
  if (action === "diary" || action === "journal")
    return memberRecord(action, data);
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
      models: cloudAI ? ["AI"] : [],
    });
  const kind = {
    "/api/chat": "chat",
    "/api/week": "week",
    "/api/coach": "routine",
  }[path];
  if (!kind)
    return Response.json({ error: "Unavailable on Cloud." }, { status: 404 });
  const input = JSON.parse(opts.body);
  const context = kind === "routine" ? JSON.parse(input.prompt) : input;
  const question =
    kind === "week"
      ? clipPrompt(input.preference || "Balanced variety", 480)
      : kind === "routine"
        ? context.request
        : input.prompt;
  if (!question || question.length > 480)
    return Response.json(
      { unavailable: true, error: "Use up to 480 characters." },
      { status: 400 },
    );
  const options = [
    ...Object.keys(blocks),
    "walk",
    "bike",
    "lowimpact",
    "stroll",
    "rest",
    "mobility",
  ];
  const count = kind === "week" ? input.slots?.length || 7 : 1;
  const style =
    kind === "chat"
      ? trainingStyle()
      : context.memory?.trainingStyle ||
        context.workoutMemory?.trainingStyle ||
        trainingStyle();
  const details = {
    style: styleText(style),
    availableDumbbellsKg: availableLoads(style),
    minutes: Number(context.minutes || state.profile.goal),
  };
  if (kind === "chat") {
    details.companionName = buddyLabel();
    details.tone = state.personal?.tone || "Warm";
    if (state.personal?.enabled)
      details.memories = state.personal.notes
        .slice(0, 12)
        .map((n) => clipPrompt(n, 100));
    if (state.personal?.chatContext) {
      const approved = JSON.parse(input.context);
      details.goals = approved.goals;
      details.energy = approved.energyToday;
    }
    // askCompanion has already appended the new user turn. Only echo an
    // immediately preceding model response, never a locally generated card.
    const prior = messages.at(-2);
    if (prior?.role === "assistant" && prior.suggested &&
        !prior.report && !prior.privateReport && !prior.card)
      details.lastReply = clipPrompt(prior.text, -480);
    details.previous = input.history
      .filter((m) => m.role === "user")
      .slice(-2)
      .map((m) => clipPrompt(m.text, 140));
  } else {
    details.count = count;
    details.options = options;
    if (input.strength != null) details.strengthDays = Number(input.strength);
    details.slots = input.slots?.map((s) => s.kind);
    if (kind === "week" && !details.slots) {
      const n = clamp(input.strength, 1, 3);
      details.slots = [
        "strength",
        "cardio",
        n === 3 ? "strength" : "recovery",
        "cardio",
        n >= 2 ? "strength" : "cardio",
        "recovery",
        "rest",
      ];
    }
    details.easeOff = !!(context.memory || context.workoutMemory)?.scaleBack;
  }
  let body = new URLSearchParams({
    question,
    kind,
    details: JSON.stringify(details),
  });
  if (body.toString().length > 5900 || body.get("details").length > 2500) {
    delete details.memories;
    if (JSON.stringify(details).length > 2500) delete details.previous;
    body.set("details", JSON.stringify(details));
  }
  if (body.toString().length > 5900 || body.get("details").length > 2500) {
    delete details.previous;
    delete details.lastReply;
    body.set("details", JSON.stringify(details));
  }
  if (backupOffered && !state.profile.hostChoice) await chooseBackup();
  if (state.profile.mode !== "ai" || aiBlock())
    return Response.json({unavailable:true, error:aiBlock() || "AI is off."},{status:423});
  const start = performance.now();
  const r = await fetch("/beta/ask", {
    method: "POST",
    headers: { Accept: "application/json", "X-Momentum-Account": accountCode,
      ...(localOnly ? {"X-Momentum-Fallback":"only"} : gpuAvailable && state.profile.gpuFallback === true ? {"X-Momentum-Fallback":"allow"} :
        backupOffered && state.profile.hostChoice==="yes" ? {"X-Momentum-Fallback":"member-v1"} : {}) },
    body,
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
  if (r.headers.get("X-Momentum-AI") === "paused") syncAIAvailability("paused");
  else if (r.status >= 500) syncAIAvailability("60");
  if (gpuAvailable && r.headers.get("X-Momentum-Provider") === "local")
    notify("Answered by the host GPU");
  if (typeof recordCoachRequest === "function")
    recordCoachRequest(performance.now() - start, r);
  if (r.ok) {
    if (kind === "chat") return r;
    try {
      const raw = await r.json();
      const choices = JSON.parse(
        raw.reply.replace(/^```(?:json)?|```$/g, "").trim(),
      ).blocks;
      if (
        !Array.isArray(choices) ||
        choices.length !== count ||
        !choices.every((x) => options.includes(x))
      )
        throw Error();
      if (kind === "week") {
        const suggested = choices.filter((v) => Object.hasOwn(blocks, v));
        const balanced = details.slots.map((slot, i) => {
          const choice = choices[i];
          if (slot === "strength") return suggested.shift() || "freehand";
          if (slot === "cardio")
            return ["walk", "bike", "lowimpact"].includes(choice)
              ? choice
              : "lowimpact";
          if (slot === "rest") return "rest";
          return ["mobility", "stroll", "rest"].includes(choice)
            ? choice
            : "mobility";
        });
        return Response.json({ blocks: balanced });
      }
      const minutes = clamp(
        question.match(/(\d+)\s*min/i)?.[1] ||
          (/\b(?:short|quick)\b/i.test(question) ? 10 : details.minutes),
        10,
        30,
      );
      const focus = Object.keys(focusBlocks).find(
        (key) =>
          style.focuses?.length === 1 && focusBlocks[key] === style.focuses[0],
      );
      const slot =
        focus && !/\b(?:rest|mobility|walk|cycling|cardio)\b/i.test(question)
          ? focus
          : choices[0];
      const plan = styleRoutine(buildRoutine(slot, minutes), style, minutes);
      return Response.json({ plan, reply: "Review your suggested routine." });
    } catch {
      return Response.json(
        { error: "The suggested routine could not be verified." },
        { status: 503 },
      );
    }
  }
  return Response.json(
    {
      unavailable: true,
      error:
        r.status === 429
          ? "AI limit reached. Wait a minute or use the built-in planner. Daily limits reset at midnight UTC."
          : "Chat is temporarily unavailable. Workouts still work.",
    },
    { status: r.status },
  );
}
async function checkPausedAI() {
  if (aiPauseUntil !== Infinity || state.profile.mode !== "ai") return;
  try {
    const r = await fetch("/beta/ai-status", {
      method:"POST", body:new URLSearchParams(), redirect:"manual",
      headers:{"X-Momentum-Account":accountCode}
    });
    if (r.ok && aiPauseUntil === Infinity) syncAIAvailability(r.headers.get("X-Momentum-AI"));
  } catch { /* Keep built-in planning available until the next check. */ }
}
function installCloudUI() {
  if (document.body.dataset.aiPaused === "yes") syncAIAvailability("paused");
  window.addEventListener("focus",checkPausedAI);
  el("coachButton").addEventListener("click",checkPausedAI);
  el("syncLabel").hidden = true;
  el("cloudNotice").hidden = synced;
  el("enableCloud").onclick = enableStorage;
  el("prompt").maxLength = 480;
  setTimeout(
    () => location.replace("/beta"),
    Math.max(0, identity.expires * 1000 - Date.now()),
  );
  if (cloudAI && backupOffered) {
    const button=document.createElement("button");
    button.className="link";
    button.type="button";
    button.textContent="AI privacy · Backup processing";
    button.onclick=chooseBackup;
    el("adminOptions").append(button);
  }
  if (cloudAI && gpuAvailable) {
    const label = document.createElement("label");
    label.textContent = "Admin · My AI requests";
    const routing = document.createElement("select");
    routing.id = "adminRouting";
    routing.append(new Option("Cloud only", "cloud"),
      new Option("Cloud, then my PC if unavailable", "allow"),
      new Option("Test on my PC only (this tab)", "only"));
    routing.value = state.profile.gpuFallback === true ? "allow" : "cloud";
    routing.onchange = () => {
      localOnly = routing.value === "only";

      if (!localOnly) {
        state.profile.gpuFallback = routing.value === "allow";
        persist();
      }
      el("chatSource").textContent = coachSource();
    };
    label.append(routing);
    el("adminOptions").append(label);
  }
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
  if (synced && !identity.state) queueSync();
  else saveStatus(synced ? "Synced" : "This tab only");
  if (!state.profile.setup) openProfile(true);
  welcomePrivacy();
  if (navigator.serviceWorker && window.isSecureContext)
    navigator.serviceWorker.register("/worker.js").catch(() => {});
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    el("installApp").hidden = false;
    el("installApp").onclick = () => e.prompt();
  });
}
