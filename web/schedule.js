"use strict";
// Resolve dates locally so model output cannot change which days get edited.
let schedule = null;
function currentSchedule() {
  return schedule?.version === requestVersion && schedule.anchor === selected
    ? schedule
    : null;
}
// Calendar days include rest. Sessions refer to editable training dates.
const dayCount =
  /\b(?:next|for|plan(?: the)?)\s+(\d+|two|three|four|five|six|seven)\s*[- ]?(days?|(?:training|workout|exercise)\s+(?:days?|sessions?)|workouts?|sessions?)\b/i;
function sessionCount(text) {
  const match = text.match(dayCount);
  return !!match && !/^days?$/i.test(match[2]);
}
function upcomingSessions(start, count) {
  const dates = [];
  for (let i = 0; i < 21 && dates.length < count; i++) {
    const date = shift(start, i);
    if (
      date >= today() &&
      !protectPlan(state.days[date]) &&
      getDay(date).plan.length
    )
      dates.push(date);
  }
  return dates.length === count ? dates : [];
}
function requestedDates(text, anchor = selected) {
  // Expand shorthand such as "Jan 1-3" and "Dec 30, 31, Jan 1, 2 and 3".
  text = text.replace(
    /\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\.?\s*(\d{1,2})\b((?:(?:\s*[,\u2013\u2014-]\s*|\s+(?:through|and|to|until)\s+)\d{1,2}\b(?!\s*(?:reps?|min|sec|sets?|push|squat)))+)/gi,
    (_, m, d, tail) => m + " " + d + tail.replace(/\d+/g, (n) => m + " " + n),
  );
  const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
  let matches = [
    ...text
      .toLowerCase()
      .matchAll(
        /\b(?:(\d{4}-\d\d-\d\d)|(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s*(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?|(today|tomorrow))\b/g,
      ),
  ];
  if (
    matches.some((m) => m[1] || m[2]) &&
    /not just|don't want|don’t want|isn't just/i.test(text)
  )
    matches = matches.filter((m) => !m[5]);
  const keys = [];
  for (const [, iso, month, day, year, relative] of matches) {
    let k = iso;
    if (relative) k = shift(today(), relative === "today" ? 0 : 1);
    if (month) {
      const n = months.indexOf(month.slice(0, 3)) + 1;
      const ref = keys.at(-1) || anchor;
      const y = year || +ref.slice(0, 4) + (n < +ref.slice(5, 7) - 6 ? 1 : 0);
      k = y + "-" + String(n).padStart(2, "0") + "-" + day.padStart(2, "0");
    }
    if (!validDate(k)) return [];
    keys.push(k);
  }
  if (!matches.length) {
    matches = [
      ...text
        .toLowerCase()
        .matchAll(
          /\b(mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b/g,
        ),
    ];
    const week = weekKeys(/next week/i.test(text) ? shift(anchor, 7) : anchor);
    for (const m of matches) {
      const weekday = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(m[1].slice(0, 3));
      let date = week.find((day) => parseDate(day).getDay() === weekday);
      if (!/this week/i.test(text))
        while (date < (keys.at(-1) || anchor)) date = shift(date, 7);
      keys.push(date);
    }
  }
  const range =
    matches.length === 2 &&
    /^\s*(?:to|through|until|[-\u2013\u2014])\s*$/i.test(
      text.slice(matches[0].index + matches[0][0].length, matches[1].index),
    );
  if (keys.length === 2 && range) {
    const dates = [keys[0]];
    while (dates.at(-1) < keys[1] && dates.length <= 21)
      dates.push(shift(dates.at(-1), 1));
    return dates.at(-1) === keys[1] && dates.length <= 21 ? dates : [];
  }
  if (keys.length > 1) return [...new Set(keys)].sort();
  const count = text.match(dayCount);
  if (count) {
    const n =
      Number(count[1]) ||
      ["zero", "one", "two", "three", "four", "five", "six", "seven"].indexOf(
        count[1].toLowerCase(),
      );
    if (sessionCount(text)) return upcomingSessions(keys[0] || anchor, n);
    return n > 0 && n <= 21
      ? Array.from({ length: n }, (_, i) => shift(keys[0] || anchor, i))
      : [];
  }
  if (
    /\b(?:my week|(?:a|one|the|next) week (?:starting|from|beginning)|weekly (?:plan|routine))\b/i.test(
      text,
    ) &&
    !/\b(?:rest of|this week|next week$)\b/i.test(text)
  )
    return remainingWeek(keys[0] || anchor);
  if (keys.length === 1 && !matches[0]?.[5])
    return keys[0] === anchor ? null : keys;
  if (/\bnext week\b/i.test(text)) return weekKeys(shift(anchor, 7));
  if (/\b(this|rest of (?:the|this)|my) week\b/i.test(text))
    return remainingWeek(anchor);
  if (keys.length && keys[0] !== anchor && !/not (?:just )?today/i.test(text))
    return keys;
  return null;
}
const focusBlocks = {
  legday: "Leg day",
  armday: "Arm workout",
  coreday: "Core",
};
const blockNames = {
  ...focusBlocks,
  recovery: "Cardio & mobility",
  lowimpact: "Low-impact cardio",
  walk: "Walking",
  bike: "Cycling",
  mix: "Walk & cycle",
  mobility: "Mobility",
  rest: "Rest",
  stroll: "Easy walk",
};
function scheduleSlots(dates, target = state.profile.weekly, start = state.personal?.weekStart) {
  const locked = (k) => k < today() || protectPlan(state.days[k]);
  const slots = [],
    strength = new Set();
  const fixed = (k) => {
    const day = state.days[k];
    if (!day || (dates.includes(k) && !locked(k))) return false;
    if (k < today()) return strengthPlan(day.plan.filter((x) => x.done || x.completedSets || x.part));
    return strengthPlan(day.plan);
  };
  let easy = 0;
  for (const k of dates) {
    if (locked(k)) continue;
    const used = weekKeys(k, start).filter(
      (d) => strength.has(d) || fixed(d),
    ).length;
    const prev = shift(k, -1);
    let kind = "strength";
    if (
      strength.has(prev) ||
      fixed(prev) ||
      fixed(shift(k, 1)) ||
      used >= Math.min(3, target)
    )
      kind = easy++ % 2 ? "easy" : "cardio";
    else strength.add(k);
    slots.push({ date: k, kind });
  }
  return slots;
}
function verifySchedule(dates, rows, style, sessions = false) {
  const wanted = dates.filter(
    (k) => k >= today() && !protectPlan(state.days[k]),
  );
  if (
    !wanted.length ||
    new Set(dates).size !== dates.length ||
    rows.length !== wanted.length ||
    rows.some(
      (row, i) =>
        !validDate(row.date) ||
        row.date !== wanted[i] ||
        (sessions && !row.plan.length) ||
        row.plan.some((x) => !permittedMove(x.id, style)),
    )
  )
    return false;
  return true;
}
async function planDates(dates, text, style, version, prior) {
  const slots = scheduleSlots(dates);
  const sessions = sessionCount(text) || prior?.sessions;
  const reply = (text) => messages.push({ role: "assistant", text });
  if (!dates.length || dates.length > 21 || !slots.length) {
    if (sessions && !dates.length) {
      reply(
        "I couldn’t fit that many sessions within 21 days while keeping rest and saved days. Try fewer sessions or choose dates.",
      );
      paintCoach();
      return;
    }
    reply(
      !dates.length || dates.length > 21
        ? "Please specify up to 21 valid dates, for example Dec 30 through Jan 3."
        : "These dates are in the past or already have saved changes. Pick upcoming, unedited days.",
    );
    paintCoach();
    return;
  }
  busy = true;
  paintCoach();
  const memory = coachingMemory(dates[0]);
  memory.trainingStyle = style;
  memory.availableDumbbellsKg = availableLoads(style);
  if (["Freehand only", "No jumping"].includes(memory.preference))
    memory.preference = "";
  if (/easier|shorter|tired|too hard/i.test(text)) {
    memory.scaleBack = true;
    memory.readyForMore = false;
  }
  const minutes = clamp(
    text.match(/(\d+)\s*min/i)?.[1] || prior?.minutes || state.profile.goal,
    10,
    30,
  );
  let choices = null;
  try {
    if (!aiBlock() && state.profile.mode === "ai" && state.profile.model) {
      try {
        const r = await api("/api/week", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: state.profile.model,
            slots,
            minutes,
            strength: state.profile.weekly,
            memory,
            preference: text.slice(-600),
            recent: messages
              .filter((m) => !m.report && !m.privateReport)
              .slice(-5, -1)
              .map((m) => m.text.slice(0, 300)),
            adjustment: {
              preserved: dates
                .filter((k) => !slots.some((s) => s.date === k))
                .map((k) => [k, summarizePlan(getDay(k).plan)]),
            },
          }),
        });
        const data = await r.json();
        if (
          r.ok &&
          Array.isArray(data.blocks) &&
          data.blocks.length === slots.length
        )
          choices = data.blocks;
      } catch {}
    }
    if (version !== requestVersion) return;
    const targets = Object.keys(focusBlocks).filter((b) =>
      style.focuses.includes(focusBlocks[b]),
    );
    const rotate =
      /different|variety|rotate|split|body parts/i.test(text) || !targets.length
        ? Object.keys(focusBlocks)
        : targets;
    let pool = [],
      cardio = 0;
    const seenCardio = new Set();
    const rows = slots.map(({ date, kind }, i) => {
      let block = choices?.[i];
      if (kind === "strength") {
        if (!pool.length) pool = [...rotate];
        block = pool.splice(Math.max(0, pool.indexOf(block)), 1)[0];
      } else if (kind === "cardio") {
        const options = ["lowimpact"];
        if (style.equipment.includes("Bike")) options.push("bike");
        if (style.equipment.includes("Treadmill")) options.push("walk");
        if (!options.includes(block)) block = options[cardio % options.length];
        cardio++;
      } else if (!["rest", "mobility", "stroll"].includes(block))
        block = "mobility";
      if (prior && /easier|shorter/i.test(text))
        block = prior.rows.find((row) => row.date === date)?.block || block;
      if (
        /\b(?:rest days? only|only rest|no workouts?)\b/i.test(text) ||
        (slots.length === 1 && /\brest\b/i.test(text))
      )
        block = "rest";
      if (sessions && block === "rest" && !/\brest\b/i.test(text))
        block = "mobility";
      if (block === "lowimpact" && seenCardio.has(block)) block = "recovery";
      let plan =
        block === "recovery"
          ? [item("marchup", 1, 0, 5), item("mobility", 1, 0, 5)]
          : buildRoutine(block, minutes);
      seenCardio.add(block);
      if (focusBlocks[block])
        plan = styleRoutine(
          plan,
          withFocus(style, [focusBlocks[block]]),
          minutes,
          i,
        );
      plan = normalizePlan(adjustRoutine(fitStyle(plan, style), memory), true);
      if (plan.some((x) => !permittedMove(x.id, style))) throw Error();
      return { date, block, plan };
    });
    if (!verifySchedule(dates, rows, style, sessions))
      throw Error("Invalid dates");
    if (!prior)
      verifyRequestedMoves(
        text,
        rows.flatMap((r) => r.plan),
      );
    schedule = {
      sessions,
      rows,
      style,
      minutes,
      version,
      anchor: selected,
      source: choices ? "ai" : "offline",
      dates,
    };
    reply(
      (choices ? "Local AI" : "Offline planner") +
        " · Review each date below. " +
        (sessions ? "Rest and saved days skipped. " : "") +
        (dates.length > rows.length
          ? "Past and saved days are protected. "
          : "") +
        "Nothing has changed yet.",
    );
  } catch (error) {
    schedule = null;
    blockedSuggestions++;
    reply(
      /^(Missing from|The suggestion had)/.test(error.message)
        ? error.message
        : "I couldn’t validate that schedule. Try fewer dates or change your equipment preferences.",
    );
  } finally {
    if (version === requestVersion) {
      busy = false;
      paintCoach();
    }
  }
}
function schedulePreview() {
  const s = currentSchedule();
  if (!s) return "";
  return (
    '<section class="proposal"><h3>Review your schedule</h3>' +
    scopeLabel() +
    s.dates
      .map((k) => {
        const row = s.rows.find((r) => r.date === k);
        const label = formatted(k, {
          weekday: "short",
          month: "short",
          day: "numeric",
          year: "numeric",
        });
        if (!row) return "<p>" + esc(label) + " · Unchanged</p>";
        return (
          '<details class="ripple-day"><summary>' +
          esc(label) +
          " · " +
          blockNames[row.block] +
          "</summary><p>Current · " +
          esc(planName(getDay(k))) +
          "</p>" +
          (row.plan
            .map(
              (x) =>
                '<p><button class="link" data-guide="' +
                x.id +
                '">' +
                esc(catalog[x.id].name) +
                "</button> · " +
                dose(x) +
                "</p>",
            )
            .join("") || "<p>Rest day</p>") +
          "</details>"
        );
      })
      .join("") +
    '<div class="chips"><button class="primary" data-act="applySchedule">Apply ' +
    s.rows.length +
    (s.rows.length === 1 ? " day" : " days") +
    (pendingStyle?.scope === "save" ? " & update Profile" : "") +
    '</button><button class="secondary" data-act="dismiss">Dismiss</button></div></section>'
  );
}
function applySchedule() {
  const s = currentSchedule();
  if (!s) return;
  if (!verifySchedule(s.dates, s.rows, s.style, s.sessions)) {
    schedule = null;
    messages.push({
      role: "assistant",
      text: "A day changed. Ask again for a fresh preview.",
    });
    paintCoach();
    return;
  }
  for (const r of s.rows)
    state.days[r.date] = {
      ...getDay(r.date),
      plan: copy(r.plan),
      source: s.source,
      touched: true,
    };

  if (pendingStyle?.scope === "save")
    Object.assign(state.profile, pendingStyle.style);
  pendingStyle = null;
  schedule = null;
  persist();
  navigate("today");
  setDate(s.rows[0].date);
  notify("Schedule updated");
}
