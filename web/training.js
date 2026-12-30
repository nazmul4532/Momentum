"use strict";
const catalog = {
  squat: {
    name: "Goblet squat",
    group: "Legs · Dumbbell",
    type: "strength",
    cue: "Sit hips down, keep knees tracking over toes.",
  },
  chair: {
    name: "Chair squat",
    group: "Legs · Bodyweight",
    type: "strength",
    cue: "Stand from a stable chair with control.",
  },
  floor: {
    name: "Dumbbell floor press",
    group: "Chest · Dumbbells",
    type: "strength",
    cue: "Lower elbows gently to the floor, then press.",
  },
  row: {
    name: "Supported dumbbell row",
    group: "Back · Dumbbell",
    type: "strength",
    cue: "Support yourself on a sturdy surface; pull elbow back.",
  },
  press: {
    name: "Dumbbell shoulder press",
    group: "Shoulders · Dumbbells",
    type: "strength",
    cue: "Press overhead without arching your back.",
  },
  rdl: {
    name: "Dumbbell Romanian deadlift",
    group: "Posterior chain · Dumbbells",
    type: "strength",
    cue: "Hinge at hips with soft knees and a neutral back.",
  },
  bridge: {
    name: "Glute bridge",
    group: "Glutes · Bodyweight",
    type: "strength",
    cue: "Press through feet and lift hips with control.",
  },
  wall: {
    name: "Wall push-up",
    group: "Chest · Bodyweight",
    type: "strength",
    cue: "Keep body straight and bend elbows slowly.",
  },
  curl: {
    name: "Dumbbell biceps curl",
    group: "Arms · Dumbbells",
    type: "strength",
    cue: "Keep elbows close and avoid swinging.",
  },
  plank: {
    name: "Forearm plank",
    group: "Core · Bodyweight",
    type: "hold",
    cue: "Keep hips level; breathe normally.",
  },
  bird: {
    name: "Bird dog",
    group: "Core · Bodyweight",
    type: "strength",
    cue: "Extend opposite arm and leg slowly; reps per side.",
  },
  walk: {
    name: "Treadmill walk",
    group: "Cardio · Treadmill",
    type: "cardio",
    cue: "Start easy; maintain a pace that allows conversation.",
  },
  cycle: {
    name: "Stationary cycle",
    group: "Cardio · Bike",
    type: "cardio",
    cue: "Use comfortable resistance and a steady pace.",
  },
  mobility: {
    name: "Shoulder rolls",
    group: "Recovery · Bodyweight",
    type: "cardio",
    cue: "Alternate a few slow rolls with easy marching or rest. Keep the circles comfortable.",
  },
};
expandLibrary(catalog);
buildAtlas(catalog);
homeAtlas(catalog);
for (const id of [
  "jumpjack",
  "climber",
  "highknees",
  "buttkicks",
  "punches",
  "stepknee",
])
  catalog[id].interval = id === "jumpjack" ? 50 : 30;
const usesSeconds = (x) =>
  catalog[x.id].type === "hold" ||
  (!!catalog[x.id].interval && x.unit !== "reps");
const doseUnit = (x) =>
  x.minutes ? "minutes" : usesSeconds(x) ? "seconds" : "reps";
const trainingPreferences = [
  "No jumping",
  "Freehand only",
  "More variety",
  "Shorter sessions",
];
function exerciseSeconds(x) {
  return x.minutes ? x.minutes * 60 : usesSeconds(x) ? x.reps : 0;
}
const KEY = "momentum-fitness-v1",
  defaults = {
    version: 1,
    profile: {
      ...profileOptions(),
      ...catPresets[0],
      myCats: [],
      name: typeof identity === "undefined" ? "" : identity.name,
      goal: 20,
      weekly: 3,
      model: "",
      mode: "offline",
    },
    days: {},
  };
