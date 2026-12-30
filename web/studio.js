"use strict";
let desktop = false;
const root = document.documentElement;
const el = (id) => document.getElementById(id);
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (typeof applyProfile === "function" && state.profile.theme === "System") {
    applyProfile();
    syncTools();
  }
});
function detectDesktop(info) {
  desktop = !!info.desktop;
  el("quit").hidden = !desktop || !ownerPC || location.search !== "?studio";
}
function profileLabel() {
  const p = state.profile || {};
  return p.nickname || p.firstName || p.lastName || p.name?.trim() || identity.name;
}
function syncTools() {
  const display = profileLabel();
  el("avatar").textContent = Array.from(display)[0]?.toUpperCase() || "?";
  el("userName").title = display;
  el("userName").textContent = el("menuName").textContent = display;
  el("userButton").setAttribute("aria-label", display + " · Profile and account");
  const name = buddyLabel();
  el("buddyButtonName").textContent = name;
  el("coachHeading").textContent = name;
  el("buddyPreferences").textContent = name + " · Settings";
  el("coachButton").title = "Chat with " + name;
  el("prompt").setAttribute("aria-label", "Message " + name);
  el("prompt").placeholder = name.length > 12 ? "Ask a question…" : "Ask " + name + "…";

  const button = el("coachButton");
  const received =
    messages.at(-1)?.role === "assistant" && !el("coachPanel").open && !busy;
  const unread =
    received &&
    (button.classList.contains("waiting") ||
      button.classList.contains("replyReady"));
  button.classList.toggle("waiting", busy);
  button.classList.toggle("replyReady", unread);
  button.setAttribute(
    "aria-label",
    busy ? name + " is thinking" : unread ? name + " · New reply" : "Chat with " + name,
  );
  if (unread && !button.dataset.announced) {
    button.dataset.announced = "true";
    notify(name + " replied");
  }
  if (!unread) delete button.dataset.announced;
  el("theme").textContent =
    root.dataset.theme === "dark" ? "Light mode" : "Dark mode";
}

el("theme").onclick = () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  state.profile.theme = root.dataset.theme === "dark" ? "Dark" : "Light";
  persist();
  if (view === "settings") render();
  syncTools();
};
el("quit").onclick = async () => {
  if (await flush()) await api("/api/quit", { method: "POST" });
};
document.addEventListener("keydown", (e) => {
  if (
    e.target.id === "prompt" &&
    e.key === "Enter" &&
    !e.shiftKey &&
    !e.isComposing
  ) {
    e.preventDefault();
    sendCoach(e.target.value);
  }
});
function celebrate() {
  notify(workoutReward());
  if (state.profile.still) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (let i = 0; i < 32; i++) {
    const piece = document.createElement("i");
    piece.className = "confetti";
    piece.style.left = 20 + Math.random() * 60 + "vw";
    piece.style.background = ["#ff915f", "#a6dc48", "#40ba9f", "#ffc448"][
      i % 4
    ];
    document.body.append(piece);
    piece.animate(
      [
        { transform: "translateY(0) rotate(0)" },
        { transform: "translateY(80vh) rotate(500deg)", opacity: 0 },
      ],
      {
        duration: 1100 + Math.random() * 800,
        delay: Math.random() * 200,
        fill: "both",
      },
    ).onfinish = () => piece.remove();
  }
}
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-close]")) e.target.closest("dialog").close();
  if (e.target.closest("[data-guide]"))
    openGuide(
      e.target.closest("[data-guide]").dataset.guide,
      e.target.closest("[data-guide]").dataset.tempo,
    );
  if (e.target.closest('[data-act="plan-week"]')) openPlanner();
});
