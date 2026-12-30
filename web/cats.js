"use strict";
// Only palette entries go into SVG. Names stay in escaped text labels.
const catPresets = [
  {
    cat: "Neko",
    catStyle: "Headband",
    coat: "Midnight",
    markings: "Solid",
    fur: "Fluffy",
    eyes: "Amber",
    scarf: "Mint",
  },
  {
    cat: "Leo",
    catStyle: "Headband",
    coat: "Snow",
    markings: "Solid",
    fur: "Fluffy",
    eyes: "Sky",
    scarf: "Violet",
  },
  {
    cat: "Mikus",
    catStyle: "Headband",
    coat: "Silver",
    markings: "Tabby",
    fur: "Sleek",
    eyes: "Green",
    scarf: "Coral",
  },
  {
    cat: "Lasagna",
    catStyle: "Headband",
    coat: "Ginger",
    markings: "Tabby",
    fur: "Fluffy",
    eyes: "Green",
    scarf: "Teal",
  },
];
const catCoats = {
  Midnight: ["#202032", "#10111f", "#45465e", "#696b8b"],
  Snow: ["#fffdf7", "#c6c7e2", "#ebe6fa", "#fff"],
  Silver: ["#9da7c3", "#495373", "#e0e4f1", "#c7d0e3"],
  Ginger: ["#ffab47", "#b54b21", "#ffdfaa", "#ffda76"],
  Cocoa: ["#855244", "#452539", "#efb58e", "#b57a65"],
  Cream: ["#f6d6a2", "#c4865d", "#fff5e1", "#ffebbc"],
};
const catEyes = {
  Amber: "#ffcc54",
  Sky: "#74dcff",
  Green: "#a7ec7d",
  Lilac: "#d4afff",
};
const scarves = {
  Mint: "#48e1bf",
  Violet: "#ab91ff",
  Coral: "#ff776e",
  Teal: "#2ec6d4",
  Lemon: "#f7dc57",
  Pink: "#ff96d5",
};
const catOptions = {
  catStyle: ["Headband", "Detailed"],
  coat: Object.keys(catCoats),
  markings: ["Solid", "Tabby", "Tuxedo"],
  fur: ["Fluffy", "Sleek"],
  eyes: Object.keys(catEyes),
  scarf: Object.keys(scarves),
};
// Match the editor's UTF-16 limit without leaving half an emoji in old data.
function cleanBuddyName(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\p{Cc}\p{Cs}\p{Bidi_Control}\u200b\u2028\u2029\ufeff]/gu, "")
    .trim()
    .slice(0, 18)
    .replace(/[\ud800-\udbff]$/, "")
    .trimEnd();
}
function catLook(input = {}) {
  const look = { cat: cleanBuddyName(input?.cat) || catPresets[0].cat };
  for (const [key, choices] of Object.entries(catOptions))
    look[key] = choices.includes(input?.[key])
      ? input[key]
      : catPresets[0][key];
  // Existing presets move together. Keep the old rendering for saved custom cats.
  if (input?.catStyle == null && !catPresets.some(p => sameCat(p, look)) &&
      !(look.coat === "Midnight" && look.markings === "Solid" && look.fur === "Fluffy"))
    look.catStyle = "Detailed";
  return look;
}
const headbandEyes = { Amber: "#985200", Sky: "#1764aa", Green: "#15573e", Lilac: "#693ba5" };
function catSVG(input, happy = false, portrait = false) {
  const { coat, eyes, markings, scarf, fur, catStyle } = catLook(input);
  if (catStyle === "Headband") {
    const black = coat === "Midnight";
    const darkFace = black || coat === "Cocoa";
    const [body, stripe, bib] = catCoats[coat];
    const color = black ? "#20202c" : body;
    const tabby = markings === "Tabby";
    const tux = markings === "Tuxedo";
    const cheek = tux ? "#fffaf0" : black ? "#353546" : bib;
    const eye = darkFace ? catEyes[eyes] : headbandEyes[eyes];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
<g stroke="#10101c" stroke-width="4" stroke-linejoin="round">
${portrait ? "" : `<path fill="${black ? "#242432" : color}" d="M88 87Q119 94 104 61C100 51 113 46 116 60Q128 111 80 101"/>
<path fill="${color}" d="M34 68Q25 85 26 108H44L49 100H70L76 108H94Q96 84 85 66Z"/>
<path fill="${tux ? "#fffaf0" : black ? "#3c3c50" : bib}" d="M49 92q9-26 21 0" stroke="none"/>
`}<path fill="${color}" d="M15 44 17 9Q30 10 40 23 58 17 76 23 87 10 99 9L103 46${fur === "Sleek" ? "Q111 82 59 82T15 44Z" : "Q119 86 59 84T15 44Z"}"/>
${tabby ? `<path stroke="${stripe}" stroke-width="3" d="M18 48l7 2M17 56l6-1M100 48l-7 2M101 56l-6-1" stroke-linecap="round"/>
${portrait ? "" : `<path stroke="${stripe}" d="M108 73l6-1M108 82l6 1M105 91l4 3"/>`}` : ""}${tux ? '<path fill="#fffaf0" stroke="none" d="M59 42Q55 58 42 62H76Q63 58 59 42"/>' : ""}<path fill="${cheek}" stroke="none" d="M20 62q13-18 36-5 22-14 44 5Q94 81 59 81T20 62"/>
<path fill="${scarves[scarf]}" d="M14 31Q60 19 104 31L105 44Q58 34 13 44Z"/>
<path stroke="${eye}" d="${happy ? "M31 56q5-7 10 0m35 0q5-7 10 0" : "M36 51v6m45-6v6"}" stroke-width="7" stroke-linecap="round"/>
<path stroke="${black && !tux ? "#fff3d8" : "#272038"}" d="M48 63q5 10 11 0 5 10 11 0" fill="none" stroke-linecap="round"/>
${portrait ? "" : `<path fill="${scarves[scarf]}" d="M39 81 59 99 82 81Q59 87 39 81Z"/>`}</g></svg>`;
  }
  const [base, stripe, light, highlight] = catCoats[coat],
    fluff = fur === "Fluffy",
    tabby = markings === "Tabby",
    tux = markings === "Tuxedo",
    dark = coat === "Midnight" || coat === "Cocoa";
  const ink = "#15142a",
    bib = tux ? "#fff8ed" : light;
  const eye = (x) =>
    happy
      ? `<path d="M${x - 8} 55q8-11 16 0" fill="none" stroke="${dark ? "#fff4ce" : ink}" stroke-width="4"/>`
      : `<g transform="translate(${x} 52)"><ellipse rx="10" ry="11" fill="${catEyes[eyes]}" stroke-width="2.7"/><ellipse rx="5.7" ry="9" fill="#161326" stroke="none"/><circle cx="-3" cy="-4" r="3" fill="white" stroke="none"/><circle cx="3" cy="3" r="1.3" fill="white" stroke="none"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
${portrait ? "" : `<ellipse cx="65" cy="119" rx="47" ry="5" fill="#16102c" opacity=".18"/>
`}<g stroke="${ink}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round" fill="${base}">
${portrait ? "" : `<path d="M67 105 Q106 111 102 86 Q94 66 113 61 Q124 59 124 76 ${fluff ? "l-5-2q11 12 3 27l-2-5Q115 123 70 117" : "Q131 120 70 117"}Z"/>
<path fill="${highlight}" opacity=".68" stroke="none" d="M107 85Q102 64 116 66Q110 70 115 87L111 83L110 94Z"/>
${tabby ? `<path stroke="${stripe}" stroke-width="5" d="M106 84l13-3M106 94l12 2M101 103l9 6"/>` : ""}
<path d="M32 70Q15 94 19 109Q16 119 28 119H84Q96 118 92 108Q97 94 79 69Z"/>
<path fill="${bib}" stroke="none" d="M32 78L33 95L40 92L43 104L48 100L56 110L65 100L70 104L73 93L80 96L80 78Z"/>
<path d="M39 99L37 108C29 111 31 120 41 120H48Q56 120 55 109M73 99L75 108C83 111 81 120 71 120H64Q56 120 57 109" />
<path d="M31 73L54 97Q58 100 84 74Z" fill="${scarves[scarf]}"/>
<path d="M57 83L59 87L64 88L60 91L61 96L57 94L53 96L54 91L50 88L55 87Z" fill="#ffdc57" stroke-width="1.6"/>
`}<path d="M13 39Q11 20 17 5Q24 4 40 22Q47 19 54 20${fluff ? "L50 14Q59 15 63 21L65 16L70 22" : "Q64 19 72 22"}Q88 4 96 5Q102 19 100 40${fluff ? "Q108 48 109 56L103 54L110 65L101 65L103 72Q88 82 56 82Q23 82 10 72L12 65L3 65L10 54L4 56Q6 46 13 39" : "C121 93 -7 93 13 39"}Z"/>
<g stroke="none"><path fill="#eb8f9e" d="M18 32L20 13L33 25ZM80 25L93 13L95 32Z"/>
<path fill="${highlight}" d="M20 36Q37 22 54 26L49 29Q68 23 91 36Q71 30 53 35L57 31Q38 30 20 36" opacity=".7"/>
${tabby ? `<path fill="${stripe}" d="M38 25Q42 21 47 23L47 36ZM51 23H62L56 39ZM66 23L75 25L65 36ZM12 46L23 52L11 51ZM10 55L22 59L11 62ZM102 46L90 52L102 51ZM103 55L90 59L102 62Z"/>` : ""}
${tux ? `<path fill="${bib}" d="M56 38Q50 59 39 63L75 64Q61 55 56 38Z"/>` : ""}
<path d="M25 68Q43 65 48 59Q56 56 65 60Q73 66 88 68Q78 79 56 79Q34 79 25 68Z" fill="${bib}"/>
<path fill="#ff929b" opacity=".7" d="M21 62q5-3 10 0q-5 5-10 0M82 62q5-3 10 0q-5 5-10 0"/>
</g>
${eye(35)}${eye(78)}
<path d="M52 60Q56 58 61 60L56.5 64Z" fill="#ff9b9f" stroke-width="1.4"/>
<path d="M47 65Q51 72 56.5 64Q62 72 66 65" stroke="${coat === "Midnight" && !tux ? "#fff1da" : ink}" stroke-width="2.6" fill="none"/>
<path d="M23 65L8 62M24 69L11 72M90 65L105 62M89 69L102 72" stroke="${dark ? "#a6a4c2" : stripe}" stroke-width="1.6"/>
</g></svg>`;
}
const catImage = (look, happy = false) =>
  "data:image/svg+xml," + encodeURIComponent(catSVG(look, happy));

// Device launchers use the same artwork with the default look, before login.
function buddyTile(input, square = false, compact = false) {
  const look = catLook(input);
  const face = catSVG(look, false, true);
  const classic = look.catStyle === "Headband";
  const scale = compact ? 1.12 : square ? 0.87 : 0.99;
  const x = classic ? 59 : 56;
  const y = classic ? 47 : 44;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <defs><linearGradient id="sky" x2=".85" y2="1">
      <stop stop-color="#e5dcff"/><stop offset=".48" stop-color="#ad99ff"/><stop offset="1" stop-color="#7055df"/>
    </linearGradient></defs>
    <rect width="120" height="120" rx="${square ? 0 : 28}" fill="url(#sky)"/>
    ${compact ? "" : '<path d="M59 6q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9" fill="#fff8bf"/>'}
    <g transform="translate(60 ${compact ? 60 : 63}) scale(${scale}) translate(-${x} -${y})">
      ${face.slice(face.indexOf(">")+1, -6)}
    </g></svg>`;
}
let currentBuddyKey, buddyPNG;
function updateBuddyIcons(profile) {
  const look = catLook(profile);
  const key = Object.keys(catOptions).map(k => look[k]).join("/");
  if (currentBuddyKey === key) return;
  currentBuddyKey = key;
  buddyPNG = null;
  const src = "data:image/svg+xml," + encodeURIComponent(buddyTile(look));
  document.querySelectorAll("[data-buddy-icon]").forEach(img => img.src = src);
  const link = document.querySelector('link[rel="icon"]');
  if (!link || typeof Image === "undefined") return;
  const image = new Image();
  image.onload = () => {
    if (currentBuddyKey !== key) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(image, 0, 0, 96, 96);
    buddyPNG = canvas.toDataURL();
    link.href = buddyPNG;
  };
  image.src = src;
}

// Keep a small wardrobe per member. Only the active look is used in workouts.
function savedCats(input) {
  return Array.isArray(input)
    ? input
        .filter((c) => cleanBuddyName(c?.cat))
        .slice(0, 8)
        .map(catLook)
    : [];
}
function sameCat(a, b) {
  return a.cat === b.cat && Object.keys(catOptions).every((k) => a[k] === b[k]);
}
function openCatEditor() {
  const box = el("catStudio"),
    active = catLook(state.profile);
  const saved = savedCats(state.profile.myCats);
  if (
    ![...catPresets, ...saved].some((c) => sameCat(c, active)) &&
    saved.length < 8
  )
    saved.push(active);
  const labels = {
    catStyle: "Style",
    coat: "Coat",
    markings: "Pattern",
    fur: "Fur",
    eyes: "Eyes",
    scarf: "Band / scarf",
  };
  box.innerHTML = `<div class="modal-head"><h2 id="catTitle">Customize buddy</h2><button class="close" data-close aria-label="Close">×</button></div>
 <form id="nameCat">
 <div class="catChoices">${catPresets.map((c, i) => `<button type="button" class="secondary" data-look="${i}" aria-label="${c.cat}, ${c.coat} ${c.markings}"><img alt="" src="${catImage(c)}">${c.cat}</button>`).join("")}</div>
 <div id="savedBuddies"></div>
 <fieldset><legend>Make your own</legend>
  <div class="catPreview"><img alt="" id="catPortrait">
  <label for="buddyNameInput"><span>Name your buddy <small id="nameLength"></small></span>
  <input id="buddyNameInput" name="cat" placeholder="Enter a name" maxlength="18" required autocomplete="off" spellcheck="false"></label></div>
  ${Object.entries(catOptions)
   .map(
     ([k, values]) =>
       `<label>${labels[k]}<select name="${k}">${values.map((v) => `<option>${v}</option>`).join("")}</select></label>`,
   )
   .join("")}</fieldset>
 <small role="status" id="catStatus"></small>
 <div class="catActions"><button type="button" class="secondary" data-close>Cancel</button><button class="primary" type="submit">Save buddy</button></div></form>`;
  const form = el("nameCat"),
    field = (k) => form.elements.namedItem(k);
  const draft = () => catLook(Object.fromEntries(new FormData(form)));
  let typedName = false;
  let original = -1;
  function preview() {
    el("nameLength").textContent = field("cat").value.length + "/18";
    const look = draft();
    el("catPortrait").src = catImage(look);
    form
      .querySelectorAll("[data-look]")
      .forEach((btn) =>
        btn.setAttribute(
          "aria-pressed",
          sameCat(look, catPresets[+btn.dataset.look]),
        ),
      );
    const idx = field("cat").value.trim() ? saved.findIndex((c) => sameCat(c, look)) : -1;
    if (el("catList")) {
      el("catList").value = String(idx);
      el("forgetCat").disabled = idx < 0;
    }
    el("catStatus").textContent =
      catPresets.some((c) => sameCat(c, look)) || idx >= 0
        ? "Your XP and badges stay with you."
        : "Custom cats are saved to your account · " + saved.length + "/8";
  }
  function loadCat(c) {
    typedName = false;
    original = saved.findIndex(item => sameCat(item, c));
    for (const [k, v] of Object.entries(c)) field(k).value = v;
    preview();
  }
  function list() {
    el("savedBuddies").innerHTML = saved.length
      ? `<label>My cats<select id="catList"><option value="-1" disabled>Choose a saved cat</option>${saved.map((c, i) => `<option value="${i}">${esc(c.cat)} · ${c.coat}</option>`).join("")}</select></label><button type="button" class="link" id="newCat">+ New</button><button type="button" class="link" id="forgetCat">Remove</button>`
      : "";
    if (!saved.length) return;
    el("newCat").disabled = saved.length >= 8;
    el("newCat").onclick = () => {
      original = -1;
      typedName = true;
      field("cat").value = "";
      preview();
      field("cat").focus();
    };
    el("catList").onchange = (e) => loadCat(saved[+e.target.value]);
    el("forgetCat").onclick = () => {
      const idx = +el("catList").value;
      if (
        idx < 0 ||
        !confirm("Remove " + saved[idx].cat + " from My cats when you save?")
      )
        return;
      saved.splice(idx, 1);
      list();
      loadCat(catPresets[0]);
    };
  }
  field("cat").onfocus = e => e.target.select();
  form.oninput = (e) => {
    if (e.target === field("cat")) typedName = true;
    if (e.target !== el("catList")) preview();
  };
  form.onclick = (e) => {
    const b = e.target.closest("[data-look]");
    if (!b) return;
    const preset = catPresets[+b.dataset.look];
    if (!typedName) return loadCat(preset);
    for (const key of Object.keys(catOptions)) field(key).value = preset[key];
    preview();
  };
  list();
  loadCat(active);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const name = field("cat");
    if (!cleanBuddyName(name.value) || cleanBuddyName(name.value) !== name.value.trim()) {
      el("catStatus").textContent = "Use a visible name without control characters.";
      return name.focus();
    }
    const c = draft();
    if (
      !catPresets.some((p) => sameCat(p, c)) &&
      !saved.some((p) => sameCat(p, c))
    ) {
      const idx = saved.findIndex(
        (p) => p.cat.toLowerCase() === c.cat.toLowerCase(),
      );
      if (original >= 0 && idx < 0 && typedName) {
        if (!confirm("Rename " + saved[original].cat + " to " + c.cat + " and update its look?")) return;
        saved[original] = c;
      } else if (idx >= 0) {
        if (!confirm("Update the saved design for " + saved[idx].cat + "?"))
          return;
        saved[idx] = c;
      } else if (saved.length < 8) saved.push(c);
      else {
        el("catStatus").textContent =
          "Remove a saved cat first or update one by name.";
        return;
      }
    }
    Object.assign(state.profile, c, { myCats: saved });
    persist();
    render();
    box.close();
    if (el("companion").open) openBuddy();
    if (el("personalPanel").open && el("personalPanel").dataset.page === "buddy") openPersonal("buddy");
    const savedOK = await flush();
    notify(savedOK ? "Buddy saved" : "Unsaved. Check your connection.");
  };
  box.showModal();
  box.scrollTop = 0;
}
