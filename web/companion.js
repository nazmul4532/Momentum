"use strict";
// Derive rewards from the journal, so an import, sync or re-check cannot mint duplicate XP.
const stages = [
  [1, "Pocket kitten", "Apricot"],
  [2, "Trail scout", "Mint"],
  [4, "Twilight explorer", "Lilac"],
  [7, "Summit guardian", "Aurora"],
];
// Count logged days once. Today stays open until local midnight.
function dailyChain(data = state, end = today()) {
  const days = new Set(Object.keys(data.personal?.energy || {}).filter(k => k <= end && data.personal.energy[k]));
  for (const [day, log] of Object.entries(data.days)) {
    if (day <= end && (log.recovery || isSession(log))) days.add(day);
  }
  let last, run = 0, best = 0;
  for (const day of [...days].sort()) {
    run = last && shift(last, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    last = day;
  }
  const current = last && last >= shift(end, -1) ? run : 0;
  return {current, best, days, end, active: days.has(end)};
}

function streakButton() {
  const {current, active, end} = dailyChain();
  return `<button data-streak-day="${end}" class="dailyFlame${active ? " lit" : ""}" data-awards aria-haspopup="dialog"
    aria-label="${current}-day streak. ${active ? "Today counts" : "Today still open"}. View achievements">
    <span aria-hidden="true">🔥</span>${current}-day streak${active ? " ✓" : ""}</button>`;
}

function refreshStreak(force = false) {
  const flame = document.querySelector(".dailyFlame");
  if (flame && (force || flame.dataset.streakDay !== today()))
    flame.outerHTML = streakButton();
  const meter = document.querySelector("#achievementGallery[open] .dailyMeter");
  if (meter && (force || meter.dataset.streakDay !== today()))
    meter.outerHTML = dailyMeter(dailyChain());
}

function dailyMeter({current, best, days, end, active}) {
  const trail = Array.from({length:7}, (_, i) => {
    const day = shift(end, i - 6), done = days.has(day);
    const date = formatted(day,{month:"short",day:"numeric"});
    return `<span class="${done ? "logged" : ""}" role="img" aria-label="${date}, ${done ? "logged" : i===6 ? "open" : "missed"}" title="${date}">
      ${i === 6 ? "Today" : formatted(day,{weekday:"short"})}<i>${done ? "✓" : parseDate(day).getDate()}</i></span>`;
  }).join("");
  return `<section class="dailyMeter" data-streak-day="${end}"><div><b>🔥 ${current}-day streak</b><small>Best · ${best}</small></div>
    <div class="dayTrail">${trail}</div>
    <small>${active ? "Today counts! Come back tomorrow." : "Finish a workout, log recovery or check in with your energy today."}</small></section>`;
}

// An unfinished current week stays open until the next week begins.
function weekChain(workouts, through, start) {
  const current = weekKeys(through, start)[0];
  const weeks = new Set(workouts.map(k => weekKeys(k, start)[0]));
  let previous, run = 0, best = 0;
  for (const k of weeks) {
    run = previous && shift(previous, 7) === k ? run + 1 : 1;
    best = Math.max(best, run);
    previous = k;
  }
  const recent = Array.from({length: 6}, (_, i) => {
    const day = shift(current, 7 * (i - 5));
    return {day, done: weeks.has(day)};
  });
  return {recent, best, weeks: weeks.size, current: previous && previous >= shift(current, -7) ? run : 0};
}
const ranks = ["Bronze", "Silver", "Gold", "Prism"];
function progressFor(data = state, through = today()) {
  const dates = Object.keys(data.days)
    .filter((k) => k <= through)
    .sort();
  const workouts = dates.filter((k) => isSession(data.days[k]));
  const recovery = dates.filter((k) => data.days[k].recovery).length;
  const strength = workouts.filter((k) => strengthSession(data.days[k])).length;
  const chain = weekChain(workouts, through, data.personal?.weekStart || "Monday");
  const weeks = chain.weeks;
  const modes = new Set(
    workouts.flatMap((k) => data.days[k].plan.map((x) => x.id)),
  );
  const active = dates.reduce((sum, k) => sum + activeMinutes(data.days[k]), 0);
  const xp = workouts.length * 25 + recovery * 10;
  const level = 1 + Math.floor(xp / 100);
  const stage = stages.filter(([threshold]) => level >= threshold).length - 1;
  function bestWindow(span) {
    let left = 0,
      best = 0;
    workouts.forEach((k, i) => {
      const start = shift(k, 1 - span);
      while (workouts[left] < start) left++;
      best = Math.max(best, i - left + 1);
    });
    return best;
  }
  const months = new Set(workouts.map((k) => k.slice(0, 7))).size;
  const patterns = new Set([...modes].map((id) => catalog[id].pattern)).size;
  const returns = workouts.filter(
    (k, i) => i && k >= shift(workouts[i - 1], 7),
  ).length;
  const awards = [
    ["✦", "First steps", "Complete a workout", workouts.length, 1],
    ["↟", "Trail regular", "Log workouts in 3 weeks", weeks, 3],
    ["◆", "Strong start", "Finish 5 strength days", strength, 5],
    [
      "◉",
      "Two wheels & feet",
      "Finish walking and cycling routines",
      +modes.has("walk") + +modes.has("cycle"),
      2,
    ],
    ["☾", "Catnap club", "Log 4 recovery check-ins", recovery, 4],
    ["◷", "Power hour", "Log 60 active minutes", active, 60],
    ["♢", "Ten together", "Finish 10 workouts", workouts.length, 10],
    ["★", "Summit team", "Reach level 7", level, 7],
    ["3", "Paw patrol", "Train on 3 days within 7 days", bestWindow(7), 3],
    ["8", "Moon dancer", "Train on 8 days within 30 days", bestWindow(30), 8],
    ["4", "Four trails", "Train in 4 different weeks", weeks, 4],
    ["12", "Season pass", "Train in 12 different weeks", weeks, 12],
    ["26", "Halfway sky", "Train in 26 different weeks", weeks, 26],
    ["52", "Year of the cat", "Train in 52 different weeks", weeks, 52],
    ["↺", "Welcome back", "Return after a gap of 7 days or more", returns, 1],
    [
      "✿",
      "Curious kitten",
      "Try 6 different exercises in completed workouts",
      modes.size,
      6,
    ],
    ["✧", "Pathfinder", "Explore 5 movement categories", patterns, 5],
    ["☽", "Dream catcher", "Log 20 recovery check-ins", recovery, 20],
    ["25", "Silver whiskers", "Complete 25 workout days", workouts.length, 25],
    ["50", "Golden paws", "Complete 50 workout days", workouts.length, 50],
    ["100", "Cosmic cat", "Complete 100 workout days", workouts.length, 100],
    ["20", "Iron claw", "Finish 20 strength days", strength, 20],
    ["10h", "Time traveler", "Log 600 active minutes", active, 600],
    ["12", "Solar orbit", "Train in 12 different months", months, 12],
  ];
  const count = (match) => workouts.filter(k => data.days[k].plan.some(x => match(catalog[x.id]))).length;
  const pattern = name => count(c => c.pattern === name);
  const feedback = workouts.filter(k => data.days[k].effort).length;
  const series = [
    ["Ember trail", "consecutive workout weeks", chain.best, [2,4,12,52]],
    ["Paw prints", "finished exercise entries", workouts.reduce((n,k) => n + data.days[k].plan.length,0), [10,50,250,1000]],
    ["Cloud runner", "workouts with cardio", pattern("Cardio"), [3,12,40,100]],
    ["Steady paws", "workouts with core exercises", pattern("Core"), [3,10,30,75]],
    ["Spring loaded", "squat or lunge days", pattern("Squat & lunge"), [3,10,30,75]],
    ["Velvet stretch", "workouts with mobility moves", pattern("Mobility"), [2,8,25,60]],
    ["Iron whiskers", "dumbbell workout days", count(c => c.equipment?.startsWith("Dumbbell")), [3,12,40,100]],
    ["Free spirit", "workouts with bodyweight moves", count(c => c.equipment === "Bodyweight"), [3,12,40,100]],
    ["Pounce", "push exercise days", pattern("Push"), [3,10,30,75]],
    ["Reel it in", "pull exercise days", pattern("Pull"), [3,10,30,75]],
    ["Cat whisperer", "workout effort ratings", feedback, [1,5,20,50]],
    ["Star chart", "different exercises completed", modes.size, [10,20,40,60]],
  ];
  series.forEach(([name, unit, value, goals], family) =>
    goals.forEach((goal, tier) => awards.push([
      "", name + " · " + ranks[tier], goal + " " + unit, value, goal, family, tier
    ])),
  );
  return {
    chain,
    xp,
    level,
    stage,
    awards,
    workouts: workouts.length,
    recovery,
    earned: awards.filter((a) => a[3] >= a[4]).length,
  };
}
// Use plain text for DOM properties and escape only at an HTML boundary.
function buddyLabel() {
  return cleanBuddyName(state.profile?.cat) || catPresets[0].cat;
}
function buddyName() {
  return esc(buddyLabel());
}
function catArt(p, pet = false) {
  return `<span class="cat-art cat-${p.stage} ${pet ? "purring" : ""}" aria-hidden="true"><span class="aura"></span><img alt="" src="${catImage(state.profile, pet)}"><span class="spark">✦</span><span class="heart">♥</span></span>`;
}
function heroBuddy() {
  const p = progressFor();
  return `<button class="buddy cat-button" data-custom-buddy aria-haspopup="dialog" aria-label="Customize buddy · ${buddyName()}">
    ${catArt(p)}<span class="cat-tag"><span>${buddyName()}</span>Customize</span></button>`;
}
function journey(p = progressFor()) {
  return `<button data-buddy class="journey card"><span class="level-gem">${p.level}</span>
 <span class="level-track"><b>${stages[p.stage][1]}</b><span class="bar"><i style="width:${p.xp % 100}%"></i></span>
 <small>${p.xp} XP · ${100 - (p.xp % 100)} to level ${p.level + 1}</small></span><span class="trophy">★ ${p.earned}/${p.awards.length} <span>badges</span> ›</span></button>`;
}
function tierMedal(family, tier) {
  const [rim, base, shade] = [
    ["#ffcf94","#b9592c","#803322"], ["#e7f6ff","#587eaf","#304c80"],
    ["#fff7a1","#ef9822","#9b4310"], ["#8effe2","#8752ea","#4924a4"],
  ][tier];
  const art = [
    "M11 2C13 8 5 8 5 14a7 7 0 0 0 14 0c0-3-1-5-3-7l-1 5Z M9 20q-1-3 3-6 4 3 3 6",
    "M6 15q6-11 12 0t-6 4q-10 2-6-4 M4 9v1M9 5v1M15 5v1M20 9v1",
    "M2 12h5l3-8 4 16 3-8h5",
    "M12 2 21 6v6q0 6-9 10Q3 18 3 12V6Z M8 12l3 3 5-6",
    "M3 19 11 4l4 7 2-3 5 11Z M8 10l3 2 3-2",
    "M12 20Q0 19 2 8q8 1 10 12Q14 9 22 8q2 11-10 12 M7 9l5-7 5 7",
    "M3 9v6m3-9v12m0-6h12m0-6v12m3-9v6",
    "M3 19Q3 5 21 4q-1 14-18 15Zm0 0 11-9",
    "M4 18l8-8 8 8M4 10l8-8 8 8",
    "M5 4h14M12 4v12a4 4 0 0 1-8 0v-3l3 2M9 8h6",
    "M3 4h18v13H9l-5 4v-4H3ZM7 9h10M7 13h6",
    "M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z",
  ][family];
  return `<svg class="medal" viewBox="0 0 64 72" aria-hidden="true">
    <path fill="${shade}" d="M15 36 6 69l14-5 7 7 5-22 6 22 7-7 13 5-9-33"/>
    <path fill="${base}" stroke="${rim}" stroke-width="2" d="M32 2 55 12 62 35 48 56 32 62 16 56 2 35 9 12Z"/>
    <path fill="${rim}" opacity=".7" d="M32 2 9 12 2 35 18 20 55 12Z"/>
    <circle cx="32" cy="31" r="21" fill="${shade}" stroke="${rim}" stroke-width="2"/>
    <path transform="translate(17 15) scale(1.25)" stroke="white" fill="none" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" d="${art}"/>
    ${Array.from({length:tier+1},(_,j)=>`<circle cx="${32+7*j-tier*3.5}" cy="54" r="2.7" fill="${rim}" stroke="${shade}"/>`).join("")}
  </svg>`;
}
function streakMeter({ chain }) {
  const active = chain.recent.at(-1).done;
  return `<div class="streakMeter"><div><b>${chain.current ? chain.current + "-week streak" : "Weekly streak"}</b><small>Best · ${chain.best}</small></div>
    <div class="weekDots">${chain.recent.map(({day,done}) => `<span class="${done?"lit":""}" role="img" aria-label="Week of ${day} · ${done?"completed":"open"}" title="Week of ${day}"></span>`).join("")}</div>
    <small>${active?"This week counts. Enjoy your rest days!":chain.current?"Finish a workout this week to keep it going.":"One completed workout a week starts your streak."}</small></div>`;
}
function medal(i, icon) {
  const palette = [
    ["#fea441", "#97451f"],
    ["#36d6be", "#126478"],
    ["#a88bff", "#5538ae"],
    ["#ff8291", "#ac3260"],
    ["#7dafff", "#3453a1"],
    ["#e696fd", "#873085"],
  ][i % 6];
  const shape = [
    "M32 3 56 16V46L32 61 8 46V16Z",
    "M32 4 A28 28 0 1 1 31.99 4Z",
    "M32 2 42 9 55 10 56 23 62 32 56 42 54 54 42 55 32 62 21 55 10 54 8 42 2 32 8 21 10 10 22 9Z",
  ][Math.floor(i / 6) % 3];
  return `<svg class="medal" viewBox="0 0 64 70" aria-hidden="true"><path d="M16 39 10 68 24 63 32 69 40 63 54 68 48 39" fill="${palette[1]}"/><path d="${shape}" fill="${palette[0]}" stroke="${palette[1]}" stroke-width="2"/><circle cx="32" cy="32" r="21" fill="${palette[1]}" stroke="#fff5c9" stroke-width="2"/><path d="M16 10l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#fff"/><text x="32" y="39" text-anchor="middle" font-size="${icon.length > 2 ? 16 : 21}" font-weight="800" fill="white">${icon}</text></svg>`;
}
function badgeShelf(p, compact = false) {
  const sorted = p.awards
    .map((a, i) => ({
      a,
      i,
      won: a[3] >= a[4],
      fraction: i === 0 ? 2 : i === 7 ? (a[3] - 1) / (a[4] - 1) : a[3] / a[4],
    }))
    .sort(
      (a, b) =>
        Number(a.won) - Number(b.won) ||
        (a.won ? a.i - b.i : b.fraction - a.fraction),
    );
  const card = ({ a: [icon, title, goal, value, total, family, tier], won, i }) =>
      `<article class="award ${won ? "won" : ""}">${tier === undefined ? medal(i, icon) : tierMedal(family, tier)}<div><b>${title}</b><small>${goal}</small><progress max="${total}" value="${Math.min(value, total)}" aria-label="${title}"></progress><small>${won ? "✓ Earned" : value + " / " + total}</small></div></article>`;
  const meter = streakMeter(p);
  if (compact)
    return meter + '<div class="awards">' + sorted.slice(0,2).map(card).join("") + '</div>';
  const groups = new Map();
  const classic = [];
  for (const entry of sorted) {
    const family = entry.a[5];
    if (family === undefined) classic.push(entry);
    else {
      if (!groups.has(family)) groups.set(family, []);
      groups.get(family).push(entry);
    }
  }
  const series = [...groups.values()].map(items => {
    const next = items.find(x => !x.won) || items.at(-1);
    const count = items.filter(x => x.won).length;
    const tiers = items.sort((a,b) => a.i-b.i).map(card).join("");
    const [, title, , value, target, family, tier] = next.a;
    return `<details class="badgeSeries"><summary>
      ${tierMedal(family, tier)}
      <span><b>${title.split(" · ")[0]}</b><small>${count}/4 earned · ${count === 4 ? "Complete" : ranks[tier] + " " + value + "/" + target}</small></span>
    </summary>${tiers}</details>`;
  });
  const earned = classic.filter(x=>x.won);
  return meter + '<h3>Tier challenges</h3><div class="awards">' + series.join("") +
    '</div><h3>Milestones · ' + earned.length + '/' + classic.length + '</h3><div class="awards">' +
    [...earned, ...classic.filter(x=>!x.won)].map(card).join("") + "</div>";
}
function buddyMessage() {
  const d = getDay();
  if (isSession(d))
    return "You did it! I supervised every rep. Time for a stretch and a nap.";
  if (!d.plan.length || d.recovery)
    return "Rest day? Finally, a sport I’ve mastered.";
  if (d.effort === "hard")
    return "That was a big effort. Let’s ask for an easier session next time.";
  if (completed(d)) return "You’ve made a start. I’ll keep your place warm.";
  if (d.plan.some((x) => x.id === "cycle"))
    return "You pedal. I’ll watch for squirrels.";
  return "Ready when you are. I’ve already done my morning stretch.";
}
function achievementPreview() {
  const p = progressFor();
  return `<div class="card-head achievementHead"><h2>Achievements</h2>
    <button class="link" data-awards aria-haspopup="dialog" aria-label="View all ${p.awards.length} achievements">View all →</button></div>
    ${journey(p)}${badgeShelf(p,true)}`;
}
function openAchievements() {
  const p = progressFor(), box = el("achievementGallery");
  box.innerHTML = `<div class="modal-head"><h2>Achievements</h2>
    <button class="close" data-close aria-label="Close">×</button></div>
    <p class="earnedSummary">${p.earned} of ${p.awards.length} earned · Level ${p.level} · ${p.xp} XP</p>
    ${dailyMeter(dailyChain())}${badgeShelf(p)}`;
  box.showModal();
  box.scrollTop = 0;
}
function openBuddy() {
  const p = progressFor(),
    dialog = el("companion");
  dialog.innerHTML = `<div class="modal-head"><h2>Training buddy</h2><button class="close" data-close aria-label="Close">×</button></div>
 <div class="den"><button aria-label="Pet ${buddyName()}" id="pet">${catArt(p)}</button><div><small>LEVEL ${p.level} · ${p.xp} XP</small><h2>${buddyName()}</h2><b>${stages[p.stage][1]}</b><p id="mew" role="status">${buddyMessage()}</p></div></div>
 <p>${p.workouts} workouts together · ${p.recovery} recovery check-ins. ${stages[p.stage + 1] ? "Next evolution at level " + stages[p.stage + 1][0] + "." : "Final evolution reached!"}</p>
 <button class="secondary" id="chooseCat">Customize buddy</button>
 <button class="link collection" data-awards aria-haspopup="dialog">Achievements · ${p.earned}/${p.awards.length} →</button>
 <p>Each completed workout day earns 25 XP. Each recovery check-in earns 10 XP. Future days count when they arrive. There’s no penalty for breaks.</p>`;
  if (!dialog.open) {
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  let taps = 0;
  el("pet").onclick = () => {
    el("pet").innerHTML = catArt(p, true);
    el("mew").textContent = [
      "Prrrrrrr…",
      "A chin scratch? For me?!",
      "Secret move unlocked: the loaf. 🍞",
      "I give that head pat 10 out of 10.",
    ][taps++ % 4];
  };
  el("chooseCat").onclick = openCatEditor;
}
function workoutReward() {
  if (selected > today())
    return "Workout saved. XP counts on the workout date.";
  const p = progressFor();
  const before = progressFor({
    ...state,
    days: { ...state.days, [selected]: { ...getDay(), plan: [] } },
  });
  const unlocked = p.awards.filter(
    (a, i) => a[3] >= a[4] && before.awards[i][3] < a[4],
  );
  return [
    "Workout complete · 25 XP",
    selected === today() ? dailyChain().current + "-day streak" : "",
    p.level > before.level ? "Level " + p.level : "",
    p.stage > before.stage ? stages[p.stage][1] : "",
    ...unlocked.map((a) => "★ " + a[1]),
  ]
    .filter(Boolean)
    .join(" · ");
}
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-custom-buddy]")) openCatEditor();
  else if (e.target.closest("[data-awards]")) openAchievements();
  else if (e.target.closest("[data-buddy]")) openBuddy();
});
