"use strict";
// New exercises specify the joints and guide once. The same renderer serves the
// library, coach, planner and live workout, including model-chosen variations.
function expandLibrary(catalog) {
  function add(id, name, group, type, setup, action, cue, frames) {
    catalog[id] = { name, group, type, cue };
    cues[id] = [group, setup, action];
    poses[id] = frames;
  }
  add(
    "air",
    "Bodyweight squat",
    "Quads & glutes · Bodyweight",
    "strength",
    "Stand comfortably with your arms reaching forward.",
    "Bend your hips and knees, then stand again.",
    "Keep your heels down and move within a comfortable range.",
    poses.chair,
  );
  add(
    "hinge",
    "Hip hinge",
    "Hamstrings & glutes · Bodyweight",
    "strength",
    "Stand with knees soft and hands near your thighs.",
    "Push the hips back, keeping a long spine. Return to standing.",
    "Keep your neck in line with your back.",
    poses.rdl,
  );
  add(
    "wallplank",
    "Standing wall plank",
    "Core · Bodyweight",
    "hold",
    "Place palms on a sturdy wall at shoulder height. Step back slightly.",
    "Keep your body straight as you hold. Step forward to finish.",
    "Keep breathing and avoid arching your back.",
    [poses.wall[0], poses.wall[0]],
  );
  add(
    "slide",
    "Heel slide",
    "Legs & core · Bodyweight",
    "strength",
    "Lie on your back with knees bent and feet down.",
    "Slide one heel forward, bring it back, then switch legs.",
    "Keep the heel touching the floor. Count reps per side.",
    [
      [...poses.bridge[0], 99, 85, 115, 116, 60, 112, 80, 114],
      [
        22, 105, 40, 106, 76, 108, 108, 109, 138, 115, 60, 112, 80, 114, 99, 85,
        115, 116, 60, 112, 80, 114,
      ],
    ],
  );
  add(
    "march",
    "Seated march",
    "Legs · Chair",
    "cardio",
    "Sit upright on a sturdy chair with feet flat.",
    "Lift one knee a little, lower and alternate sides.",
    "Keep the chair still and relax your shoulders.",
    [
      [
        54, 24, 54, 40, 54, 76, 86, 76, 86, 115, 57, 59, 76, 72, 85, 76, 85,
        115, 57, 59, 76, 72,
      ],
      [
        54, 24, 54, 40, 54, 76, 84, 64, 85, 102, 57, 59, 67, 69, 85, 76, 85,
        115, 57, 59, 67, 69,
      ],
    ],
  );
  add(
    "extend",
    "Seated knee extension",
    "Quads · Chair",
    "strength",
    "Sit tall on a steady chair with both feet on the floor.",
    "Straighten one knee slowly. Lower the foot and switch legs.",
    "Keep your thigh supported. Count reps per side.",
    [
      poses.march[0],
      [
        54, 24, 54, 40, 54, 76, 86, 76, 121, 76, 57, 59, 76, 72, 85, 76, 85,
        115, 57, 59, 76, 72,
      ],
    ],
  );
  add(
    "reach",
    "Quadruped arm reach",
    "Core · Bodyweight",
    "strength",
    "Start on hands and knees with hands below shoulders.",
    "Reach one arm forward, bring it back and alternate.",
    "Keep both knees down and hips level. Count reps per side.",
    [
      poses.bird[0],
      [
        115, 66, 98, 72, 62, 72, 62, 112, 35, 112, 119, 72, 141, 72, 62, 112,
        35, 112, 98, 92, 98, 115,
      ],
    ],
  );
  add(
    "legreach",
    "Quadruped leg reach",
    "Glutes & core · Bodyweight",
    "strength",
    "Begin on hands and knees. Keep both palms planted.",
    "Extend one leg back, return it gently and switch sides.",
    "Keep the foot at or below hip height. Count reps per side.",
    [
      poses.bird[0],
      [
        115, 66, 98, 72, 62, 72, 34, 72, 9, 72, 98, 92, 98, 115, 62, 112, 35,
        112, 98, 92, 98, 115,
      ],
    ],
  );
}

function movementGuide(id, tempo) {
  const art = illustrations(id);
  if (!tempo || tempo === "normal" || catalog[id].type !== "strength")
    return art;
  const labels =
    tempo === "pause"
      ? ["Start", "Brief pause", "Return"]
      : ["Start", "Move slowly", "Return slowly"];
  return `<div class="sequence">${labels.map((label, i) => `<div>${pose(id, i === 1 ? 1 : 0)}<b>${label}</b></div>`).join("")}</div>
 <div class="tempo">${tempo === "pause" ? "Brief pause at the second position, then return smoothly." : "Move slowly in both directions."}</div>`;
}
