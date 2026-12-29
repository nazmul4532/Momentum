"use strict";
// Discover real navigation controls, never form fields, log entries, or arbitrary actions.
function coachDestinations() {
  const options = new Map();
  const controls = document.querySelectorAll(
    'nav .nav, #userMenu [data-view], #userMenu [data-personal], #profileButton, #tools [aria-haspopup="dialog"]:not(#userButton), #deviceActions [aria-haspopup="dialog"]',
  );
  for (const button of controls) {
    if (
      button.disabled ||
      button.hidden ||
      button.closest("[hidden]") ||
      button.hasAttribute("data-act")
    )
      continue;
    const label =
      button.dataset.coachLabel ||
      button.textContent.trim().replace(/\s+/g, " ");
    const location = button.closest("#userMenu")
      ? "Top-right initial"
      : button.closest("nav")
        ? "Main navigation"
        : "Tools";
    const description = button.getAttribute("aria-description") || "";
    if (!label || options.has(label)) continue;
    const path = location + " → " + label;
    options.set(label, { path, description, open: () => button.click() });
    for (const section of button.coachSections?.() || []) {
      options.set(section.title, {
        path: path + " → " + section.title,
        description: section.description,
        open: section.open,
      });
    }
  }
  if (typeof openBuddy === "function")
    options.set("Training buddy", {
      path: "Today → Tap your cat",
      description:
        "Your fitness cat is " +
        catLook(state.profile).cat +
        ". Customize buddy → Coat (" +
        catOptions.coat.join(", ") +
        "), Pattern (" +
        catOptions.markings.join(", ") +
        "), fur, eyes, scarf, name → Save buddy.",
      help:
        catLook(state.profile).cat +
        " is your fitness cat. In Customize buddy, choose a coat and pattern, then Save buddy. Presets include " +
        catPresets
          .map((c) => c.cat + " (" + c.coat + " " + c.markings + ")")
          .join(", ") +
        ".",
      open: openBuddy,
    });
  return options;
}

function coachMenu(options) {
  return [...options].map(([label, { path, description, help }]) => ({
    label,
    path,
    description: description.slice(0, 180),
    help,
  }));
}
// Compute personal facts from this account. Card data never supplies counts or IDs.
function companionFacts() {
  const end = today();
  function totals(last) {
    const days = Object.entries(state.days)
      .filter(([k]) => k <= last && k > shift(last, -7))
      .map(([, d]) => d);
    return {
      workouts: days.filter(isSession).length,
      minutes: days.reduce((sum, d) => sum + activeMinutes(d), 0),
    };
  }
  const { xp, level, earned, awards } = progressFor();
  const next = awards
    .filter((a) => a[3] < a[4])
    .sort((a, b) => b[3] / b[4] - a[3] / a[4])
    .slice(0, 3)
    .map(([, name, goal, value, target]) => ({ name, goal, value, target }));
  return {
    end,
    last7days: totals(end),
    previous7days: totals(shift(end, -7)),
    xp,
    level,
    earned,
    next,
  };
}

function companionGuides(terms) {
  const key = (s) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .replace(/s$/, "");
  const entries = Object.entries(catalog);
  const ids = new Set();
  for (const term of terms) {
    const q = key(term);
    if (q.length < 3) continue;
    const matches = entries.filter(
      ([id, c]) => key(c.name).includes(q) || key(id) === q,
    );
    const exact = matches.find(([, c]) => key(c.name) === q);
    for (const [id] of exact ? [exact] : matches.slice(0, 3)) ids.add(id);
  }
  return [...ids].slice(0, 4);
}

