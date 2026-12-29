"use strict";
const gearOptions = ["Mixed", "Freehand only", "Dumbbells"];
const focusOptions = [
  "Balanced variety",
  "Leg day",
  "Core",
  "Arm workout",
  "More walking",
  "More cycling",
];
const themes = ["System", "Light", "Dark"];
function profileOptions(p = {}) {
  const one = (choices, v) => (choices.includes(v) ? v : choices[0]);
  const level = (key, n) =>
    Number.isFinite(p[key])
      ? Math.round(Math.max(0, Math.min(100, p[key])))
      : n;
  return {
    setup: p.setup === true,
    gear: one(gearOptions, p.gear),
    focus: one(focusOptions, p.focus),
    quiet: p.quiet === true,
    theme: one(themes, p.theme),
    musicLevel: level("musicLevel", 60),
    cueLevel: level("cueLevel", 75),
    restSeconds: one([60, 30, 45, 90, 120], p.restSeconds),
    still: p.still === true,
    awake: p.awake !== false,
  };
}
function trainingStyle(p = state.profile) {
  return { gear: p.gear, focus: p.focus, quiet: p.quiet };
}
function styleText(p) {
  return [p.gear, p.focus, p.quiet ? "No jumping" : ""]
    .filter(Boolean)
    .join(" · ");
}
function applyProfile(p = state.profile) {
  if (typeof window === "undefined") return;
  root.dataset.theme =
    p.theme === "System"
      ? matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : p.theme.toLowerCase();
  root.classList.toggle("still", p.still);
  const audio = el("player");
  if (audio.volume !== p.musicLevel / 100)
    try {
      audio.volume = p.musicLevel / 100;
    } catch {}
  workoutAudio.levels(p.musicLevel, p.cueLevel, audio.muted);
}
function profileCard() {
  const p = state.profile;
  return `<section class="card profileTop"><div><small>MY PROFILE</small><h2>${esc(p.name || "Your preferences")}</h2><p>${styleText(p)} · ${p.restSeconds}s rest</p><p>${p.theme} theme · Music ${p.musicLevel}% · Timer ${p.cueLevel}%</p></div><button class="primary" id="customize" data-act="customize">Customize</button></section>`;
}
function openProfile(first = false) {
  const box = el("customProfile"),
    p = state.profile;
  const tiles = (name, label, options) =>
    `<fieldset><legend>${label}</legend><div class="choiceGrid">${options.map((v) => `<label><input type="radio" name="${name}" value="${v}" ${p[name] === v ? "checked" : ""}><span>${v}</span></label>`).join("")}</div></fieldset>`;
  const toggle = (name, title, detail) =>
    `<label class="toggleRow"><span><b>${title}</b><small>${detail}</small></span><input type="checkbox" name="${name}" ${p[name] ? "checked" : ""}></label>`;
  const volume = (name, title) =>
    `<label class="soundRow">${title}<output>${p[name]}%</output><input type="range" min="0" max="100" name="${name}" value="${p[name]}"></label>`;
  box.innerHTML = `<form id="preferencesForm"><header><div><small>${first ? "WELCOME TO MOMENTUM" : "MY PROFILE"}</small><h2 id="profileTitle">${first ? "How do you like to train?" : "Make it yours"}</h2></div><button type="button" class="close" aria-label="Close" data-cancel>×</button></header>
 <div class="profileBody"><p>${first ? "Start with a few choices. Change them anytime in Profile." : "Applies to new plans on your devices. Saved workouts stay in place."}</p>
 ${tiles("gear", "Equipment", gearOptions)}
 <small id="gearHint" aria-live="polite"></small>
 ${tiles("focus", "Favorite focus", focusOptions)}
 ${toggle("quiet", "No jumping", "Keep impact low, even on cardio days.")}
 ${
   first
     ? ""
     : `<label class="toggleRow"><b>Rest between sets</b><select name="restSeconds">${[30, 45, 60, 90, 120].map((n) => `<option value="${n}" ${p.restSeconds === n ? "selected" : ""}>${n} sec</option>`).join("")}</select></label>
 ${tiles("theme", "Appearance", themes)}
 ${toggle("still", "Reduce motion", "Skip celebrations and interface animations.")}
 ${toggle("awake", "Keep screen awake", "During workouts on supported devices.")}
 <fieldset><legend>Sound</legend>${volume("musicLevel", "Music")}${volume("cueLevel", "Timer chime")}<button type="button" class="secondary" data-preview>Test chime</button></fieldset>`
 }
 </div><footer><button type="button" data-cancel class="secondary">${first ? "Skip for now" : "Cancel"}</button><button class="primary">${first ? "Save & continue" : "Save preferences"}</button></footer></form>`;
  const form = box.querySelector("form"),
    fields = form.elements;
  const draft = () => ({
    ...p,
    ...Object.fromEntries(new FormData(form)),
    quiet: fields.quiet.checked,
    ...(first
      ? {}
      : {
          still: fields.still.checked,
          awake: fields.awake.checked,
          musicLevel: +fields.musicLevel.value,
          cueLevel: +fields.cueLevel.value,
          restSeconds: +fields.restSeconds.value,
        }),
  });
  function update() {
    const v = draft();
    el("gearHint").textContent = {
      "Freehand only": "Bodyweight movements without equipment.",
      Mixed: "Mix freehand, weights and available cardio equipment.",
      Dumbbells: "Prioritize dumbbells on strength days.",
    }[v.gear];
    for (const input of form.querySelectorAll("input[type=range]"))
      input.previousElementSibling.textContent = input.value + "%";
    if (!first) applyProfile(v);
  }
  form.oninput = (e) => {
    const before = draft();
    if (
      e.target.name === "gear" &&
      fields.gear.value === "Freehand only" &&
      ["More cycling", "More walking"].includes(fields.namedItem("focus").value)
    )
      fields.namedItem("focus").value = "Balanced variety";
    if (
      e.target.name === "focus" &&
      ["More cycling", "More walking"].includes(
        fields.namedItem("focus").value,
      ) &&
      fields.gear.value === "Freehand only"
    )
      fields.gear.value = "Mixed";
    update();
    if (
      before.gear !== fields.gear.value ||
      before.focus !== fields.namedItem("focus").value
    )
      el("gearHint").textContent =
        "That cardio option uses equipment. Updated to " +
        fields.gear.value +
        " · " +
        fields.namedItem("focus").value +
        ".";
  };
  form.onclick = (e) => {
    if (e.target.hasAttribute("data-cancel")) box.close();
    if (e.target.hasAttribute("data-preview")) {
      workoutAudio.unlock();
      workoutAudio.cue(0);
    }
  };
  box.onclose = () => {
    workoutAudio.cancel();
    if (first && !state.profile.setup) {
      state.profile.setup = true;
      persist();
      render();
    }
    applyProfile();
    syncTools();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    Object.assign(state.profile, profileOptions({ ...draft(), setup: true }));
    requestVersion++;
    busy = false;
    proposal = null;
    pendingStyle = null;
    persist();
    box.close();
    render();
    notify("Preferences saved");
  };
  update();
  box.showModal();
}

