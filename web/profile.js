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
const equipmentOptions = [
  "Freehand",
  "Dumbbells",
  "Chair",
  "Wall",
  "Counter",
  "Fixed step",
  "Treadmill",
  "Bike",
];
const cardioNeeds = { "More walking": "Treadmill", "More cycling": "Bike" };
function gearFor(id) {
  const equipment = catalog[id].equipment;
  return equipment === "Bodyweight"
    ? "Freehand"
    : equipment.startsWith("Dumbbell")
      ? "Dumbbells"
      : equipment;
}
function selectedStyle(p) {
  const values = Array.isArray(p.equipment)
    ? equipmentOptions.filter((x) => p.equipment.includes(x))
    : [];
  const equipment = values.length
    ? values
    : p.gear === "Freehand only"
      ? ["Freehand"]
      : p.gear === "Dumbbells"
        ? [
            "Dumbbells",
            "Chair",
            "Wall",
            "Counter",
            "Fixed step",
            "Treadmill",
            "Bike",
          ]
        : p.setup
          ? [...equipmentOptions]
          : ["Freehand", "Dumbbells"];
  const gear =
    equipment.length === 1 && equipment[0] === "Freehand"
      ? "Freehand only"
      : equipment.includes("Dumbbells") && !equipment.includes("Freehand")
        ? "Dumbbells"
        : "Mixed";
  const selected = Array.isArray(p.focuses) ? p.focuses : [p.focus];
  const focuses = focusOptions
    .slice(1)
    .filter(
      (f) =>
        selected.includes(f) &&
        (!cardioNeeds[f] || equipment.includes(cardioNeeds[f])),
    );
  if (!focuses.length) focuses.push("Balanced variety");
  return {
    equipment,
    gear,
    focuses,
    focus: focuses[0],
    quiet: p.quiet === true,
  };
}
function withFocus(s, focuses) {
  const equipment = [
    ...s.equipment,
    ...focuses.map((f) => cardioNeeds[f]).filter(Boolean),
  ];
  return selectedStyle({ ...s, equipment, focuses });
}
function styleForSlot(s, strength, slot) {
  const targets = (s.focuses || [s.focus]).filter(
    (f) => !!cardioNeeds[f] !== strength,
  );
  return {
    ...s,
    focus: targets.length ? targets[slot % targets.length] : "Balanced variety",
  };
}
const themes = ["System", "Light", "Dark"];
// Kilograms per dumbbell. Reject ranges and malformed lists instead of guessing.
function dumbbellSizes(value) {
  if (Array.isArray(value)) {
    if (!value.every(n => typeof n === "number")) return null;
    value = value.join(",");
  }
  if (typeof value !== "string" || value.length > 240) return null;
  if (!value.trim()) return [];
  const list = value.trim().split(/\s*(?:,|;|\s+)\s*/);
  if (list.length > 32 || !list.every(v => /^\d{1,3}(?:\.\d)?$/.test(v) && +v > 0 && +v <= 200)) return null;
  return [...new Set(list.map(Number))].sort((a,b) => a-b);
}
function availableLoads(style = trainingStyle()) {
  return style.equipment?.includes("Dumbbells") ? state.profile.dumbbellKg || [] : [];
}
function profileOptions(p = {}) {
  const one = (choices, v) => (choices.includes(v) ? v : choices[0]);
  const level = (key, n) =>
    Number.isFinite(p[key])
      ? Math.round(Math.max(0, Math.min(100, p[key])))
      : n;
  return {
    setup: p.setup === true,
    ...selectedStyle(p),
    theme: one(themes, p.theme),
    dumbbellKg: dumbbellSizes(p.dumbbellKg) || [],
    pawPower: p.pawPower !== false,
    musicLevel: level("musicLevel", 60),
    cueLevel: level("cueLevel", 75),
    restSeconds: one([60, 30, 45, 90, 120], p.restSeconds),
    still: p.still === true,
    awake: p.awake !== false,
  };
}
function trainingStyle(p = state.profile) {
  return selectedStyle(p);
}
function styleText(p) {
  const s = selectedStyle(p);
  const kit =
    s.equipment.length === equipmentOptions.length
      ? "All equipment"
      : s.equipment.join(" + ");
  return [kit, s.focuses.join(", "), s.quiet ? "No jumping" : ""]
    .filter(Boolean)
    .join(" · ");
}
function applyProfile(p = state.profile) {
  if (typeof window === "undefined") return;
  updateBuddyIcons(p);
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
  window.syncWorkoutMusic?.(p.pawPower);
  workoutAudio.levels(p.musicLevel, p.cueLevel, audio.muted);
}
function profileCard() {
  const p = state.profile, personal = state.personal || normalizePersonal();
  const day = today(), tracks = personal.tracks;
  const done = tracks.filter(t => t.hits[day]).length;
  const style = selectedStyle(p);
  const gear = style.equipment.length === equipmentOptions.length
    ? "All equipment" : style.equipment.length > 2
      ? style.equipment.length + " equipment types" : style.equipment.join(" + ");
  const focus = style.focuses.length > 1
    ? style.focuses.length + " interests" : style.focuses[0];
  const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  const action = (key, path, title, hint) =>
    `<button type="button" data-personal="${key}">
       <span class="profileGlyph">${icon(path)}</span>
       <span><b>${esc(title)}</b><small>${esc(hint)}</small></span>
       ${icon("M9 6l6 6-6 6")}
     </button>`;
  const time = personal.remind
    ? new Date(day + "T" + personal.remind).toLocaleTimeString(undefined, {hour:"numeric",minute:"2-digit"})
    : "";
  return `<section class="profileHub" aria-label="My profile">
    <div class="profileIdentity">
      <button class="profilePet" data-buddy aria-label="Visit ${buddyName()}"><img src="${catImage(p,true)}" alt=""></button>
      <div class="profileIntro">
        <h2>${esc([p.firstName, p.lastName].filter(Boolean).join(" ") || p.nickname || p.name || "My profile")}</h2>
        <div class="profileTags">${[gear,focus,p.restSeconds+"s rest",style.quiet?"No jumping":""].filter(Boolean).map(s=>`<span>${esc(s)}</span>`).join("")}</div>
      </div>
      <button type="button" class="secondary" id="customize" data-act="customize" aria-label="Edit profile">
        ${icon("M14 5l5 5M4 20l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15Z")}<span>Edit profile</span>
      </button>
    </div>
    <div class="profileActions">
      ${action("goals","M20 12a8 8 0 1 1-5-7.4M8 11l4 4L21 5","Daily check-in",tracks.length?done+" of "+tracks.length+" habits done":personal.energy[day]?"Energy · "+personal.energy[day]:"Energy, habits & journal")}
      ${action("buddy","M21 11a9 8 0 0 1-9 8 11 11 0 0 1-4-.8L3 20l1.5-4.6A8 8 0 0 1 3 11a9 8 0 0 1 18 0ZM8 11h.1m3.9 0h.1m3.9 0h.1",buddyLabel()+"’s preferences",personal.tone+" · "+(personal.enabled?"Memory on":"Memory off"))}
      ${action("reminders","M6 10a6 6 0 0 1 12 0c0 4 2 5 2 7H4c0-2 2-3 2-7ZM10 20q2 2 4 0M12 2v2","Reminders",time?"Daily at "+time:"Off")}
    </div>
  </section>`;
}
function cleanProfileText(value, limit) {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, "")
    .trim().slice(0, limit).replace(/[\uD800-\uDBFF]$/, "") : "";
}
function profileNames(p) {
  return {
    firstName: cleanProfileText(p.firstName, 40),
    lastName: cleanProfileText(p.lastName, 40),
    nickname: cleanProfileText(p.nickname, 18),
  };
}
function profileNameFields(p) {
  const names = profileNames(p);
  const legacy = !names.firstName && !names.lastName && !names.nickname &&
    p.name && p.name !== "You" && p.name !== identity.name ? p.name : "";
  const hints = identity.suggestions || {};
  const field = (key, title, type, limit) =>
    '<label class="profileNameField">' + title + '<input name="' + key + '" autocomplete="' + type +
    '" maxlength="' + limit + '" dir="auto" value="' + esc(names[key] || "") +
    '" placeholder="' + esc(key === "nickname" ? "Up to 18 characters" : "Optional") + '"></label>';
  return '<fieldset class="profileNames"><legend>Your name</legend>' +
    (legacy ? '<small>Current display name · ' + esc(legacy) + '</small>' : "") +
    (hints.firstName || hints.lastName ? '<button type="button" class="link" data-fill-name>Fill from Google</button>' : "") +
    '<div>' + field("firstName","First name","given-name",40) + field("lastName","Last name","family-name",40) +
    '</div>' + field("nickname","Nickname","nickname",18) +
    '<small>We show your nickname or first name in the menu. Your sign-in stays the same.</small></fieldset>';
}
function openProfile(first = false, inventory = null) {
  const box = el("customProfile"),
    p = state.profile;
  const tiles = (name, label, options) =>
    `<fieldset><legend>${label}</legend><div class="choiceGrid">${options.map((v) => `<label><input type="radio" name="${name}" value="${v}" ${p[name] === v ? "checked" : ""}><span>${v}</span></label>`).join("")}</div></fieldset>`;
  const multi = (name, label, options, chosen) =>
    `<fieldset><legend>${label}</legend><div class="choiceGrid multiChoice">${options.map((v) => `<label><input type="checkbox" name="${name}" value="${v}" ${chosen.includes(v) ? "checked" : ""}><span>${v}</span></label>`).join("")}</div></fieldset>`;
  const toggle = (name, title, detail) =>
    `<label class="toggleRow"><span><b>${title}</b><small>${detail}</small></span><input type="checkbox" name="${name}" ${p[name] ? "checked" : ""}></label>`;
  const volume = (name, title) =>
    `<label class="soundRow">${title}<output>${p[name]}%</output><input type="range" min="0" max="100" name="${name}" value="${p[name]}"></label>`;
  box.innerHTML = `<form id="preferencesForm"><header><div><small>${first ? "WELCOME TO MOMENTUM" : "MY PROFILE"}</small><h2 id="profileTitle">${first ? "How do you like to train?" : "Edit profile"}</h2></div><button type="button" class="close" aria-label="Close" data-cancel>×</button></header>
 <div class="profileBody">
 ${inventory === null ? profileNameFields(p) : ""}
 <p>${first ? "Choose any that apply." : "New plans only. Saved workouts won’t change."}</p>
 ${multi("equipment", "Available equipment", equipmentOptions, p.equipment)}
 <label id="rackField">Dumbbells · kg per hand
   <input type="text" autocomplete="off" maxlength="240" name="dumbbellKg" placeholder="e.g. 2.5, 5, 7.5" value="${(inventory ?? p.dumbbellKg ?? []).join(", ")}">
   <small>List each size once. AI receives these sizes with training preferences. Leave blank to clear.</small>
 </label>
 <small id="gearHint" aria-live="polite"></small>
 ${multi("focuses", "Workout interests", focusOptions, p.focuses)}
 <small id="focusHint" aria-live="polite"></small>
 ${first && !state.personal?.hideWeight && !Object.keys(state.weights || {}).length ? '<label class="profileNameField">Body weight · kg (optional)<input name="initialKg" type="number" inputmode="decimal" step="0.1" min="0.1" max="999" placeholder="Log a first weigh-in"><small>For your Weight chart. You can add it later.</small></label>' : ""}
 ${toggle("quiet", "No jumping", "Includes cardio days.")}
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
  const draft = () => {
    const data = new FormData(form);
    data.delete("initialKg");
    return {
      ...p,
      ...Object.fromEntries(data),
      equipment: data.getAll("equipment"),
      focuses: data.getAll("focuses"),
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
    };
  };
  const inputs = (name) =>
    Array.from(form.querySelectorAll('input[name="' + name + '"]'));
  const option = (name, v) => inputs(name).find((el) => el.value === v);
  function update(message = "") {
    const v = draft();
    el("rackField").hidden = fields.dumbbellKg.disabled = !v.equipment.includes("Dumbbells");
    el("gearHint").textContent =
      message || "Bodyweight warm-ups are always available.";
    el("focusHint").textContent = v.focuses.includes("Balanced variety")
      ? "Balanced variety lets " + buddyLabel() + " choose."
      : buddyLabel() + " rotates your choices.";
    for (const input of form.querySelectorAll("input[type=range]"))
      input.previousElementSibling.textContent = input.value + "%";
    if (!first) applyProfile(v);
  }
  form.oninput = (event) => {
    const { name, value, checked } = event.target;
    if (name === "dumbbellKg") event.target.setCustomValidity("");
    let message = "";
    if (name === "focuses") {
      if (checked && value === "Balanced variety") {
        inputs(name).forEach((x) => (x.checked = x.value === value));
      } else if (checked) {
        option(name, "Balanced variety").checked = false;
        const needs = cardioNeeds[value];
        if (needs && !option("equipment", needs).checked) {
          option("equipment", needs).checked = true;
          message = needs + " selected for " + value.toLowerCase() + ".";
        }
      }
    }
    if (name === "equipment" && !checked) {
      if (!inputs(name).some((x) => x.checked)) {
        option(name, "Freehand").checked = true;
        message = "Freehand is the fallback when no equipment is selected.";
      }
      for (const [focus, needs] of Object.entries(cardioNeeds)) {
        if (value === needs && option("focuses", focus).checked) {
          option("focuses", focus).checked = false;
          message =
            focus + " removed because it needs " + needs.toLowerCase() + ".";
        }
      }
    }
    if (!inputs("focuses").some((x) => x.checked))
      option("focuses", "Balanced variety").checked = true;
    update(message);
  };
  form.onclick = (e) => {
    if (e.target.hasAttribute("data-fill-name")) {
      const hints = profileNames(identity.suggestions);
      for (const key of ["firstName", "lastName"])
        if (hints[key]) fields[key].value = hints[key];
      fields.firstName.focus();
      return;
    }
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
    const options = draft();
    const sizes = el("rackField").hidden ? p.dumbbellKg : dumbbellSizes(options.dumbbellKg);
    if (sizes === null) {
      fields.dumbbellKg.setCustomValidity("Enter up to 32 sizes in kg (0.1 to 200), separated by commas. Use at most one decimal place.");
      return fields.dumbbellKg.reportValidity();
    }
    if (fields.nickname) {
      const names = profileNames(Object.fromEntries(new FormData(form)));
      if (Object.values(names).some(Boolean) || p.firstName || p.lastName || p.nickname)
        state.profile.name = "";
      Object.assign(state.profile, names);
    }
    if (first && fields.initialKg?.value) {
      state.weights ??= {};
      state.weights[today()] ??= fields.initialKg.valueAsNumber;
    }
    Object.assign(state.profile, profileOptions({ ...options, dumbbellKg: sizes, setup: true }));
    if (inventory !== null && messages.at(-1)?.inventory) {
      delete messages.at(-1).inventory;
      messages.at(-1).text = availableLoads().length
        ? "Your dumbbells · " + availableLoads().join(", ") + " kg. Ask “What weight should I use today?”"
        : "No dumbbell sizes enabled.";
    }
    requestVersion++;
    busy = false;
    proposal = null;
    pendingStyle = null;
    persist();
    box.close();
    render();
    notify("Preferences saved");
  };
  if (inventory !== null) option("equipment", "Dumbbells").checked = true;
  update();
  box.showModal();
  if (inventory !== null) fields.dumbbellKg.focus();
}

let pendingStyle = null;
const jumpIds = new Set(["jumpjack", "highknees", "buttkicks"]);
function permittedMove(id, s) {
  return (
    !!catalog[id] &&
    (!s.quiet || !jumpIds.has(id)) &&
    (gearFor(id) === "Freehand" ||
      (s.equipment
        ? s.equipment.includes(gearFor(id))
        : s.gear !== "Freehand only"))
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
  const allowed = new Set(s.equipment);
  const free =
    avoids("dumb[ -]?bells?|weights?|equipment") ||
    /can.t use (?:any )?(?:dumbbells|weights)|don.t have (?:any )?dumbbells|no access to (?:a |any )?dumbbells|\bfree[ -]?hand\b|body[ -]?weight (only|workout)|only body[ -]?weight|equipment.free/.test(
      q,
    );
  if (free) {
    allowed.clear();
    allowed.add("Freehand");
  } else if (
    /\bdumb[ -]?bells?\b|\bweighted\b/.test(q) ||
    exact?.plan?.some((x) => gearFor(x.id) === "Dumbbells")
  ) {
    allowed.add("Dumbbells");
    if (
      !base.equipment.includes("Dumbbells") ||
      /only dumb|dumbbells? only/.test(q)
    )
      allowed.delete("Freehand");
  }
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
  const targets = [];
  if (!avoids("cycl|bike") && /\bcycling\b|bike workout/.test(q))
    targets.push("More cycling");
  if (
    !avoids("walk|treadmill") &&
    /\bwalking workout|more walking|switch to walking|treadmill/.test(q)
  )
    targets.push("More walking");
  if (
    /\blegs? (workout|day)|more legs?|\blegs?\b.*\b(?:and|plus)\b/.test(q) &&
    !avoids("leg")
  )
    targets.push("Leg day");
  if (
    /\barms? (workout|day)|more arms?|\barms?\b.*\b(?:and|plus)\b/.test(q) &&
    !avoids("arm")
  )
    targets.push("Arm workout");
  if (
    /\bcore (workout|day)|more core|\b(?:and|plus) core\b/.test(q) &&
    !avoids("core")
  )
    targets.push("Core");
  if (!targets.length && /full[ -]body|balanced variety/.test(q))
    targets.push("Balanced variety");
  for (const x of exact?.plan || []) {
    const gear = gearFor(x.id);
    if (gear !== "Freehand") allowed.add(gear);
  }
  s.equipment = [...allowed];
  return targets.length ? withFocus(s, targets) : selectedStyle(s);
}
function preferencePrompt(s, dates = null) {
  const box = el("styleScope");
  return new Promise((resolve) => {
    let scope = null;
    box.innerHTML =
      '<div class="modal-head"><h2 id="scopeTitle">Apply changes</h2><button class="close" data-close aria-label="Cancel">×</button></div><p>Profile · ' +
      styleText(state.profile) +
      "</p><p><b>This request · " +
      styleText(s) +
      (s.quiet ? "" : state.profile.quiet ? " · Jumping allowed" : "") +
      "</b></p>" +
      (dates
        ? '<button class="secondary" data-scope="dates">Just the requested dates<small>Keep my usual preferences afterward.</small></button><button class="secondary" data-scope="save">Make this my default<small>Update Profile when I apply the schedule.</small></button>'
        : '<button class="secondary" data-scope="day">Just ' +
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
            : "")) +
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
      dates: "Requested dates only",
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
  s = styleForSlot(s, strength, dayIndex);
  let block = "";
  if (strength) {
    block =
      { "Leg day": "legday", Core: "coreday", "Arm workout": "armday" }[
        s.focus
      ] || "";
    if (
      (s.gear === "Dumbbells" || (permittedMove("curl", s) && dayIndex % 2)) &&
      ["Core", "Leg day"].includes(s.focus)
    ) {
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
    if (s.focus === "Arm workout" && !permittedMove("curl", s))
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
