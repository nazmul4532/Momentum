"use strict";
function ankleAngle(amount) {
  return 0.54 - 1.94 * amount;
}
// Draw the same pose at thumbnail or full-screen size. Far limbs are drawn
// before the torso. No external images or model-provided SVG are executed.
function pose(id, phase, points, inset = "") {
  if (id === "proneW") {
    const elbow = 34 + 6 * phase,
      wrist = 14 + 7 * phase;
    const back = `M59 46L${elbow} ${72 - 6 * phase}L${wrist} ${52 - 8 * phase}M97 46L${156 - elbow} ${72 - 6 * phase}L${156 - wrist} ${52 - 8 * phase}`;
    return `<svg class="pose" viewBox="-2 -4 ${inset ? 268 : 160} 132" aria-hidden="true">${inset}<rect x="38" y="4" width="80" height="117" rx="12" fill="#dcdaf9"/>
  <path d="M70 83L63 117M86 83L93 117" stroke="#272e54" stroke-linecap="round" stroke-width="13"/>
  <path d="${back}" fill="none" stroke="#de875c" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M55 40Q78 32 101 40L92 84H64Z" fill="#6655dc"/><circle cx="78" cy="24" r="13" fill="#22294d"/>
  <path d="M61 48L71 55M95 48L85 55" stroke="#cdc6ff" stroke-width="4" stroke-linecap="round"/></svg>`;
  }
  const c = catalog[id],
    front = c.view !== "side",
    rear = c.view === "rear";
  const [hx, hy, s, t, x, y, k, l, a, b, e, f, w, z, K, L, A, B, E, F, W, Z] =
    points || poses[id][phase];
  const ink = "#22294d",
    shade = "#444f87",
    skin = "#de875c",
    bright = "#ffa77a",
    violet = "#6655dc";
  const path = (d, fill, stroke = "none", width = 0) =>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const line = (d, color, width = 4) => path(d, "none", color, width);
  const dot = (cx, cy, r, color) =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`;
  const bar = (x1, y1, x2, y2, r1, r2, color) => {
    const len = Math.hypot(x2 - x1, y2 - y1) || 1,
      u = (y2 - y1) / len,
      v = (x1 - x2) / len;
    return (
      path(
        `M${x1 + r1 * u} ${y1 + r1 * v}L${x2 + r2 * u} ${y2 + r2 * v}L${x2 - r2 * u} ${y2 - r2 * v}L${x1 - r1 * u} ${y1 - r1 * v}Z`,
        color,
      ) +
      dot(x1, y1, r1, color) +
      dot(x2, y2, r2, color)
    );
  };
  const fixture = (d) => line(d, ink, 4.6) + line(d, "#5f6e99", 2.3);
  const seat =
    fixture("M30 41V117M31 83H77V117") + line("M29 82H78", "#4d5e83", 6);
  const support = fixture("M106 65V117M108 93H141V117");
  const props = {
    shortwall: line("M122 4V119", "#94a3d2", 6),
    lowincline: fixture("M108 118V96H149V118") + line("M106 95H149", shade, 6),
    wallslide: line("M120 4V119", "#94a3d2", 6),
    wallsit: line("M36 4V119", "#94a3d2", 6),
    concentration: seat,
    seatedcurl: seat,
    chair: fixture("M24 53V117M24 93H58V117") + line("M24 93H58", shade, 6),
    extend: seat,
    march: seat,
    ankle: seat,
    chestopen: fixture("M54 84H102M57 84V116M99 84V116"),
    seatedpress: fixture("M53 87H103M57 87V116M99 87V116"),
    calf: support,
    kickback: support,
    legcurl: support,
    sideleg: fixture("M26 66V117M7 95H26M8 95V117"),
    wall: line("M122 4V119", "#94a3d2", 6),
    wallplank: line("M122 4V119", "#94a3d2", 6),
    incline:
      fixture("M115 70H150M119 70V117M146 70V117") +
      line("M111 69H151", shade, 6),
    walk: fixture("M21 119H131L126 48H109") + line("M21 118H131", ink, 6),
    row:
      fixture("M107 83H142M110 83V116M139 83V116") +
      line("M91 53L105 67L116 80", "#ab654b", 6),
    cycle:
      fixture(
        "M36 116H128M53 116L58 68H46M58 68L82 90L112 85L120 48H108M112 85L120 116",
      ) +
      line("M46 68H66", ink, 6) +
      dot(82, 90, 16, shade) +
      dot(82, 90, 11, "#a3afe0") +
      line(`M${a} ${b}L${A} ${B}`, ink, 3),
  };
  function leg(j, h, p, q, far) {
    const sign = far ? -1 : 1,
      base = far && !front ? shade : ink;
    let dx = front ? sign * 5 : 10,
      dy = front ? 1 : 0;
    if (
      [
        "bird",
        "legreach",
        "reach",
        "rock",
        "kneepush",
        "tablepush",
        "shortknee",
        "narrowknee",
        "kneeplank",
        "proneW",
      ].includes(id) &&
      p < 50
    ) {
      dx = -9;
      dy = 2;
    }
    if (
      (c.toes && (q >= 103 || id === "climber")) ||
      ["bearsteps", "bear", "highplank", "push", "plank", "incline"].includes(
        id,
      ) ||
      (q === 107 && p === 47) ||
      (["split", "reverse", "forward", "dbsplit", "dbreverse"].includes(id) &&
        far &&
        q < 110)
    ) {
      dx = 3;
      dy = 10;
    }
    if (["calf", "freecalf", "dbcalf", "squatcalf"].includes(id)) {
      const rise = Math.max(0, Math.min(1, (116 - q) / 8));
      dx = 10 - 2 * rise;
      dy = 8 * rise;
    }
    if (id === "heel") dy = -6 * Math.max(0, (p - 75) / 39);
    if (id === "toetap") dy = 8 * Math.min(1, Math.max(0, (q - 78) / 30));
    if (id === "ankle" && !far) {
      const angle = ankleAngle(phase);
      dx = 11 * Math.cos(angle);
      dy = 11 * Math.sin(angle);
    }
    if (id === "extend" && !far) {
      dx = 10 - 8 * phase;
      dy = -10 * phase;
    }
    return (
      bar(x + (front ? sign * 5 : 0), y, j, h, 7, 4.7, base) +
      bar(j, h, p, q, 4.6, 2.9, base) +
      line(
        `M${j} ${h}l${(p - j) * 0.38} ${(q - h) * 0.38}`,
        far ? "#616fa8" : "#414982",
        3.6,
      ) +
      line(`M${p} ${q}l${dx} ${dy}`, base, 6.6) +
      line(`M${p} ${q - 1}l${dx} ${dy}`, far ? "#6799ad" : "#26afaa", 4.5)
    );
  }
  function arm(j, h, p, q, far) {
    const sx = s + (front ? (far ? -10 : 10) : 0);
    const tone = far && !front ? "#a55741" : skin;
    return (
      bar(sx, t, j, h, 4.6, 3.5, tone) +
      bar(j, h, p, q, 3.6, 2.5, far && !front ? tone : bright) +
      dot(p, q, 3.5, tone) +
      bar(
        sx,
        t,
        sx + (j - sx) * 0.36,
        t + (h - t) * 0.36,
        5,
        4.8,
        far && !front ? "#493ab1" : "#8173ff",
      )
    );
  }
  function dumb(px, py) {
    if (
      front &&
      !["sumo", "sumodead", "dblateral", "crosscurl", "hammer"].includes(id)
    )
      return (
        line(`M${px - 7} ${py}h14`, ink, 3) +
        [px - 6, px + 6].map((n) => line(`M${n} ${py - 4}v8`, ink, 4)).join("")
      );
    return (
      dot(px, py, 7.2, ink) +
      dot(px, py, 4.7, shade) +
      dot(px, py, 2.1, "#ccd9ff")
    );
  }
  const floorUp =
    c.mat === "up" ||
    [
      "bridge",
      "weightedbridge",
      "slide",
      "floor",
      "deadbug",
      "toetap",
    ].includes(id);
  const floorDown =
    c.mat === "down" ||
    [
      "bear",
      "rock",
      "plank",
      "bird",
      "reach",
      "legreach",
      "proneW",
      "push",
      "kneepush",
      "highplank",
      "kneeplank",
    ].includes(id);
  const angle =
    id === "sideplank" || id === "kneeside"
      ? 68
      : floorUp
        ? (Math.atan2(hx - s, t - hy) * 180) / Math.PI
        : floorDown
          ? 67
          : Math.min(45, (hx - s) * 2);
  const head = `<g transform="translate(${hx} ${hy}) rotate(${angle})">
 ${dot(0, 0, 9.2, skin)}
 ${rear ? dot(0, -2, 9.8, ink) : path("M-8 4Q-14 -7 -4 -10Q0 -12 9 -9Q12 -4 6 -3L0 -5L-4 3Z", ink)}
 ${rear ? "" : front ? dot(-3, 0, 1, ink) + dot(4, 0, 1, ink) + line("M-2 5q2 1 4 0", ink, 1) : dot(6, -0.5, 1.1, ink) + path("M8 -2L11 2L7 3Z", skin) + dot(-2, 1, 2, bright)}
 </g>`;
  const breath = points && c.type === "hold" ? phase * 1.25 : 0;
  const torso =
    bar(s, t, x, y, front ? 12 : 9, front ? 9 : 7, violet) +
    bar(
      s,
      t,
      s + (x - s) * 0.42,
      t + (y - t) * 0.42,
      (front ? 12 : 9) + breath,
      (front ? 11 : 8) + breath,
      "#6e5bed",
    ) +
    bar(
      x,
      y,
      x + (s - x) * 0.12,
      y + (t - y) * 0.12,
      front ? 8.9 : 6.8,
      front ? 9.4 : 7.3,
      ink,
    );
  const weight = c.equipment.startsWith("Dumbbell");
  const bg =
    floorUp || floorDown
      ? line("M7 119H149", "#b9b2fa", 5)
      : line("M9 120H147", "#c0caea", 2);
  return `<svg class="pose" aria-hidden="true" viewBox="-2 -4 ${inset ? 268 : 160} 132">
 ${inset}
 ${bg}${props[id] || ""}
 ${id === "mobility" && (points || phase) ? line("M93 51Q107 28 88 27L94 21M88 27L95 33", violet, 2) : ""}
 ${K ? leg(K, L, A, B, true) : ""}
 ${E && !front ? arm(E, F, W, Z, true) : ""}
 ${leg(k, l, a, b, false)}
 ${bar(hx, hy, s, t, 4, 5, skin)}${torso}
 ${front && E ? arm(E, F, W, Z, true) : ""}
 ${arm(e, f, w, z, false)}${head}
 ${weight ? (front && c.equipment === "Dumbbell" && id !== "suitmarch" ? dumb((w + W) / 2, z) : dumb(w, z)) + (front && E && c.equipment === "Dumbbells" ? dumb(W, Z) : "") : ""}
 </svg>`;
}

// From above, the face points up. The projected reach grows with shoulder elevation.
function raisePath(id, amount) {
  const v = id === "vraise",
    angle = id === "front" ? Math.PI / 2 : v ? Math.PI / 4 : Math.PI / 24;
  const reach = Math.sin((amount * Math.PI) / 2);
  const arm = (sign) => {
    const x = 12 * sign,
      dx = 33 * sign * Math.cos(angle),
      dy = id === "front" ? -26 : -33 * Math.sin(angle);
    return `<path d="M${x} 0l${dx} ${dy}" stroke="#7776ae" stroke-width="2" stroke-dasharray="3 3"/>
      <path d="M${x} 0l${dx * reach} ${dy * reach}" stroke="#db8057" stroke-width="6" stroke-linecap="round"/>
      <circle cx="${x + dx * reach}" cy="${dy * reach}" r="4" fill="#242b54"/>`;
  };
  return `<g transform="translate(209 69)">
    <rect x="-52" y="-54" width="104" height="100" rx="12" fill="#fff" opacity=".85"/>
    <path d="M-13 0H13" stroke="#6655dc" stroke-width="14" stroke-linecap="round"/>
    ${arm(-1)}${arm(1)}
    <circle r="9" fill="#22294d"/><path d="M-4-7L0-13L4-7Z" fill="#de875c"/>
    <g font-family="system-ui" font-size="10" text-anchor="middle" font-weight="600" fill="#383467">
      <text y="-37">Top view</text><text y="30">${id === "front" ? "Straight ahead" : v ? "Forward + out" : "Out to sides"}</text>
    </g></g>`;
}