let pendingStyle = null;
const jumpIds = new Set(["jumpjack", "highknees", "buttkicks"]);
function permittedMove(id, s) {
  return (
    !!catalog[id] &&
    (!s.quiet || !jumpIds.has(id)) &&
    (s.gear !== "Freehand only" || catalog[id].equipment === "Bodyweight")
  );
}
function requestedStyle(text, base, exact) {
  const s = { ...base },
    q = text.toLowerCase();
  const negative =
    "(?:no|without|avoid|skip|remove|exclude|don't (?:use|add|include)|do not (?:use|add|include)) (?:any |the )?";
  const avoids = (term) =>
    new RegExp(
      "\\b" +
        negative +
        "(?:(?:dumb[ -]?bells?|weights?|equipment|jumping(?: jacks)?|high knees|butt kicks|cycling|walking)\\s*(?:,|and|or)\\s*)*(?:" +
        term +
        ")",
    ).test(q);
  if (
    avoids("dumb[ -]?bells?|weights?|equipment") ||
    /can.t use (?:any )?(?:dumbbells|weights)|don.t have (?:any )?dumbbells|no access to (?:a |any )?dumbbells/.test(
      q,
    ) ||
    /\bfree[ -]?hand\b|body[ -]?weight (only|workout)|only body[ -]?weight|equipment.free/.test(
      q,
    )
  )
    s.gear = "Freehand only";
  else if (
    /\bdumb[ -]?bells?\b|\bweighted\b/.test(q) ||
    exact?.plan?.some((x) => catalog[x.id].equipment.startsWith("Dumbbell"))
  )
    s.gear = "Dumbbells";
  if (
    avoids("jump|hops?|high knees|butt kicks") ||
    /low[ -]impact|jump.free/.test(q)
  )
    s.quiet = true;
  else if (
    /\bjumping jacks?|\bhigh knees|butt kicks|include jumps|allow jumping/.test(
      q,
    ) ||
    exact?.plan?.some((x) => jumpIds.has(x.id))
  )
    s.quiet = false;
  if (!avoids("cycl|bike") && /\bcycling\b|bike workout/.test(q)) {
    s.focus = "More cycling";
    if (s.gear === "Freehand only") s.gear = "Mixed";
  } else if (
    !avoids("walk") &&
    /\bwalking workout|more walking|switch to walking|treadmill/.test(q)
  ) {
    s.focus = "More walking";
    if (s.gear === "Freehand only") s.gear = "Mixed";
  } else if (/\bleg (workout|day)|more leg/.test(q) && !avoids("leg"))
    s.focus = "Leg day";
  else if (/\barm (workout|day)|more arm/.test(q) && !avoids("arm"))
    s.focus = "Arm workout";
  else if (/\bcore (workout|day)|more core/.test(q) && !avoids("core"))
    s.focus = "Core";
  else if (/full[ -]body|balanced variety/.test(q))
    s.focus = "Balanced variety";
  if (
    s.gear === "Freehand only" &&
    ["More cycling", "More walking"].includes(s.focus)
  )
    s.focus = "Balanced variety";
  if (
    s.gear === "Freehand only" &&
    exact?.plan?.some((x) => catalog[x.id].equipment !== "Bodyweight")
  )
    s.gear = "Mixed";
  return s;
}
function preferencePrompt(s) {
  const box = el("styleScope");
  return new Promise((resolve) => {
    let scope = null;
    box.innerHTML =
      '<h2 id="scopeTitle">How long should this change last?</h2><p>Profile · ' +
      styleText(state.profile) +
      "</p><p><b>This request · " +
      styleText(s) +
      (s.quiet ? "" : state.profile.quiet ? " · Jumping allowed" : "") +
      "</b></p>" +
      '<button class="secondary" data-scope="day">Just ' +
      esc(
        formatted(selected, {
          weekday: "short",
          day: "numeric",
          month: "short",
        }),
      ) +
      "<small>Keep my usual preferences afterward.</small></button>" +
      (selected >= today()
        ? '<button class="secondary" data-scope="weeks">Review coming weeks<small>Preview through ' +
          esc(formatted(weekKeys(shift(selected, 14)).at(-1))) +
          '. Keep my profile.</small></button><button class="secondary" data-scope="save">Make this my default<small>Update Profile when I apply this day. Keep saved plans.</small></button>'
        : "") +
      '<button data-scope="" class="link">Cancel</button>';
    box.onclick = (e) => {
      const btn = e.target.closest("[data-scope]");
      if (btn) {
        scope = btn.dataset.scope;
        box.close();
      }
    };
    box.onclose = () => resolve(scope);
    box.showModal();
  });
}
function scopeLabel() {
  if (!pendingStyle) return "";
  return (
    '<p class="tip">' +
    styleText(pendingStyle.style) +
    " · " +
    {
      day: "Selected day only",
      weeks: "Review coming weeks before saving",
      save: "Update Profile on apply",
    }[pendingStyle.scope] +
    "</p>"
  );
}
function fitStyle(plan, s) {
  if (!plan?.length) return plan;
  const used = new Set(plan.map((x) => x.id));
  return plan.map((x) => {
    if (permittedMove(x.id, s)) return x;
    const c = catalog[x.id];
    const candidates = x.minutes
      ? ["marchup", "sidestep", "heel"]
      : jumpIds.has(x.id)
        ? ["punches", "stepknee"]
        : pushupFamily.includes(x.id)
          ? ["tablepush", "kneepush"]
          : [...(c.family || []), ...blocks.freehand, ...blocks.mat];
    const id =
      candidates.find((k) => permittedMove(k, s) && !used.has(k)) ||
      candidates.find((k) => permittedMove(k, s));
    used.add(id);
    if (x.minutes) return item(id, 1, 0, x.minutes);
    return item(
      id,
      x.sets,
      catalog[id].interval
        ? Math.min(60, Math.max(10, x.reps))
        : Math.min(15, Math.max(5, x.reps)),
    );
  });
}
function styleRoutine(plan, s, minutes, dayIndex = 0) {
  if (!plan.length) return plan;
  const strength = plan.some(
    (x) => !x.minutes && catalog[x.id].pattern !== "Cardio",
  );
  let block = "";
  if (strength) {
    block =
      { "Leg day": "legday", Core: "coreday", "Arm workout": "armday" }[
        s.focus
      ] || "";
    if (s.gear === "Dumbbells" && ["Core", "Leg day"].includes(s.focus)) {
      const ids =
        s.focus === "Core"
          ? ["bird", "dbbug", "suitmarch", "kneeplank"]
          : ["squat", "weightedbridge", "rdl", "dbcalf"];
      return [
        item("marchup", 1, 0, 5),
        ...ids
          .slice(0, minutes < 15 ? 3 : 4)
          .map((id) =>
            item(
              id,
              1,
              catalog[id].type === "hold" ? 15 : catalog[id].side ? 6 : 8,
            ),
          ),
      ];
    }
    if (s.focus === "Arm workout" && s.gear === "Freehand only")
      return [
        item("marchup", 1, 0, 5),
        item("punches", 1, 20),
        item("narrowknee", 1, 5),
        item("proney", 1, 6),
      ];
    if (!block && s.gear === "Freehand only")
      block = dayIndex % 2 ? "mat" : "freehand";
    if (!block && s.gear === "Dumbbells")
      block = dayIndex % 2 ? "dumbbells" : "lightweights";
  } else if (plan.some((x) => ["cycle", "walk", "marchup"].includes(x.id))) {
    block =
      s.gear === "Freehand only"
        ? "lowimpact"
        : s.focus === "More cycling"
          ? "bike"
          : s.focus === "More walking"
            ? "walk"
            : "";
  }
  return fitStyle(block ? buildRoutine(block, minutes) : plan, s);
}
