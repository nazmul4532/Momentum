"use strict";
// A second projection for details hidden by the main silhouette. Use the same
// eased phase and side swaps as the full figure, including paused repetitions.
const angleKinds = new Map();
for (const [kind, ids] of Object.entries({
  raise: "lateralraise vraise front",
  squat: "squat chair air sumo sumoair racksquat sumodead squatcalf",
  hinge: "hinge rdl goodmorning",
  calf: "calf dbcalf freecalf",
  stride:
    "walk split reverse forward dbsplit dbreverse dbforward stagger kickhinge singlerdl singlehinge heel",
  across: "sidestep jack jumpjack lateral dblateral stepknee sideleg",
  knees:
    "march marchup highknees suitmarch buttkicks cycle extend legcurl kickback",
  hands:
    "push kneepush narrowpush narrowknee shortknee incline lowincline tablepush wall shortwall pike scapular",
  press: "floor onefloor squeeze press neutralpress",
  curl: "curl reversecurl seatedcurl concentration",
  sidecurl: "hammer altcurl crosscurl",
  pull: "row tworow underrow triceps",
  mat: "bird reach legreach deadbug dbbug slide toetap climber planklift bearsteps donkey tapplank",
  bridge: "bridge weightedbridge singlebridge bridgemarch",
  abs: "vup tuckup reversecrunch leglower flutter",
  punch: "punches",
}))
  for (const id of ids.split(" ")) angleKinds.set(id, kind);

