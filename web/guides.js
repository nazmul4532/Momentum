"use strict";
// Side-view joint positions in a 156 × 124 frame. Head, shoulder, hip,
// knee, ankle, elbow and wrist, then optional far-side joints.
const stand = [70, 22, 70, 38, 70, 71, 71, 94, 70, 116];
const squatLow = [79, 47, 73, 62, 55, 91, 83, 94, 73, 116];
const poses = {
  squat: [
    [...stand, 86, 54, 84, 36],
    [...squatLow, 91, 74, 89, 57],
  ],
  chair: [
    [...stand, 89, 39, 108, 39],
    [...squatLow, 92, 62, 111, 62],
  ],
  floor: [
    [23, 105, 41, 105, 79, 107, 101, 86, 118, 115, 57, 110, 57, 89],
    [23, 105, 41, 105, 79, 107, 101, 86, 118, 115, 42, 84, 42, 63],
  ],
  row: [
    [106, 44, 91, 53, 59, 70, 76, 92, 67, 116, 91, 74, 92, 94],
    [106, 44, 91, 53, 59, 70, 76, 92, 67, 116, 69, 50, 75, 69],
  ],
  press: [
    [70, 29, 70, 45, 70, 76, 72, 96, 70, 116, 87, 51, 87, 32],
    [70, 29, 70, 45, 70, 76, 72, 96, 70, 116, 75, 26, 77, 8],
  ],
  rdl: [
    [...stand, 77, 59, 78, 78],
    [99, 48, 85, 56, 54, 73, 69, 93, 66, 116, 84, 77, 81, 97],
  ],
  bridge: [
    [22, 105, 40, 106, 76, 108, 99, 85, 115, 116, 60, 112, 80, 114],
    [22, 105, 40, 106, 73, 89, 102, 73, 114, 116, 60, 112, 80, 114],
  ],
  wall: [
    [82, 22, 77, 38, 65, 70, 56, 94, 48, 116, 98, 39, 118, 39],
    [108, 37, 98, 50, 77, 77, 62, 96, 48, 116, 92, 69, 118, 51],
  ],
  curl: [
    [...stand, 73, 58, 81, 78],
    [...stand, 73, 58, 86, 41],
  ],
  plank: [
    [130, 66, 112, 71, 78, 82, 49, 94, 21, 105, 112, 114, 136, 114],
    [130, 66, 112, 71, 78, 82, 49, 94, 21, 105, 112, 114, 136, 114],
  ],
  bird: [
    [115, 66, 98, 72, 62, 72, 62, 112, 35, 112, 98, 92, 98, 115],
    [
      115, 66, 98, 72, 62, 72, 62, 112, 35, 112, 119, 72, 141, 72, 34, 72, 9,
      72, 98, 92, 98, 115,
    ],
  ],
  walk: [
    [
      78, 20, 76, 36, 73, 68, 91, 90, 101, 115, 58, 54, 72, 69, 61, 91, 42, 111,
      87, 55, 105, 48,
    ],
    [
      78, 20, 76, 36, 73, 68, 61, 91, 42, 111, 87, 55, 105, 48, 91, 90, 101,
      115, 58, 54, 72, 69,
    ],
  ],
  cycle: [
    [89, 23, 81, 37, 58, 64, 90, 74, 78, 106, 98, 51, 116, 48, 85, 47, 86, 74],
    [89, 23, 81, 37, 58, 64, 85, 47, 86, 74, 98, 51, 116, 48, 90, 74, 78, 106],
  ],
  mobility: [
    [...stand, 71, 58, 74, 78],
    [...stand, 70, 38, 74, 57],
  ],
};
const cues = {
  squat: [
    "Quads, glutes & core",
    "Hold one dumbbell close to your chest.",
    "Sit back and down, keeping your heels planted. Stand smoothly.",
  ],
  chair: [
    "Quads & glutes",
    "Stand just in front of a stable chair.",
    "Lower until you touch the seat. Push through both feet to rise.",
  ],
  floor: [
    "Chest & triceps",
    "Lie on your back with knees bent and a dumbbell in each hand.",
    "Press upward over your chest. Lower until your upper arms gently meet the floor.",
  ],
  row: [
    "Back & biceps",
    "Brace one hand on a sturdy surface and hinge at the hips.",
    "Pull the weight toward your hip. Lower slowly and repeat on the other side.",
  ],
  press: [
    "Shoulders & triceps",
    "Start with the weights at shoulder height and wrists over elbows.",
    "Press overhead without leaning back. Return with control.",
  ],
  rdl: [
    "Hamstrings & glutes",
    "Stand tall with weights near your thighs and knees softly bent.",
    "Push your hips back, keeping weights close. Stand when you feel a gentle stretch.",
  ],
  bridge: [
    "Glutes & core",
    "Lie down, knees bent, feet flat and arms by your sides.",
    "Lift your hips until shoulders, hips and knees line up. Lower slowly.",
  ],
  wall: [
    "Chest & triceps",
    "Place both palms on the wall at shoulder height.",
    "Bend your elbows to bring your chest closer. Press away as one unit.",
  ],
  curl: [
    "Biceps",
    "Stand with palms forward and upper arms near your sides.",
    "Bend the elbows to raise the weights. Lower without swinging.",
  ],
  plank: [
    "Core & shoulders",
    "Rest your forearms on the mat with elbows under shoulders.",
    "Hold a straight line and breathe. Lower your knees to finish.",
  ],
  bird: [
    "Core & back",
    "Begin on hands and knees with a level back.",
    "Reach opposite arm and leg long. Return and switch sides.",
  ],
  walk: [
    "Cardio · Treadmill",
    "Attach the safety clip and begin at the lowest comfortable speed.",
    "Walk tall with relaxed arms. Slow to a stop before stepping off.",
  ],
  cycle: [
    "Cardio · Stationary bike",
    "Adjust the saddle for a slight knee bend at the bottom of the stroke.",
    "Pedal smoothly at easy resistance. Relax your shoulders.",
  ],
  mobility: [
    "Shoulder mobility",
    "Stand tall with arms hanging comfortably.",
    "Slowly roll your shoulders up, back and down. After a few rolls, relax your arms and march gently or rest. Repeat when comfortable.",
  ],
};
