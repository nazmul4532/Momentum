"use strict";
// Derive rewards from the journal, so an import, sync or re-check cannot mint duplicate XP.
const stages = [
  [1, "Pocket kitten", "Apricot"],
  [2, "Trail scout", "Mint"],
  [4, "Twilight explorer", "Lilac"],
  [7, "Summit guardian", "Aurora"],
];
function progressFor(data = state, through = today()) {
  const dates = Object.keys(data.days)
    .filter((k) => k <= through)
    .sort();
  const workouts = dates.filter((k) => isSession(data.days[k]));
  const recovery = dates.filter((k) => data.days[k].recovery).length;
  const strength = workouts.filter((k) => strengthSession(data.days[k])).length;
  const weeks = new Set(workouts.map((k) => weekKeys(k)[0])).size;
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
  return {
    xp,
    level,
    stage,
    awards,
    workouts: workouts.length,
    recovery,
    earned: awards.filter((a) => a[3] >= a[4]).length,
  };
}
function buddyName() {
  return esc(state.profile.cat || "Miso");
}
function catArt(p, pet = false) {
  return `<span class="cat-art cat-${p.stage} ${pet ? "purring" : ""}" aria-hidden="true"><span class="aura"></span><img alt="" src="buddy.svg"><span class="spark">✦</span><span class="heart">♥</span></span>`;
}
function heroBuddy() {
  const p = progressFor();
  return `<button class="buddy cat-button" data-buddy aria-label="${buddyName()} · Lv ${p.level} · Visit your training buddy">${catArt(p)}<span class="cat-tag">${buddyName()} · Lv ${p.level}</span></button>`;
}
function journey() {
  const p = progressFor();
  return `<button data-buddy class="journey card"><span class="level-gem">${p.level}</span>
 <span class="level-track"><b>${buddyName()} · ${stages[p.stage][1]}</b><span class="bar"><i style="width:${p.xp % 100}%"></i></span>
 <small>${p.xp} XP · ${100 - (p.xp % 100)} to level ${p.level + 1}</small></span><span class="trophy">★ ${p.earned}/${p.awards.length} <span>badges</span> ›</span></button>`;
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
  const cards = sorted.map(
    ({ a: [icon, title, goal, value, total], won, i }) =>
      `<article class="award ${won ? "won" : ""}">${medal(i, icon)}<div><b>${title}</b><small>${goal}</small><progress max="${total}" value="${Math.min(value, total)}" aria-label="${title}"></progress><small>${won ? "✓ Earned" : value + " / " + total}</small></div></article>`,
  );
  if (compact)
    return (
      '<div class="awards">' +
      cards.slice(0, 2).join("") +
      '</div><button class="link collection" data-buddy>View all ' +
      cards.length +
      " badges →</button>"
    );
  const remaining = sorted.filter((x) => !x.won).length;
  return (
    "<p>Breaks are welcome. Your best weeks and months always count.</p>" +
    (p.earned
      ? "<details open><summary>Earned · " +
        p.earned +
        '</summary><div class="awards">' +
        cards.slice(remaining).join("") +
        "</div></details>"
      : "") +
    (remaining
      ? '<h3>Up next</h3><div class="awards">' +
        cards.slice(0, remaining).join("") +
        "</div>"
      : "")
  );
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
function openBuddy() {
  const p = progressFor(),
    dialog = el("companion");
  dialog.innerHTML = `<div class="modal-head"><h2>Your training buddy</h2><button class="close" data-close aria-label="Close">×</button></div>
 <div class="den"><button aria-label="Pet ${buddyName()}" id="pet">${catArt(p)}</button><div><small>LEVEL ${p.level} · ${p.xp} XP</small><h2>${buddyName()}</h2><b>${stages[p.stage][1]}</b><p id="mew" role="status">${buddyMessage()}</p></div></div>
 <p>${p.workouts} workouts together · ${p.recovery} recovery check-ins. ${stages[p.stage + 1] ? "Next evolution at level " + stages[p.stage + 1][0] + "." : "Final evolution reached!"}</p>
 <form id="nameCat" class="field"><label>Buddy name<input maxlength="18" required value="${buddyName()}"></label><button class="secondary">Rename</button></form>
 <h3>Achievements · ${p.earned}/${p.awards.length}</h3>${badgeShelf(p)}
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
  el("nameCat").onsubmit = (e) => {
    e.preventDefault();
    const input = e.target.querySelector("input");
    if (!input.value.trim()) return input.focus();
    state.profile.cat = input.value.trim();
    persist();
    render();
    openBuddy();
  };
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
    p.level > before.level ? "Level " + p.level : "",
    p.stage > before.stage ? stages[p.stage][1] : "",
    ...unlocked.map((a) => "★ " + a[1]),
  ]
    .filter(Boolean)
    .join(" · ");
}
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-buddy]")) openBuddy();
});