const copy = (x) => JSON.parse(JSON.stringify(x));
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const clamp = (n, a, b) => Math.min(b, Math.max(a, Math.round(Number(n) || 0)));
function dateKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
const parseDate = (s) => new Date(s + "T12:00:00");
const shift = (s, n) => {
  let d = parseDate(s);
  d.setDate(d.getDate() + n);
  return dateKey(d);
};
const formatted = (
  s,
  opt = { weekday: "long", month: "long", day: "numeric" },
) => parseDate(s).toLocaleDateString(undefined, opt);
const today = () => dateKey();
const validDate = (s) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !isNaN(parseDate(s)) &&
  dateKey(parseDate(s)) === s;
let state = copy(defaults),
  storageError = false;
try {
  let s =
    typeof identity !== "undefined"
      ? JSON.stringify(identity.state || null)
      : localStorage.getItem(KEY);
  if (s && s !== "null") state = normalizeState(JSON.parse(s));
} catch (e) {
  storageError = true;
}
let selected = today(),
  view = "today",
  editorItems = [],
  messages = [],
  proposal = null,
  models = [],
  connected = false,
  busy = false,
  toastTimer;
let requestVersion = 0,
  coachDay = selected;
function item(id, sets = 1, reps = catalog[id]?.interval || 10, minutes = 0) {
  return {
    id,
    sets,
    reps,
    minutes,
    done: false,
    kg: "",
    ...(catalog[id]?.interval ? { unit: "seconds" } : {}),
  };
}
function defaultPlan(s) {
  const plan = starterPlan(s);
  if (s < today() || !state.profile.setup) return plan;
  return styleRoutine(
    plan,
    trainingStyle(),
    Math.min(30, Math.max(10, state.profile.goal)),
    Math.floor((parseDate(s).getDay() - 1) / 2),
  );
}
function starterPlan(s) {
  const day = parseDate(s).getDay();
  if ([1, 3, 5].includes(day))
    return [
      item("walk", 1, 0, 5),
      item("squat"),
      item("floor"),
      item("row"),
      item("rdl"),
      item("press"),
      item("plank", 1, 20),
    ];
  if (day === 2) return [item("walk", 1, 0, 15)];
  if (day === 4) return [item("cycle", 1, 0, 15)];
  if (day === 6) return [item("walk", 1, 0, 15), item("mobility", 1, 0, 5)];
  return [];
}
function normalizePlan(p, strict = false) {
  if (!Array.isArray(p) || p.length > 8)
    throw Error("A routine can contain at most 8 exercises.");
  let result = p.map((x) => {
    if (!x || !Object.hasOwn(catalog, x.id)) throw Error("Unknown exercise.");
    let c = catalog[x.id],
      n = item(
        x.id,
        c.type === "cardio" ? 1 : clamp(x.sets, 1, 3),
        c.type === "cardio"
          ? 0
          : clamp(x.reps, usesSeconds(x) ? 10 : 5, usesSeconds(x) ? 60 : 15),
        c.type === "cardio" ? clamp(x.minutes, 1, 30) : 0,
      );
    if (
      strict &&
      (Number(x.sets) !== n.sets ||
        Number(x.reps) !== n.reps ||
        Number(x.minutes) !== n.minutes)
    )
      throw Error("The suggestion exceeded beginner limits.");
    if (c.interval) n.unit = doseUnit({ ...x, minutes: 0 });
    n.sideTwo = !!(c.side && c.type === "hold" && x.sideTwo);
    n.part = clamp(x.part, 0, exerciseSeconds(n) * 1000);
    n.tempo =
      c.type === "strength" && ["slow", "pause"].includes(x.tempo)
        ? x.tempo
        : "normal";
    n.logged = clamp(x.logged, 0, 86400000);
    n.completedSets = clamp(x.completedSets, 0, n.sets - 1);
    n.done = !!x.done;
    n.kg = x.kg === "" || x.kg == null ? "" : clampDecimal(x.kg, 0, 200);
    return n;
  });
  if (
    result.reduce((n, x) => n + x.minutes, 0) > 30 ||
    result.reduce(
      (n, x) => n + (catalog[x.id].type === "cardio" ? 0 : x.sets),
      0,
    ) > 15
  )
    throw Error(
      "Keep total cardio at 30 minutes or less and strength work at 15 sets or less per routine.",
    );
  return result;
}
function clampDecimal(n, a, b) {
  return Math.min(b, Math.max(a, Math.round((Number(n) || 0) * 10) / 10));
}
function normalizeState(s) {
  if (
    !s ||
    s.version !== 1 ||
    !s.days ||
    typeof s.days !== "object" ||
    Array.isArray(s.days)
  )
    throw Error("Invalid Momentum backup.");
  let p = s.profile || {},
    out = {
      version: 1,
      profile: {
        ...catLook(p),
        myCats: savedCats(p.myCats),
        name: cleanProfileText(p.name, 50),
        ...profileNames(p),
        ...profileOptions(p),
        goal: clamp(p.goal || 20, 5, 120),
        weekly: clamp(p.weekly || 3, 1, 6),
        mode: p.mode === "ai" ? "ai" : "offline",
        model: String(p.model || "").slice(0, 100),
      },
      days: {},
    };
  out.personal = normalizePersonal(s.personal);
  out.weights = normalizeWeights(s.weights);
  for (let [k, d] of Object.entries(s.days)) {
    if (!validDate(k) || !d || typeof d !== "object")
      throw Error("Invalid day in backup");
    out.days[k] = {
      resume: d.resume && typeof d.resume === "object" ? {
        stage:d.resume.stage, index:d.resume.index, elapsed:d.resume.elapsed,
        restMs:d.resume.stage==="rest" && Number.isSafeInteger(d.resume.restMs) ? d.resume.restMs : undefined,
        id:d.resume.id, set:d.resume.set, side:d.resume.side === true
      } : undefined,
      effort: efforts.includes(d.effort) ? d.effort : "",
      preference:
        trainingPreferences.includes(d.preference) || d.preference === ""
          ? d.preference
          : undefined,
      plan: normalizePlan(
        d.plan.map((x) =>
          catalog[x.id]?.interval && !x.unit ? { ...x, unit: "reps" } : x,
        ),
      ),
      extra: clamp(d.extra, 0, 600),
      recovery: !!d.recovery,
      note: String(d.note || "").slice(0, 2000),
      touched: !!d.touched,
      source: ["ai", "edited"].includes(d.source) ? d.source : "offline",
      sessions: Array.isArray(d.sessions)
        ? d.sessions.map((v) => ({
            start: clamp(v.start, 0, 8640000000000000),
            end: clamp(v.end, 0, 8640000000000000),
            work: clamp(v.work, 0, 86400000),
            rest: clamp(v.rest, 0, 86400000),
          }))
        : [],
    };
  }
  if (p.gear === undefined && p.quiet === undefined) {
    const previous = Object.keys(out.days)
      .sort()
      .reverse()
      .map((k) => out.days[k].preference)
      .find((v) => typeof v === "string");
    if (previous === "Freehand only")
      Object.assign(
        out.profile,
        selectedStyle({ ...out.profile, equipment: ["Freehand"] }),
      );
    if (previous === "No jumping") out.profile.quiet = true;
  }
  return out;
}
function getDay(s = selected) {
  return (
    state.days[s] || {
      plan: defaultPlan(s),
      extra: 0,
      recovery: false,
      note: "",
      touched: false,
    }
  );
}
function writeDay(s = selected) {
  if (!state.days[s]) state.days[s] = getDay(s);
  state.days[s].touched = true;
  return state.days[s];
}
function persist() {
  try {
    if (typeof identity === "undefined")
      localStorage.setItem(KEY, JSON.stringify(state));
    storageError = false;
    if (typeof queueSync === "function") queueSync();
  } catch {
    storageError = true;
    notify("Could not save locally. Export a backup before closing.");
  }
}
