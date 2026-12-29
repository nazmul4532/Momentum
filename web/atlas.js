"use strict";
// Motion atlas. The joint order is documented in guides.js. Front views use
// the shoulder and pelvis midpoints and separate coordinates for both limbs.
function buildAtlas(catalog) {
  // Tune the far-side limbs and support points for the larger guide plates.
  poses.floor[0] = [
    21, 105, 39, 105, 80, 107, 102, 85, 119, 115, 60, 113, 60, 91,
  ];
  poses.press[1] = [70, 29, 70, 45, 70, 76, 72, 96, 70, 116, 83, 28, 85, 8];
  poses.wall[1] = [106, 39, 94, 46, 77, 74, 62, 95, 48, 116, 99, 65, 118, 43];
  poses.mobility[1] = [70, 22, 70, 32, 70, 71, 71, 94, 70, 116, 67, 53, 69, 73];
  poses.row[1] = [106, 44, 91, 53, 59, 70, 76, 92, 67, 116, 70, 48, 72, 70];
  const categories = {
    "Squat & lunge": "squat chair air split reverse lateral sumo",
    "Hinge & glutes":
      "hinge rdl bridge stagger weightedbridge kickback legcurl sideleg calf",
    Push: "wall floor press push kneepush incline seatedpress triceps",
    Pull: "row tworow fly proneW",
    "Arms & shoulders": "curl hammer front lateralraise shrug",
    Core: "plank wallplank bird reach legreach slide highplank kneeplank deadbug toetap bear",
    Cardio: "walk cycle march marchup sidestep jack heel",
    Mobility: "mobility extend rock chestopen ankle",
  };
  const equipment = {
    Dumbbells:
      "floor press rdl curl stagger tworow fly hammer front lateralraise shrug seatedpress",
    Dumbbell: "squat row weightedbridge sumo triceps",
    Chair: "chair march extend ankle chestopen sideleg legcurl calf kickback",
    Wall: "wall wallplank",
    Counter: "incline",
    Bike: "cycle",
    Treadmill: "walk",
  };
  const groupFor = (map, id, fallback) =>
    Object.keys(map).find((k) => map[k].split(" ").includes(id)) || fallback;
  const intermediate =
    "push reverse split lateral stagger fly highplank bear deadbug sumo weightedbridge tworow triceps".split(
      " ",
    );
  const sides =
    "row bird slide extend reach legreach split reverse lateral kickback legcurl sideleg stagger deadbug toetap ankle".split(
      " ",
    );
  const face =
    "sumo lateral sideleg lateralraise shrug fly hammer seatedpress sidestep jack chestopen".split(
      " ",
    );
  function add(id, name, muscles, start, move, check, a, b, type = "strength") {
    catalog[id] = { name, type, cue: check };
    poses[id] = [a, b || a];
    cues[id] = [muscles, start, move];
  }
  const arms = [86, 55, 80, 39],
    free = [76, 57, 82, 76],
    lean = [99, 48, 85, 56, 54, 73, 69, 93, 66, 116];
  const both = [
    78, 20, 78, 37, 78, 70, 89, 94, 90, 116, 94, 57, 96, 76, 67, 94, 66, 116,
    62, 57, 60, 76,
  ];
  const apart = [
    78, 24, 78, 41, 78, 73, 96, 94, 105, 116, 96, 53, 84, 43, 60, 94, 51, 116,
    60, 53, 72, 43,
  ];
  const low = [
    76, 41, 76, 57, 74, 88, 101, 88, 105, 116, 94, 69, 81, 59, 47, 88, 43, 116,
    58, 69, 71, 59,
  ];
  const splitEnd = [
    82, 41, 80, 57, 76, 87, 104, 91, 103, 116, 96, 69, 90, 52, 69, 111, 47, 107,
    94, 70, 88, 54,
  ];
  const support = [
    70, 22, 70, 38, 70, 71, 71, 94, 70, 116, 89, 50, 106, 65, 72, 94, 77, 116,
    92, 50, 109, 65,
  ];
  const high = [129, 57, 114, 66, 82, 77, 54, 92, 26, 107, 114, 91, 114, 116];
  const seated = [54, 24, 54, 40, 54, 76, 86, 76, 86, 115];
  const tabletop = [
    22, 104, 40, 105, 77, 107, 77, 78, 105, 78, 60, 112, 80, 114, 77, 78, 105,
    78, 60, 112, 80, 114,
  ];
  add(
    "split",
    "Split squat",
    "Quads & glutes",
    "Take a staggered stance with your rear heel raised. Leave space between your feet sideways.",
    "Bend both knees, lowering straight down. Push through the front foot to rise without moving your feet.",
    "Keep the front heel planted. Shorten the range if balance wavers.",
    [
      81, 29, 81, 45, 80, 78, 98, 95, 103, 116, 97, 58, 91, 41, 64, 94, 47, 107,
      96, 58, 89, 42,
    ],
    splitEnd,
  );
  add(
    "reverse",
    "Reverse lunge",
    "Quads & glutes",
    "Start tall with feet hip-width apart and hands together.",
    "Step one foot back and bend both knees. Push through the front foot to return, then switch.",
    "Keep the front knee tracking over your toes. Do not drop onto the back knee.",
    [
      99, 22, 99, 38, 99, 71, 100, 94, 103, 116, 116, 54, 109, 39, 95, 93, 94,
      116, 113, 54, 107, 39,
    ],
    splitEnd,
  );
  add(
    "lateral",
    "Lateral lunge",
    "Inner thighs, glutes & quads",
    "Stand tall with your feet close to hip-width and hands in front of your chest.",
    "Step sideways, bend the stepping knee and send your hips back. Press through that foot to return.",
    "Keep the other leg long and both feet flat. Start with a small step.",
    [
      62, 22, 62, 38, 62, 70, 72, 94, 73, 116, 80, 50, 66, 39, 52, 94, 51, 116,
      44, 50, 58, 39,
    ],
    [
      93, 37, 90, 53, 86, 85, 112, 92, 116, 116, 109, 66, 94, 56, 62, 100, 43,
      116, 71, 66, 86, 56,
    ],
  );
  add(
    "sumo",
    "Wide goblet squat",
    "Glutes, quads & inner thighs",
    "Hold one dumbbell upright at chest height. Stand a little wider than shoulder width, toes angled out slightly.",
    "Sit between your hips and stand back up, keeping the weight near your chest.",
    "Keep knees in line with your feet. Use a comfortable stance.",
    apart,
    low,
  );
  add(
    "calf",
    "Supported calf raise",
    "Calves",
    "Stand tall behind a steady chair. Rest your fingertips on the back.",
    "Raise both heels, pause briefly on the balls of your feet, then lower slowly.",
    "Keep your ankles from rolling out and avoid bouncing.",
    support,
    [
      70, 14, 70, 30, 70, 63, 71, 86, 70, 108, 89, 46, 106, 65, 77, 86, 77, 108,
      94, 46, 109, 65,
    ],
  );
  add(
    "sideleg",
    "Supported side leg raise",
    "Outer hips & glutes",
    "Stand beside a steady chair with one hand resting on it.",
    "Lift the outside leg sideways a short distance. Lower smoothly. Turn around for the other side.",
    "Keep toes facing forward and your trunk upright.",
    [
      69, 22, 69, 38, 69, 70, 78, 94, 80, 116, 86, 57, 83, 76, 60, 94, 59, 116,
      38, 49, 26, 66,
    ],
    [
      69, 22, 69, 38, 69, 70, 91, 88, 107, 105, 86, 57, 83, 76, 60, 94, 59, 116,
      38, 49, 26, 66,
    ],
  );
  add(
    "kickback",
    "Standing hip extension",
    "Glutes",
    "Face a stable chair. Keep your supporting knee soft.",
    "Slide one leg back, then lift the toes a few centimetres off the floor. Return gently.",
    "Keep your pelvis still. Do not arch your back.",
    support,
    [
      74, 23, 73, 39, 69, 71, 56, 92, 43, 109, 89, 50, 106, 65, 72, 94, 77, 116,
      92, 50, 109, 65,
    ],
  );
  add(
    "legcurl",
    "Standing hamstring curl",
    "Hamstrings",
    "Hold a steady chair with both hands. Stand with the thighs parallel.",
    "Bend one knee to bring the heel behind you, then lower with control.",
    "Keep your knees close and thighs still.",
    support,
    [
      70, 22, 70, 38, 70, 71, 71, 94, 49, 89, 89, 50, 106, 65, 72, 94, 77, 116,
      92, 50, 109, 65,
    ],
  );
  add(
    "stagger",
    "Kickstand Romanian deadlift",
    "Hamstrings & glutes",
    "Hold light dumbbells at your sides. Set one foot a short step back with the heel up. Keep most of your weight on the front foot.",
    "Hinge from your hips, letting the weights travel close to the front leg. Press through the front foot to rise.",
    "Keep the back long and hips square. Practise an unloaded hinge first.",
    [...stand, ...free, 58, 92, 47, 108, 72, 57, 77, 76],
    [...lean, 84, 77, 81, 97, 52, 94, 46, 108, 80, 76, 76, 96],
  );
  add(
    "weightedbridge",
    "Dumbbell glute bridge",
    "Glutes & hamstrings",
    "Lie with knees bent. Hold a light dumbbell securely across the front of your hips, using a pad if needed.",
    "Push through both feet and raise the hips until shoulders, hips and knees line up. Lower under control.",
    "Hold the weight still with both hands. Stop before your back arches.",
    [22, 105, 40, 106, 76, 108, 99, 85, 115, 116, 55, 90, 75, 96],
    [22, 105, 40, 106, 73, 89, 102, 73, 114, 116, 52, 88, 71, 77],
  );
  add(
    "push",
    "Push-up",
    "Chest, triceps & core",
    "Start on your hands and toes. Place hands slightly wider than your shoulders.",
    "Lower your chest between your hands and push the floor away to rise.",
    "Keep your body in one line. Use a higher support if the hips sag.",
    high,
    [139, 88, 123, 93, 88, 98, 57, 103, 26, 108, 101, 94, 114, 116],
  );
  add(
    "kneepush",
    "Knee push-up",
    "Chest & triceps",
    "Start on hands and knees, walking your hands forward until knees, hips and shoulders line up.",
    "Bend your elbows to lower your chest, then push back up.",
    "Keep your hips in line with your torso instead of folding at the waist.",
    [131, 58, 115, 68, 88, 89, 63, 112, 33, 112, 115, 92, 115, 116],
    [139, 89, 123, 95, 91, 103, 61, 112, 31, 112, 102, 94, 115, 116],
  );
  add(
    "incline",
    "Counter push-up",
    "Chest & triceps",
    "Place your hands just outside shoulder width on a fixed, non-slip kitchen counter. Step back.",
    "Bend the elbows and move your chest toward the edge. Press back to straight arms.",
    "Use a fixed support, never a loose chair. Keep your hips aligned.",
    [110, 23, 96, 34, 73, 58, 51, 85, 32, 109, 109, 52, 122, 68],
    [120, 43, 104, 52, 75, 70, 50, 89, 27, 109, 88, 65, 119, 68],
  );
  add(
    "tworow",
    "Bent-over dumbbell row",
    "Upper back & biceps",
    "Stand with soft knees. Hinge at your hips and let two dumbbells hang beneath your shoulders.",
    "Pull both elbows toward your hips. Lower slowly until your arms are long.",
    "Keep your back steady and avoid shrugging. Choose the supported row if needed.",
    [...lean, 84, 77, 81, 97, 62, 94, 60, 116, 80, 76, 76, 96],
    [...lean, 64, 54, 73, 73, 62, 94, 60, 116, 61, 52, 68, 71],
  );
  add(
    "fly",
    "Bent-over reverse fly",
    "Rear shoulders & upper back",
    "With a very light dumbbell in each hand, hinge forward. Look down and let your arms hang.",
    "Raise both arms out to the sides with slightly bent elbows. Lower with control.",
    "Keep your neck long. Stop with your upper arms level with your torso.",
    [
      78, 49, 78, 56, 78, 72, 92, 95, 88, 116, 94, 76, 92, 95, 64, 95, 68, 116,
      62, 76, 64, 95,
    ],
    [
      78, 49, 78, 56, 78, 72, 92, 95, 88, 116, 111, 57, 132, 61, 64, 95, 68,
      116, 45, 57, 24, 61,
    ],
  );
  add(
    "proneW",
    "Prone W raise",
    "Upper back & rear shoulders",
    "Lie face down, forehead supported on a towel. Bend your elbows so your arms form a W.",
    "Draw the shoulder blades gently together to lift the arms slightly. Lower them slowly.",
    "Keep the chest and forehead supported. Use no weights.",
    [129, 105, 110, 106, 75, 106, 46, 110, 16, 113, 92, 113, 110, 114],
    [129, 105, 110, 106, 75, 106, 46, 110, 16, 113, 91, 99, 108, 98],
  );
  add(
    "triceps",
    "Dumbbell triceps kickback",
    "Triceps",
    "With light dumbbells, hinge slightly and draw both elbows beside the ribs. Bend the elbows.",
    "Keeping your upper arms still, straighten the elbows behind you, then bend them again.",
    "Keep your trunk steady. Avoid swinging the weights.",
    [...lean, 65, 65, 73, 84],
    [...lean, 65, 65, 45, 74],
  );
  add(
    "seatedpress",
    "Seated shoulder press",
    "Shoulders & triceps",
    "Sit tall on a stable chair, feet flat. Hold the weights above your elbows near shoulder height.",
    "Press overhead within a comfortable range. Return slowly to shoulder height.",
    "Keep ribs over hips. Avoid arching or leaning back.",
    [
      78, 29, 78, 47, 78, 80, 96, 89, 96, 116, 109, 53, 109, 32, 60, 89, 60,
      116, 47, 53, 47, 32,
    ],
    [
      78, 29, 78, 47, 78, 80, 96, 89, 96, 116, 96, 27, 96, 8, 60, 89, 60, 116,
      60, 27, 60, 8,
    ],
  );
  add(
    "lateralraise",
    "Dumbbell lateral raise",
    "Side deltoids",
    "Start tall with light weights by your sides and elbows softly bent.",
    "Raise your arms mostly out to the sides, just slightly forward. Stop at shoulder height or lower, then lower slowly.",
    "Keep the shoulders away from the ears. Use no momentum.",
    both,
    [
      78, 20, 78, 37, 78, 70, 89, 94, 90, 116, 111, 39, 132, 43, 67, 94, 66,
      116, 45, 39, 24, 43,
    ],
  );
  add(
    "front",
    "Dumbbell front raise",
    "Front deltoids",
    "With soft elbows, hold light dumbbells in front of your thighs.",
    "Lift both arms forward to shoulder height or lower, then lower slowly.",
    "Stay tall and avoid rocking back.",
    [...stand, 79, 57, 83, 76],
    [...stand, 91, 38, 112, 40],
  );
  add(
    "hammer",
    "Hammer curl",
    "Biceps & forearms",
    "Stand with a dumbbell in each hand, palms facing your thighs.",
    "Bend both elbows with thumbs pointing upward. Return the weights to your sides.",
    "Keep wrists straight and elbows near the ribs.",
    both,
    [
      78, 20, 78, 37, 78, 70, 89, 94, 90, 116, 96, 57, 98, 37, 67, 94, 66, 116,
      60, 57, 58, 37,
    ],
  );
  add(
    "shrug",
    "Dumbbell shrug",
    "Upper trapezius",
    "Stand holding a light weight at each side with arms long.",
    "Lift both shoulders straight up, pause, then lower slowly.",
    "Keep the head still and avoid rolling the shoulders.",
    both,
    [
      78, 20, 78, 30, 78, 70, 89, 94, 90, 116, 94, 50, 96, 69, 67, 94, 66, 116,
      62, 50, 60, 69,
    ],
  );

  add(
    "highplank",
    "High plank",
    "Core & shoulders",
    "Set wrists under shoulders. Step back onto your toes.",
    "Hold a straight line from head to heels. Lower your knees to finish.",
    "Keep breathing and press the floor away.",
    high,
    null,
    "hold",
  );
  add(
    "kneeplank",
    "Kneeling forearm plank",
    "Core & shoulders",
    "Rest on your forearms with elbows below shoulders. Support your lower body on your knees.",
    "Lift your hips into line with your shoulders and knees. Hold while breathing normally.",
    "Keep hips from sagging and your neck relaxed.",
    [131, 76, 113, 81, 82, 96, 55, 111, 25, 112, 113, 115, 138, 115],
    null,
    "hold",
  );
  add(
    "deadbug",
    "Dead bug",
    "Deep core",
    "Lie on your back with arms pointing up and knees bent over hips.",
    "Reach one arm overhead and extend the opposite leg. Return, then change sides.",
    "Keep your lower back steady. Stop short of the floor if your back begins to lift.",
    [
      31, 106, 49, 105, 85, 106, 85, 78, 114, 78, 49, 84, 49, 64, 85, 78, 114,
      78, 49, 84, 49, 64,
    ],
    [
      31, 106, 49, 105, 85, 106, 113, 98, 142, 94, 29, 97, 10, 94, 85, 78, 114,
      78, 49, 84, 49, 64,
    ],
  );
  add(
    "toetap",
    "Supine toe tap",
    "Core & hip flexors",
    "Lie on your back, knees over hips, shins parallel to the floor. Rest arms by your sides.",
    "Keeping one knee bent, lower that foot to lightly touch down. Return and alternate.",
    "Keep your pelvis still. Reduce the range if your back arches.",
    tabletop,
    [
      22, 104, 40, 105, 77, 107, 100, 87, 121, 108, 60, 112, 80, 114, 77, 78,
      105, 78, 60, 112, 80, 114,
    ],
  );
  add(
    "bear",
    "Bear hover",
    "Core, shoulders & quads",
    "Begin on all fours with toes tucked and hands below shoulders.",
    "Lift your knees just off the floor and hold. Set them back down gently.",
    "Keep hips level and your spine long.",
    [115, 64, 98, 70, 62, 70, 62, 105, 35, 105, 98, 92, 98, 115],
    null,
    "hold",
  );
  add(
    "marchup",
    "March in place",
    "Low-impact cardio",
    "Start tall, with clear floor space around you.",
    "Lift one knee as the opposite arm swings forward. Change sides in a steady rhythm.",
    "Keep steps quiet. Lower the knee height for an easier pace.",
    [
      75, 21, 75, 37, 75, 69, 101, 78, 98, 103, 56, 49, 72, 64, 72, 94, 72, 116,
      92, 50, 105, 35,
    ],
    [
      75, 21, 75, 37, 75, 69, 72, 94, 72, 116, 92, 50, 105, 35, 101, 78, 98,
      103, 56, 49, 72, 64,
    ],
    "cardio",
  );
  add(
    "sidestep",
    "Side step",
    "Low-impact cardio",
    "Stand with both knees soft. Allow a clear space to your side.",
    "Step to one side and bring the trailing foot in. Reverse direction.",
    "Face forward and avoid crossing your feet.",
    [
      55, 21, 55, 38, 55, 71, 64, 94, 65, 116, 72, 56, 67, 75, 46, 94, 45, 116,
      38, 56, 43, 75,
    ],
    [
      80, 25, 80, 42, 80, 75, 99, 94, 114, 116, 98, 60, 95, 79, 60, 94, 45, 116,
      62, 60, 65, 79,
    ],
    "cardio",
  );
  add(
    "jack",
    "Step jack",
    "Low-impact cardio",
    "Stand with feet under hips and arms relaxed.",
    "Step sideways as you raise your arms. Step back and lower them. Alternate sides.",
    "Keep one foot grounded. Only lift your arms as far as comfortable.",
    both,
    [
      86, 22, 86, 39, 86, 72, 107, 92, 124, 116, 113, 29, 126, 13, 73, 94, 66,
      116, 59, 29, 46, 13,
    ],
    "cardio",
  );
  add(
    "heel",
    "Alternating heel dig",
    "Low-impact cardio",
    "Stand upright with a little bend in both knees.",
    "Tap one heel forward, toes up, and draw your arms back. Return and switch sides.",
    "Take small steps and keep your weight on the supporting foot.",
    [...stand, 87, 48, 101, 34],
    [
      74, 25, 73, 41, 71, 74, 92, 94, 114, 116, 56, 53, 70, 68, 75, 94, 69, 116,
      57, 53, 72, 68,
    ],
    "cardio",
  );
  add(
    "rock",
    "Quadruped rock-back",
    "Hip mobility",
    "On all fours, place hands under shoulders and knees below hips.",
    "Slowly move your hips toward your heels. Return to all fours.",
    "Keep the spine neutral. Use a smaller range if your knees feel strained.",
    poses.bird[0],
    [99, 80, 83, 84, 47, 95, 62, 112, 35, 112, 99, 100, 114, 116],
  );
  add(
    "chestopen",
    "Seated chest opener",
    "Chest & upper back",
    "Sit tall with feet flat and arms relaxed by your sides.",
    "Open your arms low and wide and gently lift your chest. Hold while breathing evenly.",
    "Keep shoulders down and avoid forcing the arms back.",
    [
      78, 24, 78, 41, 78, 75, 96, 87, 96, 116, 109, 56, 125, 70, 60, 87, 60,
      116, 47, 56, 31, 70,
    ],
    null,
    "hold",
  );
  add(
    "ankle",
    "Seated ankle pumps",
    "Ankles & calves",
    "Sit tall and extend one leg with the heel lifted slightly.",
    "Point your foot gently, then draw your toes back toward your shin. Change legs after your reps.",
    "Move the ankle without swinging the thigh.",
    [
      ...seated.slice(0, 6),
      86,
      76,
      118,
      92,
      57,
      59,
      76,
      72,
      85,
      76,
      85,
      115,
      57,
      59,
      76,
      72,
    ],
    [
      ...seated.slice(0, 6),
      86,
      76,
      118,
      92,
      57,
      59,
      76,
      72,
      85,
      76,
      85,
      115,
      57,
      59,
      76,
      72,
    ],
  );

  const alternatives = {
    squat: "chair",
    air: "chair",
    sumo: "squat",
    split: "chair",
    reverse: "split",
    lateral: "sidestep",
    stagger: "rdl",
    rdl: "hinge",
    weightedbridge: "bridge",
    push: "kneepush",
    kneepush: "incline",
    incline: "wall",
    tworow: "row",
    fly: "proneW",
    press: "seatedpress",
    hammer: "curl",
    triceps: "wall",
    highplank: "kneeplank",
    bear: "kneeplank",
    plank: "kneeplank",
    kneeplank: "wallplank",
    deadbug: "toetap",
    toetap: "slide",
    bird: "reach",
    legreach: "kickback",
    jack: "sidestep",
    marchup: "march",
    heel: "march",
    walk: "marchup",
    cycle: "march",
  };
  for (const [id, c] of Object.entries(catalog)) {
    c.pattern = groupFor(categories, id, "Other");
    c.equipment = groupFor(equipment, id, "Bodyweight");
    c.level = intermediate.includes(id) ? "Intermediate" : "Beginner";
    c.side = sides.includes(id);
    c.view = face.includes(id) ? (id === "fly" ? "rear" : "front") : "side";
    c.alt = alternatives[id];
    if (id === "proneW") c.view = "top";
    c.group = cues[id][0].split(" · ")[0] + " · " + c.equipment;
    if (id === "row") c.group += " + support";
    if (id === "seatedpress") c.group += " + chair";
  }
}