function exerciseAngle(id, u, p, odd) {
  const kind = angleKinds.get(id);
  if (!kind) return "";
  if (kind === "raise") return raisePath(id, u);
  const ink = "#242b54",
    violet = "#6655dc",
    skin = "#de8051",
    guide = "#918bc5";
  const line = (d, color = skin, width = 6) =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const dot = (x, y, r = 4, c = ink) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const both = (fn) => fn(-1) + fn(1);
  const shoe = (x, y) =>
    `<g transform="translate(${x} ${y})">${line("M0 -4V4", ink, 9) + line("M-2 -3H2", "#71dfd1", 2)}</g>`;
  const head = dot(0, 0, 8) + line("M-2 -7L0 -10L2 -7", skin, 2);
  let title = "Top view",
    label,
    art;
  switch (kind) {
    case "squat":
    case "calf":
    case "hinge": {
      title = kind === "calf" ? "Rear view" : "Front view";
      const wide = id.startsWith("sumo"),
        width = wide ? 29 : 16;
      const lift =
        kind === "calf"
          ? u
          : id === "squatcalf"
            ? Math.min(1, Math.max(0, (poses[id][0][5] - p[5]) / 5))
            : 0;
      const bend =
        kind === "squat"
          ? Math.min(1, Math.max(0, (p[5] - poses[id][0][5]) / 23))
          : kind === "hinge"
            ? u * 0.23
            : 0;
      const hip = -17 + 22 * bend - 6 * lift;
      label =
        kind === "calf" ? "Heels rise" : wide ? "Wide stance" : "Knee tracking";
      art =
        line("M-40 27H40", guide, 1.5) +
        both((s) => {
          const x = s * width,
            y = 20 - 6 * lift;
          return (
            line(`M${x} -24V21`, "#dedbf9", 2) +
            line(
              `M${s * 9} ${hip}L${x} ${3 + 7 * bend - 6 * lift}V${y}`,
              ink,
              8,
            ) +
            dot(x, 3 + 7 * bend - 6 * lift, 4, violet) +
            line(`M${x} ${y}L${x + s * 4} 23`, skin, 6)
          );
        }) +
        line(`M-9 ${hip}h18`, violet, 11);
      break;
    }
    case "stride":
    case "across": {
      const sideways = kind === "across",
        split = id.endsWith("split"),
        back = id.endsWith("reverse"),
        single = id.startsWith("single"),
        stagger = id === "stagger" || id === "kickhinge";
      label = sideways
        ? "Foot spacing"
        : split
          ? "Split stance"
          : back
            ? "Step back"
            : single
              ? "Rear leg"
              : stagger
                ? "Staggered feet"
                : id === "walk"
                  ? "Stride"
                  : "Step forward";
      const factor = sideways ? 0.73 : 0.59;
      const origin = sideways
        ? 78
        : back
          ? 75
          : single
            ? 43
            : stagger
              ? 58
              : id === "heel"
                ? 91
                : 74;
      const pos = (i) => Math.max(-38, Math.min(38, (p[i] - origin) * factor));
      art = sideways
        ? line("M-41 0H41", guide, 1.5)
        : both((s) => line(`M${s * 12} -25v50`, guide, 1.5));
      for (const i of [8, 16]) {
        const x = sideways ? pos(i) : i === 8 ? 12 : -12,
          y = sideways ? 0 : Math.max(-21, Math.min(21, -pos(i)));
        art += shoe(x, y);
      }
      break;
    }
    case "knees": {
      title = "Front view";
      label = id === "cycle" ? "Pedal stroke" : "Leg position";
      art =
        line("M-10 -22H10", violet, 10) +
        both((s) => {
          const i = s === 1 ? 6 : 14,
            x = s * 12;
          const y =
            21 - Math.min(36, Math.max(0, (116 - (p[i + 3] ?? 116)) * 0.75));
          const k = Math.min(
            y - 3,
            1 - Math.max(0, 90 - (p[i + 1] ?? 90)) * 0.58,
          );
          return (
            line(`M${x} -20V${y}`, ink, 8) +
            dot(x, k, 5, violet) +
            dot(x, y, 5, skin)
          );
        });
      break;
    }
    case "hands": {
      const narrow = id.startsWith("narrow"),
        wall = id.includes("wall"),
        short = id.startsWith("short");
      if (wall) title = "Wall view";
      label = narrow
        ? "Close hands"
        : id === "scapular"
          ? "Shoulders"
          : "Hand spacing";
      const w = narrow ? 10 : 21,
        elbow = id === "scapular" ? 0 : u * (short ? 0.5 : 1),
        shoulder = id === "scapular" ? 14 + 3 * u : 15;
      art =
        line(`M-${shoulder} -4H${shoulder}M0 -4V21`, violet, 13) +
        both(
          (s) =>
            line(
              `M${s * shoulder} -4L${s * (w + elbow * (narrow ? 6 : 9))} ${-3 + elbow * 18}L${s * w} -8`,
            ) +
            dot(w * s, -9, 4.5, skin) +
            line(`M${w * s} -9v-6`, skin, 5),
        ) +
        head;
      break;
    }
    case "press": {
      const floor = ["floor", "onefloor", "squeeze"].includes(id),
        close = id === "squeeze" || id === "neutralpress";
      title = floor ? "Foot end" : "Front view";
      label =
        id === "onefloor" ? "One arm" : close ? "Close press" : "Press path";
      const y = floor ? 19 : 12;
      art =
        line(`M-13 ${y}H13`, violet, 12) +
        dot(0, y - 10, 8) +
        both((s) => {
          if (s === -1 && id === "onefloor") return line("M-13 19H-39");
          const x =
            s * ((close ? 10 : 29) * (1 - u) + (id === "squeeze" ? 5 : 13) * u);
          const hand = y - 19 - 19 * u;
          return (
            line(`M${s * 13} ${y}L${x} ${hand + 19}V${hand}`) +
            line(`M${x - 5} ${hand}h10`, ink, 6)
          );
        });
      break;
    }
    case "curl":
    case "sidecurl": {
      const side = kind === "sidecurl",
        single = id === "concentration";
      title = side ? "Side view" : "Front view";
      label = side ? "Elbow bend" : "Curl path";
      if (side) {
        const a = u * 2.35,
          x = 21 * Math.sin(a),
          y = 3 + 21 * Math.cos(a);
        art =
          line("M-7 -22V19", violet, 16) +
          line(`M0 -18V3L${x} ${y}`) +
          dot(x, y, 5);
      } else
        art =
          line("M0 -19V14", violet, 22) +
          both((s) => {
            if (single && s < 0) return "";
            const x = 18 * s,
              y = 2 + 21 * Math.cos(2.55 * u);
            return (
              line(`M${x} -19V2L${x + 3 * s} ${y}`) +
              line(`M${x - 3 + 3 * s} ${y}h6`, ink, 7)
            );
          });
      break;
    }
    case "pull":
    case "punch": {
      const punch = kind === "punch",
        kick = id === "triceps";
      label = punch ? "Alternate" : kick ? "Extend back" : "Elbows back";
      art =
        line("M-13 0H13", violet, 13) +
        both((s) => {
          const t = punch ? (odd === (s === 1) ? u : 0) : u;
          if (id === "row" && s < 0) return line("M-13 0L-17 -21");
          const elbow = kick ? 11 : punch ? 5 - 13 * t : -3 + 20 * t;
          const end = kick ? 5 + 19 * u : punch ? -11 - 14 * t : -13 + 19 * t;
          return (
            line(`M${13 * s} 0L${s * 21} ${elbow}L${17 * s} ${end}`) +
            dot(17 * s, end)
          );
        }) +
        head;
      break;
    }
    case "bridge":
    case "abs": {
      title = "Foot end";
      label = kind === "bridge" ? "Hip alignment" : "Leg alignment";
      const hip =
        kind === "bridge" ? 12 - 19 * (id === "bridgemarch" ? 1 : u) : 14;
      art =
        line("M-38 23H38", guide, 2) +
        line(`M-10 ${hip}H10`, violet, 11) +
        both((s) => {
          const i = s === 1 ? 8 : 16;
          const y =
            kind === "abs"
              ? 18 - Math.min(40, (116 - (p[i + 1] ?? p[9])) * 0.54)
              : id === "singlebridge" || id === "bridgemarch"
                ? 19 - Math.min(41, (116 - p[i + 1]) * 0.8)
                : 19;
          const x = s * (kind === "abs" ? 7 : 13);
          return (
            line(
              `M${10 * s} ${hip}L${x} ${Math.min(y, hip - 9)}V${y}`,
              ink,
              8,
            ) + dot(x, y, 5, skin)
          );
        });
      break;
    }
    case "mat": {
      const opposite = id === "deadbug" || id === "bird",
        tap = id === "tapplank",
        supine = ["deadbug", "dbbug", "slide", "toetap"].includes(id);
      label = opposite
        ? "Opposite limbs"
        : tap
          ? "Shoulder tap"
          : id === "reach"
            ? "Arm reach"
            : "Leg path";
      art =
        line("M-10 -6H10M0 -6V9M-6 9H6", violet, 12) +
        dot(0, -15, 6) +
        both((s) => {
          const active = odd === (s === (id === "bird" ? 1 : -1)),
            arm = opposite ? !active : active;
          const handY = -6 - (arm && (opposite || id === "reach") ? 18 * u : 0);
          const handX = s * (16 - (tap && arm ? 26 * u : 0));
          const leg = active && id !== "reach" && !tap ? u : 0;
          const footY =
            id === "climber"
              ? 25 - leg * 15
              : supine || opposite || id === "legreach"
                ? 14 + leg * 11
                : 24 - leg * 6;
          return (
            line(`M${s * 9} -6L${handX} ${handY}`) +
            dot(handX, handY, 3) +
            line(`M${s * 6} 9L${s * 8} ${footY}`, ink, 6) +
            dot(s * 8, footY, 3, skin)
          );
        });
      break;
    }
  }
  return `<g transform="translate(209 69)"><rect x="-52" y="-54" width="104" height="100" rx="12" fill="white" opacity=".88"/>${art}
 <g font-family="system-ui" font-size="10" text-anchor="middle" font-weight="600" fill="#383467"><text y="-37">${title}</text><text y="40">${label}</text></g></g>`;
}