// Answer direct factual lookups locally, even with the model switched off.
function lookupCard(text) {
  const q = text.trim().replace(/[?.!]+$/, "");
  if (
    /^(?:(?:show (?:me )?)?my (?:badges|achievements|xp)|which badge (?:is closest|can i unlock next)|how much xp do i have)$/i.test(
      q,
    )
  )
    return { kind: "badges", items: [] };
  if (
    /^(?:show (?:me )?my (?:training |workout )?progress|compare my last (?:7|seven) days(?: of training)? to the previous (?:7|seven)|how many workouts did i complete in the last (?:7|seven) days)$/i.test(
      q,
    )
  )
    return { kind: "progress", items: [] };
  const match = q.match(
    /^(?:show (?:me )?(?:how to (?:do )?|a guide (?:to|for) )?|how (?:do|can) i (?:do |perform )?|demonstrate |illustrate )(?:a |an |the )?(.+)$/i,
  );
  if (match && companionGuides([match[1]]).length)
    return { kind: "guides", items: [match[1]] };
  return null;
}
function localCardMessage(card) {
  const { kind, facts } = card;
  if (kind === "progress") {
    const diff = facts.last7days.minutes - facts.previous7days.minutes;
    return {
      text:
        diff === 0
          ? "Your active minutes stayed the same."
          : Math.abs(diff) +
            " " +
            (diff > 0 ? "more" : "fewer") +
            " active minutes than the prior seven days.",
      followups: ["Which badge is closest?", "How can I build consistency?"],
    };
  }
  if (kind === "badges")
    return {
      text:
        "Your account has " +
        facts.xp +
        " XP · Level " +
        facts.level +
        ". " +
        (facts.next.length
          ? "Here are the badges you’re closest to."
          : "You've earned every badge!"),
      followups: ["Show my progress"],
    };
  if (kind === "flashcards")
    return {
      text: "Try recalling each answer before you tap to reveal it.",
      followups: [
        "Quiz me one question at a time",
        "Give me harder flashcards",
      ],
    };
  if (kind === "guides")
    return {
      text: "Choose a guide for illustrated steps and form checks.",
      followups: [],
    };
  return {};
}
function toolContent(card, i) {
  const { kind, items, facts } = card;
  switch (kind) {
    case "progress":
      return `<strong>Activity through ${esc(facts.end)}</strong><table><thead><tr><th>Period</th><th>Workouts</th><th>Minutes</th></tr></thead><tbody>${[
        ["Last 7 days", facts.last7days],
        ["Prior 7 days", facts.previous7days],
      ]
        .map(
          ([label, d]) =>
            `<tr><th>${label}</th><td>${d.workouts}</td><td>${d.minutes}</td></tr>`,
        )
        .join("")}</tbody></table>`;
    case "badges":
      return (
        `<strong>Level ${facts.level} · ${facts.xp} XP · ${facts.earned} badges</strong>` +
        (facts.next
          .map(
            (a) =>
              `<div>${esc(a.name)} · ${a.value}/${a.target}<progress value="${a.value}" max="${a.target}" aria-label="${esc(a.name)}"></progress><small>${esc(a.goal)}</small></div>`,
          )
          .join("") || "All badges earned!")
      );
    case "guides":
      return (
        companionGuides(items)
          .map(
            (id) =>
              `<button class="secondary" data-guide="${id}">${esc(catalog[id].name)} →</button>`,
          )
          .join("") || "No matching illustration in the library."
      );
    case "flashcards":
      return items
        .map((line) => {
          const [q, a] = line.split("|");
          return `<details><summary>${esc(q)}</summary>${esc(a)}</details>`;
        })
        .join("");
    case "checklist":
      return (
        "<small>Checklist · This chat only</small>" +
        items
          .map(
            (x, n) =>
              `<label><input type="checkbox" data-task="${n}" data-turn="${i}" ${card.checked?.[n] ? "checked" : ""}><span>${esc(x)}</span></label>`,
          )
          .join("")
      );
    default:
      return "";
  }
}
function companionExtras(m, i) {
  const target = m.destination ? coachDestinations().get(m.destination) : null;
  const card = m.card ? toolContent(m.card, i) : "";
  const optional = m.suggested && ["progress", "badges"].includes(m.card?.kind);
  const suggestions = i === messages.length - 1 && !busy ? m.followups : null;
  return (
    (target
      ? `<div class="companionCard"><small>${esc(target.path)}</small><div class="chips"><button type="button" class="secondary" data-act="open-destination" data-turn="${i}">Open ${esc(m.destination)}</button></div></div>`
      : "") +
    (card
      ? optional
        ? `<details class="companionCard"><summary>${m.card.kind === "progress" ? "View activity comparison" : "View badge progress"}</summary>${card}</details>`
        : `<div class="companionCard">${card}</div>`
      : "") +
    (suggestions?.length
      ? `<div class="chips">${suggestions.map((s, n) => `<button type="button" class="secondary" data-act="draft-question" data-index="${n}">${esc(s)}</button>`).join("")}</div>`
      : "")
  );
}

// Tab lifetime only. Never store URLs, prompts, answers, account IDs or tokens.
const coachSamples = [];
let blockedSuggestions = 0;
function recordCoachRequest(elapsed, response) {
  const metric = (name) => {
    const raw = response?.headers?.get(name);
    return raw != null && Number.isFinite(+raw) ? +raw : null;
  };
  coachSamples.push({
    ms: Math.round(elapsed),
    ok: !!response?.ok,
    cpu: metric("X-Coach-CPU"),
    ram: metric("X-Coach-RAM-MiB"),
  });
  if (coachSamples.length > 50) coachSamples.shift();
}
function qualityPanel() {
  const values = (key) =>
    coachSamples
      .map((x) => x[key])
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
  const times = values("ms"),
    mid = Math.floor(times.length / 2);
  const median = times.length
    ? ((times[mid] + times[Math.floor((times.length - 1) / 2)]) / 2000).toFixed(
        2,
      ) + " s"
    : "—";
  const stats = [
    ["Requests", times.length],
    ["Failed", coachSamples.filter((x) => !x.ok).length],
    ["Median time", median],
    [
      "Last request",
      times.length ? (coachSamples.at(-1).ms / 1000).toFixed(2) + " s" : "—",
    ],
  ];
  if (typeof ownerPC !== "undefined" && ownerPC) {
    const cpu = values("cpu"),
      ram = values("ram");
    stats.push(
      [
        "Worker CPU",
        cpu.length
          ? (cpu.reduce((a, b) => a + b, 0) / cpu.length).toFixed(1) + "%"
          : "—",
      ],
      ["High RAM sample", ram.length ? ram.at(-1) + " MiB" : "—"],
    );
  }
  return `<details class="coachQuality"><summary>Coach diagnostics</summary>
    <dl>${stats.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>
    <p>Last 50 local AI requests in this tab. One message can use several requests.</p>
    ${values("cpu").length ? "<p>PC worker CPU averaged per request. RAM sampled at response time. Shared sessions can overlap.</p>" : ""}
    <p>Suggestions blocked this session · ${blockedSuggestions}</p>
    <button type="button" class="secondary" data-clear-metrics>Clear diagnostics</button></details>`;
}
document.addEventListener("click", (e) => {
  if (!e.target.hasAttribute?.("data-clear-metrics")) return;
  coachSamples.length = 0;
  blockedSuggestions = 0;
  const section = e.target.closest(".coachQuality");
  section.innerHTML = qualityPanel().replace(
    /^<details[^>]*>|<\/details>$/g,
    "",
  );
  section.querySelector("summary").focus();
});
