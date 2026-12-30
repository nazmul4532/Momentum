"use strict";
// Discover real navigation controls, never form fields, log entries, or arbitrary actions.
function coachDestinations() {
  const options = new Map();
  const controls = document.querySelectorAll(
    'nav .nav, #userMenu [data-view], #userMenu [data-personal], #aboutShortcut, #profileButton, #musicShortcut, #tools [aria-haspopup="dialog"]:not(#userButton), #deviceActions [aria-haspopup="dialog"]',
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
    const trackingShortcut = ["openDiary", "openHabits"].includes(button.id) &&
      typeof compactNav !== "undefined" && compactNav.matches;
    const location = button.id === "aboutShortcut"
      ? (matchMedia("(max-width: 900px)").matches ? "Top bar" : "Sidebar")
      : trackingShortcut ? "Today" : button.closest("#userMenu")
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
  if (typeof openCatEditor === "function")
    options.set("Training buddy", {
      path: "Today → Customize",
      description:
        "Your fitness cat is " +
        catLook(state.profile).cat +
        ". Customize buddy → Style (Headband or Detailed), Coat (" +
        catOptions.coat.join(", ") +
        "), Pattern (" +
        catOptions.markings.join(", ") +
        "), fur, eyes, band / scarf, name → Save buddy.",
      help:
        catLook(state.profile).cat +
        " is your fitness cat. In Customize buddy, choose a style, coat and pattern, then Save buddy. Presets include " +
        catPresets
          .map((c) => c.cat + " (" + c.coat + " " + c.markings + ")")
          .join(", ") +
        ".",
      open: openCatEditor,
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
  if(m.clarification && i===messages.length-1 && !busy)
    return `<div class="chips"><button type="button" class="secondary" data-act="resolve-intent" data-choice="chat">Just advice</button><button type="button" class="secondary" data-act="resolve-intent" data-choice="confirm">${m.clarification.kind==="workout"?"Preview workout":"Show my records"}</button></div>`;

  if (m.inventory && i === messages.length - 1)
    return `<div class="chips"><button type="button" class="secondary" data-rack-turn="${i}">Review dumbbells</button></div>`;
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
    : "N/A";
  const stats = [
    ["Requests", times.length],
    ["Failed", coachSamples.filter((x) => !x.ok).length],
    ["Median time", median],
    [
      "Last request",
      times.length ? (coachSamples.at(-1).ms / 1000).toFixed(2) + " s" : "N/A",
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
          : "N/A",
      ],
      ["High RAM sample", ram.length ? ram.at(-1) + " MiB" : "N/A"],
    );
  }
  return `<details class="coachQuality"><summary>${buddyName()} diagnostics</summary>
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

// Resolve complete catalogue names, longest first so "wall push-up" never
// implies that the user also asked for a regular push-up.
function movementMentions(text) {
  const words = (s) =>
    s
      .toLowerCase()
      .replace(/push[\s-]?ups?\b/g, "pushup")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  let rest = " " + words(text) + " ";
  const ids = [];
  for (const [id, c] of Object.entries(catalog).sort(
    (a, b) => b[1].name.length - a[1].name.length,
  )) {
    const name = words(c.name);
    if (!name) continue;
    const phrase = new RegExp(" " + name + "s?(?= )", "g");
    if (phrase.test(rest)) {
      ids.push(id);
      rest = rest.replace(phrase, " ");
    }
  }
  return ids;
}
function dayFacts(date) {
  const day = date < today() && !state.days[date] ? { plan: [] } : getDay(date);
  const done = [],
    pending = [];
  for (const x of day.plan) {
    if (x.done) {
      done.push(catalog[x.id].name);
      continue;
    }
    const sets = x.sets - (x.completedSets || 0);
    const amount =
      x.minutes || usesSeconds(x)
        ? dose({ ...x, sets })
        : sets * x.reps +
          " reps" +
          (catalog[x.id].side ? " per side" : "") +
          " (" +
          sets +
          " × " +
          x.reps +
          ")";
    pending.push(
      catalog[x.id].name +
        " · " +
        amount +
        (x.part || x.logged ? " · in progress" : ""),
    );
  }
  return { date, done, pending };
}
function logSummary(date) {
  const { done, pending } = dayFacts(date);
  if (!state.days[date] && date < today())
    return formatted(date) + " · No workout logged.";
  return (
    formatted(date) +
    "\nCompleted · " +
    (done.join(", ") || "None logged") +
    "\nRemaining · " +
    (pending.join(", ") || "None")
  );
}
function factualTurn(text, previous) {
  if (
    /^(?:what(?:'s| is| counts as) (?:a |one )?set|what are sets)[?!. ]*$/i.test(
      text.trim(),
    )
  ) {
    return {
      text: "A set is a group of repetitions. For example, 2 × 8 chair squats means eight squats, a break, then eight more. That’s 16 reps in two sets.",
    };
  }
  if (
    /\b(her|his|their|wife|partner|other user|you|preview|draft|week|month|should|could|would|why|skip|easier|instead|how to)\b/i.test(
      text,
    )
  )
    return null;
  if (/\b(?:left (?:side|arm|leg|hand|knee|foot|shoulder|means?)|morning routine|evening routine|skin ?care|right thing|skip(?:ping)?|instead of|if i|how (?:do|can) i|hurt\w*|pain|injur\w*|after i|once i|when i)\b/i.test(text))
    return null;
  const follow = previous?.logDate;
  const question =
    /\b(checked off|ticked off|finished|completed|did i (?:finish|complete)|left|remaining|still to do|still pending|still on (?:my|the) list|have i done|did i do)\b/i.test(
      text,
    );
  if (
    !question &&
    !(
      follow &&
      /\b(how many|what about|how much|does that leave|yesterday|today)\b/i.test(
        text,
      )
    )
  )
    return null;
  if (
    !/^(?:what|which|how|did|have|is|are|show|tell|and|was|yesterday|today)\b/i.test(
      text.trim(),
    )
  )
    return null;
  const ids = movementMentions(text);
  if (
    !ids.length &&
    !(
      follow &&
      /^(?:and )?(?:what about (?:yesterday|today)|yesterday|today|how many|how much|what remains|what.s left)[?!. ]*$/i.test(
        text,
      )
    ) &&
    !/\b(workout|sets?|reps?|exercises?|routine|training|checked off|ticked off)\b/i.test(
      text,
    )
  )
    return null;
  if (
    /\b(?:homework|chores|tasks?|emails?|shopping|work project|budget|money|food|books?)\b/i.test(
      text,
    )
  )
    return null;
  const dates = requestedDates(text);
  if (dates && dates.length !== 1) return null;
  const date = /\byesterday\b/i.test(text)
    ? shift(today(), -1)
    : /\btoday\b/i.test(text)
      ? today()
      : dates?.[0] ||
        (/\d/.test(text) && text.includes(selected) ? selected : follow) ||
        selected;
  if (!validDate(date)) return null;
  return { text: logSummary(date), logDate: date };
}
// Compare status claims against logged IDs, including moves absent from the
// routine. A suggestion or a conditional instruction is not a log entry.
function contradictsLog(reply, date) {
  const { done } = dayFacts(date);
  return reply.split(/[.!?;\n]+/).some((sentence) => {
    if (/^\s*(?:when|if|once|after|before|until)\b/i.test(sentence))
      return false;
    const finished =
      /\b(?:you(?:'re|’re| are| have|’ve|'ve)? (?:already |just )?(?:did|done|completed|logged|finished|checked off)|(?:is|are|were|was|been) (?:already )?(?:done|complete|completed|logged|finished|checked off))\b/i.test(
        sentence,
      );
    const pending =
      /\b(?:still pending|not yet (?:done|finished|completed)|still (?:left|remaining)|haven.t (?:done|finished|completed))\b/i.test(
        sentence,
      );
    if (!finished && !pending) return false;
    return movementMentions(sentence).some(
      (id) => done.includes(catalog[id].name) !== (finished && !pending),
    );
  });
}
function checkedReply(reply, date, question = "") {
  if (
    /\bI(?:'ve|’ve| have| just)? (?:already )?(?:saved|deleted|updated|approved|sent|scheduled|changed|logged|renamed|set up|enabled|disabled)\b/i.test(
      reply,
    )
  ) {
    blockedSuggestions++;
    return "No changes were made. Use the app controls to review and confirm any changes.";
  }
  // Equipment inventory does not establish that a given load is appropriate.
  const loadContext = /\b(?:dumbbells?|barbells?|kettlebells?|lifting|lift|rows?|curls?|squats?|press(?:es)?|deadlifts?)\b/i;
  if (loadContext.test(question + " " + reply) &&
      /\b\d+(?:[.,]\d+)?\s*(?:kg|kgs|kilograms?|lbs?|pounds?)\b/i.test(question + " " + reply) &&
      /\b(?:is|are|would be|will be|should be)\s+(?:a |an |the )?(?:perfect|ideal|safe|just right|definitely fine)\b/i.test(reply)) {
    blockedSuggestions++;
    return "I can’t judge that load from the equipment alone. Have you tried this movement before, and how did the last few reps feel?";
  }
  if (
    dayFacts(date).pending.length &&
    /\byou(?:'re|’re| are) (?:all )?(?:done|finished)(?: for (?:the day|today)| with (?:your|the) (?:workout|routine))\b/i.test(
      reply,
    )
  ) {
    blockedSuggestions++;
    return (
      logSummary(date) +
      "\nYou can stop here if you need a break. Unfinished exercises will stay unchecked."
    );
  }
  if (
    contradictsLog(reply, date) ||
    (/\b(skip|tired|exhausted|wiped|low energy|what(?:'s| is) left)\b/i.test(
      question,
    ) &&
      !/\b(repeat|again|another)\b/i.test(question) &&
      reply
        .split(/[.!?;\n]+/)
        .some(
          (sentence) =>
            /\b(?:suggest|recommend|try|stick to|focus on|start with|doing|finish with)\b/i.test(
              sentence,
            ) &&
            movementMentions(sentence).some((id) =>
              dayFacts(date).done.includes(catalog[id].name),
            ),
        )) ||
    /\byou(?:'ve|’ve| have)? (?:already |just )?(?:finished|completed|checked off|logged)\b(?=.{0,50}\b(?:workouts?|sets?|reps?|minutes?|routine|session|exercises?|training|push.?ups?|squats?|today|yesterday)\b)|\byou have \d+ .{0,40}(?:remaining|left)\b/i.test(
      reply,
    )
  ) {
    blockedSuggestions++;
    const guidance =
      /\b(skip|tired|exhausted|wiped|low energy)\b/i.test(question) &&
      dayFacts(date).pending.length
        ? "\nIf you’re tired, you can skip the remaining exercises and rest. Your log stays as it is."
        : "";
    return logSummary(date) + guidance;
  }
  return reply;
}
function verifyRequestedMoves(text, plan) {
  if (!Array.isArray(plan)) return;
  const excluded = [];
  const positive = text
    .replace(
      /\b(?:replace|swap|change)\b[^,.!?]*?\b(?:with|for|to)\b/gi,
      (match) => {
        excluded.push(...movementMentions(match));
        return " ";
      },
    )
    .replace(
      /\b(?:except|avoid|skip|without|remove|exclude|instead of|no)\b[^.!?;]*(?=[.!?;]|$)/gi,
      (match) => {
        excluded.push(...movementMentions(match));
        return " ";
      },
    );
  if (excluded.some((id) => plan.some((x) => x.id === id)))
    throw Error(
      "The suggestion had an exercise you excluded. Try another variation.",
    );
  const required = movementMentions(positive);
  const missing = required.filter((id) => !plan.some((x) => x.id === id));
  if (missing.length)
    throw Error(
      "Missing from the suggestion · " +
        missing.map((id) => catalog[id].name).join(", ") +
        ". Try different equipment or revise the request.",
    );
  if (plan.length === 0 && !/\b(?:rest|off|empty|clear|recovery)\b/i.test(text))
    throw Error("The suggestion had no exercises. Try a different request.");
}

// Transient worker availability is shared by the host, never saved as a user preference.
let aiPauseUntil = 0;
function aiBlock() {
  if (aiPauseUntil === Infinity)
    return "AI is paused by the owner. Offline planning and reports still work.";
  if (aiPauseUntil > Date.now())
    return (
      "AI is temporarily unavailable. Offline planning and reports still work. Retry after " +
      new Date(aiPauseUntil).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }) +
      "."
    );
  return "";
}
function syncAIAvailability(raw) {
  if (raw == null) return;
  const before = aiPauseUntil !== 0;
  aiPauseUntil =
    raw === "paused"
      ? Infinity
      : Number(raw) > 0
        ? Date.now() + Number(raw) * 1000
        : 0;
  if (aiPauseUntil && Number.isFinite(aiPauseUntil) && typeof window !== "undefined") {
    const until = aiPauseUntil;
    window.setTimeout(() => {
      if (aiPauseUntil === until) syncAIAvailability("0");
    }, Math.max(0, until - Date.now()));
  }
  if (before !== !!aiPauseUntil && !busy) {
    if ($("#coachPanel")?.open) paintCoach();
    else if (typeof syncTools === "function") syncTools();
  }
}
