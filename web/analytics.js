"use strict";
// Compute from the signed-in account snapshot. No database selectors, network
// access, model text or arbitrary expressions are accepted by the calculator.
const reportLabels = {
  training: "Training",
  exercise: "Exercise records",
  weight: "Body weight",
  habits: "Habits",
  energy: "Energy",
  muscles: "Training balance",
};
function reportAccess(p = state.personal) {
  return {
    history: p?.history !== false,
    weight: p?.weightReports === true,
    habits: p?.habitReports !== false,
    energy: p?.energyReports !== false,
  };
}
function canReport(kind) {
  const a = reportAccess();
  return kind === "energy"
    ? a.energy && a.history
    : kind === "weight" || kind === "habits"
      ? a[kind]
      : a.history;
}
function dateSpan(a, b) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;
}
function reportPeriod(q, end = today()) {
  const dates = q.match(/\b\d{4}-\d\d-\d\d\b/g);
  if (dates) {
    if (
      dates.length > 2 ||
      !dates.every(validDate) ||
      dates[0] > end ||
      dates[1] > end ||
      dates[1] < dates[0]
    )
      return null;
    return [
      dates[0],
      dates[1] || (/\b(?:since|from)\b/i.test(q) ? end : dates[0]),
    ];
  }
  const month = end.slice(0, 7) + "-01",
    year = end.slice(0, 4) + "-01-01";
  const week = weekKeys(end)[0];
  if (
    /\b(yesterday|today)\b/i.test(q) &&
    !/\b(since|last|past|from|previous|over)\b/i.test(q)
  ) {
    const k = /\byesterday\b/i.test(q) ? shift(end, -1) : end;
    return [k, k];
  }
  const named = q.match(
    /\b(?:in|during|since|from|for)\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b(?:\s+(\d{4}))?/i,
  );
  if (named) {
    if (
      /\b(?:to|until|through)\b/i.test(q) ||
      /\b\d{1,2}(?:st|nd|rd|th)?\b/.test(q)
    )
      return null;
    const number =
      "jan feb mar apr may jun jul aug sep oct nov dec"
        .split(" ")
        .indexOf(named[1].toLowerCase()) + 1;
    const yr = Number(
      named[2] || +end.slice(0, 4) - (number > +end.slice(5, 7) ? 1 : 0),
    );
    if (yr < 1000 || yr > 9998) return null;
    const first = dateKey(new Date(yr, number - 1, 1)),
      final = dateKey(new Date(yr, number, 0));
    return first > end
      ? null
      : [first, final > end || /^since/i.test(named[0]) ? end : final];
  }
  const period = q.match(/\b(this|last|previous|current) (month|year|week)\b/i);
  if (period) {
    const now = { month, year, week }[period[2].toLowerCase()];
    if (/this|current/i.test(period[1])) return [now, end];
    const prior = shift(now, -1);
    return [
      now === week && /week/i.test(period[2])
        ? shift(now, -7)
        : /month/i.test(period[2])
          ? prior.slice(0, 7) + "-01"
          : prior.slice(0, 4) + "-01-01",
      prior,
    ];
  }
  const n = q
    .toLowerCase()
    .replace("over the ", "over ")
    .match(
      /\b(?:last|past|previous|over)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(days?|weeks?|months?|years?)\b/,
    );
  if (n) {
    const count =
      Number(n[1]) ||
      "zero one two three four five six seven eight nine ten _ twelve"
        .split(" ")
        .indexOf(n[1]);
    if (count < 1 || count > 36500) return null;
    if (/day|week/.test(n[2]))
      return [shift(end, 1 - count * (n[2].startsWith("week") ? 7 : 1)), end];
    const d = parseDate(end),
      day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() - count * (n[2].startsWith("year") ? 12 : 1));
    if (d.getFullYear() < 1000) return null;
    d.setDate(
      Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()),
    );
    return [shift(dateKey(d), 1), end];
  }
  if (/\b(?:since|from|during|in|for)\s+(?:early |late )?(\d{4})\b/i.test(q)) {
    const y = q.match(/\b\d{4}\b/)[0];
    return y > end.slice(0, 4)
      ? null
      : [
          y + "-01-01",
          y === end.slice(0, 4) || /since/i.test(q) ? end : y + "-12-31",
        ];
  }
  if (
    /\b(?:since|during|from|in)\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b(?:last|past|previous)\s+\S+\s+(?:days|weeks|months|years)\b/i.test(
      q,
    )
  )
    return null;
  return ["", end];
}
// A training goal is conversational context, even after a report. Only
// switch back to records when the user also asks to inspect their history.
function describesGoal(text) {
  return /\b(?:my (?:main |primary |fitness )?goals? (?:is|are)|i (?:want to|wanna|hope to|aim to|would like to) (?:get|feel|become|build|gain|lose|improve|beat|slim|reduce|grow|be|stay|train|work out|strengthen)|i['’]m (?:trying|hoping|aiming) to|i am (?:trying|hoping|aiming) to|i['’]d like to|(?:get|feel|become|grow) stronger|getting stronger)\b/i.test(text) &&
    !/\b(?:show|compare|review|analyse|analyze|check my|look up|see my|view my|know my|see how|know how|know if|see if|tell me (?:if|whether|how)|am i|have i|did i|how (?:has|have|did)|my (?:records|history|stats))\b/i.test(text);
}
// Recognizing a topic isn't enough to open records. Require a lookup, a
// retrospective question, or a short continuation of a visible report.
function historySignal(text, last) {
  const q = requestBody(text).replace(/[?.!]+$/, "").trim();
  if (describesGoal(q) || discussionOnly(q) ||
      /\b(?:don['’]?t|do not|never|without|stop|avoid|hide|disable|turn off|rather than|instead of|no more)\b.{0,38}\b(?:history|logs?|reports?|stats|tracking|records?|show|check|progress)\b/.test(q) ||
      /\b(?:how to|how (?:do|can|should|would) i|what if|should|tips|advice|suggest|settings|privacy|where|why|pain|injur\w*|sore|hurt\w*|tired|dizz\w*|medication|worried|anxious|struggl\w*|guilty|vinyl|electricity|battery|computer|pc|calories|therapy|photo|exam|study)\b/.test(q))
    return "chat";
  const short = /^(?:(?:and|what about|how about|now|just|only|for|over|in|during) )*(?:the )?(?:(?:my )?(?:weight|weigh-ins?|energy|habits?|workouts?|training|exercise|muscles|streaks?|consistency|progress|stats|sessions?) ?)?(?:for |over |in |since |from )?(?:the )?(?:all[ -]time|lifetime|last (?:week|month|year)|this (?:week|month|year)|(?:last|past|previous) (?:\d+|\w+) (?:days?|weeks?|months?|years?)|today|yesterday|20\d\d(?:-\d\d-\d\d)?)?$/.test(q);
  if (last?.report && short && /\b(?:weight|energy|habits?|workouts?|training|muscles|streaks?|week|month|year|days?|weeks|months|years|yesterday|today|time|lifetime|20\d\d)\b/.test(q))
    return "follow";
  if (/^(?:show|review|compare|analy[sz]e|summari[sz]e|display|pull up|look up|list|check|give me|tell me|let me see|can i see|i (?:want|would like) to (?:see|view|check|review|compare|know)|i['’]d like to see)\b/.test(q) &&
      !/\b(?:how to|how i can|ways to|tutorial|guide|example|current workout|my plan|routine for|ideas|better habits|build|improve my|help me)\b/.test(q))
    return "lookup";
  if (/^(?:how (?:much|many|often|consistent|has|have|did|am|was)|when (?:was|did)|what (?:was|have i|did i|is my|are my)|what['’]s my|which .* (?:did|have) i|how are my|how[’\x27]s my|am i|have i|did i|has my|is my|are my)\b/.test(q) &&
      !/\b(?:can i|will i|should|would|need|takes?|until|healthy|normal|enough|good|bad|too much|too little|safe|ideal|recommend|worth|to lose|to gain|to build|how much energy does|how much (?:does|did) (?:my|the|a) .+ weigh)\b/.test(q))
    return "lookup";
  if (/^(?:my |the )?[\w -]{0,55}\b(?:records?|personal bests?|history|stats|summary|trends?|breakdown|progress|reports?|streaks?)\b(?: (?:since|over|for|last|this|in|from) .+)?$/.test(q) &&
      !/\b(?:i|i'm|feel|love|hate|want|need|broke|lost|about|struggling)\b/.test(q))
    return "lookup";
  if (short && /\b(?:weight|energy|habits?|workouts?|muscles|training|sessions?|consistency)\b/.test(q))
    return "unclear";
  return "chat";
}
function reportIntent(text, last, tool) {
  const q = text.toLowerCase().trim();
  const signal=historySignal(q,last);
  if (signal==="chat" || signal==="unclear") return null;
  const strengthCheck = (/\b(?:am i|have i|did i|whether i|if i)\b[^.!?]{0,45}\bstronger\b/.test(q) || /\bhow much stronger (?:am|was) i\b/.test(q)) &&
    !/\b(?:how (?:can|do|should)|how much (?:time|longer)|until|need to|will i|can i get)\b/.test(q);
  const follow = signal==="follow";
  const kinds = [];
  if (
    !follow &&
    /\b(?:today|yesterday|tomorrow)\b/.test(q) &&
    !/\b(?:habits?|weight|energy|streak|since|past|from)\b/.test(q)
  )
    return null;
  if (
    /\b(pain|injur\w*|dizz\w*|faint|sick|chest pressure|treatment|diagnos\w*|medication)\b/.test(
      q,
    )
  )
    return null;
  if (
    /\b(?:weight trend|weigh(?:ed|ing)? in|weigh-ins?|weigh|body weight|my weight|weight (?:history|change|loss|gain|progress))\b/.test(
      q,
    ) &&
    !/\b(?:body weight (?:only|workout|routine|training|exercises)|weight (?:loss|gain) (?:tips|advice|plan))\b/.test(
      q,
    )
  )
    kinds.push("weight");
  if (/\b(?:habits?|streaks?|habitual)\b/.test(q)) kinds.push("habits");
  if (/\b(?:energy|check.ins?)\b/.test(q)) kinds.push("energy");
  if (
    /\b(?:muscle groups?|training balance|neglected muscles|muscles)\b/.test(q)
  )
    kinds.push("muscles");
  const ids = movementMentions(q);
  if (
    strengthCheck ||
    ids.length ||
    /\b(?:records?|personal bests?|pbs?|prs?|exercise progress)\b/.test(
      q,
    )
  )
    kinds.push("exercise");
  if (
    /\b(?:training|workouts?|sessions?|active minutes|fitness journey|lifetime stats|lifetime progress|my progress since|my progress over|training history|activity|consistency|consistent|my progress)\b/.test(
      q,
    ) &&
    (!kinds.length || /\b(?:and|also|plus)\b/.test(q))
  )
    kinds.push("training");
  const period =
    /\b(?:yesterday|today|all[ -]time|lifetime|ever|since|last|past|this (?:month|year|week)|previous|over time|history|historical|20\d\d)\b/.test(
      q,
    );
  if (
    !kinds.length &&
    /\b(?:how (?:have|did|am) i (?:do|doing|done)|my progress|have i improved|show (?:me )?my last \d+ days)\b/.test(
      q,
    ) &&
    period
  )
    kinds.push("training");
  const request = strengthCheck ||
    /\b(?:show|compare|track|analyse|analyze|trend|progress|logged|consisten\w*|record\w*|personal best|history|breakdown|how (?:often|many|much|consistent|has|have|did)|improved|neglect\w*|changed|review|lifetime|summary|streaks?|when was|what was|what is|how are my|see my|know my|show me|which .+ have i|how[’\x27]s my)\b/.test(
      q,
    );
  if (
    /\b(?:start|create|add|set up|delete|change|edit|remove)\b.*\b(?:habit|goal|workout|weight)\b/.test(
      q,
    )
  )
    return null;
  if (
    !follow &&
    /\b(?:scheduled|upcoming|tomorrow|next week|planned)\b/.test(q)
  )
    return null;
  if (
    !follow &&
    (!kinds.length ||
      (!request && !period) ||
      (!period && !/\b(my|me|i|mine)\b/.test(q)))
  )
    return null;
  if (
    /\b(?:wife|husband|partner|his|her|their|someone else|another user|other users?)\b|\w['’]s (?:weight|habits|workouts|training)/i.test(
      text,
    )
  )
    return { text: "I can only show history from your own account." };
  if (
    (/\b(?:where|settings|how (?:do|can) i|should|advice|guide|how to|tips|suggest|make me|plan my|build me|can i (?!see\b)|how many .+ left|have i done today)\b/.test(
      q,
    ) ||
      (!period &&
        ids.length &&
        !strengthCheck && !/progress|record|best|improved/.test(q)))
  )
    return null;
  if (
    !tool &&
    !follow &&
    lookupCard(text)?.kind === "progress" &&
    reportAccess().history
  )
    return null;
  if (
    !kinds.length &&
    follow &&
    !period &&
    !/^(?:and |what about |how about )?(?:all time|lifetime)\??$/.test(q)
  )
    return null;
  const chosen = kinds.length ? kinds : last.report.kinds;
  if (!chosen.every((k) => Object.hasOwn(reportLabels, k))) return null;
  const range =
    follow && !period && !/\b(?:today|current)\b/.test(q)
      ? last.report.range
      : reportPeriod(text);
  if (!range)
    return {
      text: "Choose a valid past range, for example 2026-01-01 to 2026-03-31.",
    };
  return makeReport(
    chosen,
    range,
    ids.length ? ids : follow ? last.report.ids : [],
    text,
  );
}
function makeReport(kinds, range, ids = [], question = "") {
  const [start, end] = range,
    contains = (k) => k >= start && k <= end;
  const rows =
    !reportAccess().history ||
    !kinds.some((k) => ["training", "muscles", "exercise"].includes(k))
      ? []
      : Object.entries(state.days)
          .filter(
            ([k, d]) =>
              contains(k) &&
              (completed(d) ||
                activeMinutes(d) ||
                d.plan.some((x) => x.completedSets || x.part || x.logged)),
          )
          .sort(([a], [b]) => a.localeCompare(b));
  const sections = [];
  for (const kind of new Set(kinds)) {
    if (!Object.hasOwn(reportLabels, kind)) continue;
    if (!canReport(kind)) {
      sections.push({
        kind,
        locked: true,
        lines: ["Off in " + buddyLabel() + "’s preferences."],
      });
      continue;
    }
    const lines = [],
      points = [];
    const add = (label, value) => points.push({ label, value });
    const sum = (a, fn) => a.reduce((v, x) => v + fn(x), 0);
    if (kind === "training" && rows.length) {
      const totals = (a) => [
        a.filter(([, d]) => isSession(d)).length,
        sum(a, ([, d]) => activeMinutes(d)),
        sum(a, ([, d]) => completed(d)),
      ];
      const [sessions, mins, moves] = totals(rows);
      lines.push(
        sessions + " completed workouts · " + mins + " active min",
        moves + " exercises completed across " + rows.length + " active days",
        "First log " + rows[0][0] + " · Latest " + rows.at(-1)[0],
      );
      const monthly = new Map();
      for (const [k, d] of rows)
        monthly.set(
          k.slice(0, 7),
          (monthly.get(k.slice(0, 7)) || 0) + activeMinutes(d),
        );
      for (const [label, value] of [...monthly].slice(-6)) add(label, value);
      if (!start && dateSpan(rows[0][0], end) >= 56) {
        const earlyEnd = shift(rows[0][0], 27),
          lateStart = shift(end, -27);
        const first = totals(rows.filter(([k]) => k <= earlyEnd)),
          recent = totals(rows.filter(([k]) => k >= lateStart));
        lines.push(
          "First 28 days vs latest 28 · " +
            first[0] +
            " → " +
            recent[0] +
            " workouts · " +
            first[1] +
            " → " +
            recent[1] +
            " min logged",
        );
      }
      if (start) {
        const prev = shift(start, -dateSpan(start, end));
        const prior = Object.entries(state.days).filter(
          ([k, d]) =>
            k >= prev && k < start && (completed(d) || activeMinutes(d)),
        );
        if (prior.length) {
          const [count, time] = totals(prior);
          lines.push(
            "Prior " +
              dateSpan(start, end) +
              " days · " +
              count +
              " workouts · " +
              time +
              " min",
          );
        }
      }
      const milestones = [1, 5, 10, 25, 50, 100, 250, 500, 1000].filter(
        (n) => n <= sessions,
      );
      if (!start && milestones.length) {
        const mark = milestones.at(-1);
        lines.push(
          "★ " +
            mark +
            "-workout milestone · " +
            rows.filter(([, d]) => isSession(d))[mark - 1][0],
        );
      }
      if (points.length) lines.push("Active minutes · latest logged months");
    }
    if (kind === "weight") {
      const weights = Object.entries(state.weights || {})
        .filter(([k]) => contains(k))
        .sort(([a], [b]) => a.localeCompare(b));
      if (weights.length) {
        const [first, v] = weights[0],
          [last, w] = weights.at(-1);
        lines.push(first + " · " + v + " kg");
        if (weights.length > 1)
          lines.push(
            last + " · " + w + " kg",
            (w - v > 0 ? "+" : "") +
              (w - v).toFixed(1) +
              " kg across " +
              weights.length +
              " entries",
          );
        else lines.push("One entry. Log another day to see a change.");
        for (const [k, value] of weights.slice(-6)) add(k, value);
      }
    }
    if (kind === "habits") {
      const tracks = state.personal?.tracks || [],
        named = tracks.filter((t) =>
          question.toLowerCase().includes(t.name.toLowerCase()),
        );
      for (const t of named.length ? named : tracks) {
        const { hits, best, current } = habitStats(t, end, start);
        const span = start
          ? dateSpan(start, end)
          : hits.length
            ? dateSpan(hits[0], end)
            : 0;
        lines.push(
          t.name +
            " · " +
            hits.length +
            " logged days" +
            (span
              ? " (" +
                Math.round((100 * hits.length) / span) +
                "% of " +
                span +
                " days)"
              : "") +
            " · Best streak " +
            best +
            " · Current " +
            current +
            (t.target ? " · Goal " + t.target + " days" : ""),
        );
        if (hits.length) add(t.name, hits.length);
      }
      if (!start && lines.length)
        lines.push(
          "Coverage starts at each habit’s first check-in. Unmarked days are unknown.",
        );
    }
    if (kind === "energy") {
      for (const level of energies) {
        const checks = Object.entries(state.personal?.energy || {}).filter(
          ([k, v]) => contains(k) && v === level,
        );
        if (!checks.length) continue;
        const active = checks.filter(
          ([k]) => state.days[k] && isSession(state.days[k]),
        ).length;
        lines.push(
          level +
            " · " +
            active +
            " workout days / " +
            checks.length +
            " check-ins",
        );
        add(level, active);
      }
      if (lines.length)
        lines.push("Logged days only. This comparison cannot explain cause.");
    }
    if (kind === "muscles") {
      const counts = new Map();
      for (const [, d] of rows)
        for (const x of d.plan)
          if (x.done) {
            const group = catalog[x.id].pattern || catalog[x.id].group;
            counts.set(group, (counts.get(group) || 0) + x.sets);
          }
      if (counts.size > 1) {
        const ranking = [...counts].sort((a, b) => b[1] - a[1]);
        if (ranking[0][1] > ranking.at(-1)[1])
          lines.push(
            "Most logged · " +
              ranking[0][0] +
              " (" +
              ranking[0][1] +
              ") · Least among logged patterns · " +
              ranking.at(-1)[0] +
              " (" +
              ranking.at(-1)[1] +
              ")",
          );
      }
      for (const [label, v] of [...counts].sort((a, b) => b[1] - a[1]))
        add(label, v);
      if (points.length)
        lines.push(
          "Completed sets by movement pattern. A set may train multiple muscles.",
        );
    }
    if (kind === "exercise") {
      const byMove = new Map();
      for (const [date, d] of rows)
        for (const x of d.plan) {
          if (!x.done || (ids.length && !ids.includes(x.id))) continue;
          const unit = x.minutes
            ? "min"
            : usesSeconds(x)
              ? "sec / set"
              : "reps / set";
          const key = [x.id, unit, x.tempo || "normal"].join(":");
          if (!byMove.has(key)) byMove.set(key, []);
          byMove.get(key).push({
            date,
            id: x.id,
            unit,
            value: x.minutes || x.reps,
            load: Number(x.kg) || 0,
            tempo: x.tempo || "normal",
          });
        }
      for (const list of byMove.values()) {
        const first = list[0],
          last = list.at(-1),
          best = list.reduce((a, b) => (b.value > a.value ? b : a)),
          heavy = list.reduce((a, b) => (b.load > a.load ? b : a));
        lines.push(
          catalog[first.id].name +
            (first.tempo === "normal" ? "" : " · " + first.tempo) +
            " · " +
            first.value +
            " → " +
            last.value +
            " " +
            first.unit +
            " · Best " +
            best.value +
            " on " +
            best.date +
            (heavy.load
              ? " · Heaviest " + heavy.load + " kg on " + heavy.date
              : ""),
        );
        if (
          list.length > 1 &&
          best === last &&
          last.value > first.value &&
          last.load === first.load
        )
          lines.push(
            "★ Latest log set a new dose record at the starting load · " +
              last.date,
          );
        if (byMove.size === 1)
          for (const entry of list.slice(-6)) add(entry.date, entry.value);
      }
      if (lines.length)
        lines.unshift(
          "First → latest completed dose. Load records are separate.",
        );
    }
    sections.push({
      kind,
      lines: lines.length
        ? lines
        : [kind === "exercise"
          ? "No completed exercises here yet. Log the same exercise on two different days to compare your results."
          : "No matching logs for this period."],
      points,
    });
  }
  return {
    text: start ? start + " → " + end : "All history through " + end,
    report: { range, kinds, ids, sections },
  };
}
function renderReport(report) {
  return (
    '<div class="reportStack">' +
    report.sections
      .map(({ kind, lines, points, locked }) => {
        const max = (points || []).reduce(
          (highest, p) => Math.max(highest, p.value),
          1,
        );
        const body =
          lines.map((line) => "<p>" + esc(line) + "</p>").join("") +
          (points || [])
            .map(
              ({ label, value }) =>
                '<div class="reportBar"><span>' +
                esc(String(label)) +
                '</span><progress aria-label="' +
                esc(String(label)) +
                '" value="' +
                Number(value) +
                '" max="' +
                max +
                '"></progress><b>' +
                Number(value) +
                "</b></div>",
            )
            .join("");
        return (
          "<section><strong>" +
          reportLabels[kind] +
          "</strong>" +
          (lines.length > 6 || (points || []).length > 8
            ? "<details><summary>See breakdown</summary>" + body + "</details>"
            : body) +
          (locked
            ? '<button class="secondary" data-personal="buddy">' + buddyName() + '’s preferences</button>'
            : "") +
          "</section>"
        );
      })
      .join("") +
    "</div>"
  );
}
function reportPreferences(p) {
  return (
    '<details class="reportPrefs"><summary>What ' + buddyName() + ' can see</summary><small>Local reports stay out of AI prompts.</small>' +
    [
      ["history", "Long-term workout reports"],
      ["weightReports", "Body weight reports"],
      ["habitReports", "Habit reports"],
      ["energyReports", "Energy check-ins"],
      [
        "chatContext",
        "Share enabled goal names and today’s energy",
      ],
    ]
      .map(
        ([key, label]) =>
          (key === "chatContext" ? "<strong>AI chat</strong>" : "") +
          '<label class="inlineChoice"><input type="checkbox" data-permission="' +
          key +
          '" ' +
          ((
            ["weightReports", "chatContext"].includes(key)
              ? p[key] === true
              : p[key] !== false
          )
            ? "checked"
            : "") +
          "><span>" +
          label +
          "</span></label>",
      )
      .join("") +
    "<small>Changing access clears chat and previews. Recent training still informs plans. Journals and other accounts stay private.</small></details>"
  );
}
function reportPicker() {
  return (
    '<details class="reportPicker"><summary>Progress reports</summary><div class="chips"><button type="button" class="secondary" data-act="prompt" data-prompt="Show my progress">7-day snapshot</button>' +
    Object.entries(reportLabels)
      .map(
        ([key, label]) =>
          '<button type="button" class="secondary" data-report="' +
          key +
          '">' +
          label +
          "</button>",
      )
      .join("") +
    "</div><small>All history by default. Ask “What about last month?” to narrow it down.</small></details>"
  );
}
document.addEventListener("click", (e) => {
  const kind = e.target.dataset?.report;
  if (!kind || busy || !Object.hasOwn(reportLabels, kind)) return;
  messages.push(
    { role: "user", text: reportLabels[kind], chat: true, privateReport: true },
    { role: "assistant", chat: true, ...makeReport([kind], ["", today()]) },
  );
  paintCoach();
});
