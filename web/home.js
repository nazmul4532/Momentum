"use strict";
// Each exercise carries its own coaching cues, progression, camera and pose pair.
// The flag string encodes viewing angle, loading and dosing for compact authoring.
const pushupFamily =
  "shortwall wall incline tablepush shortknee kneepush lowincline push narrowknee narrowpush scapular pike".split(
    " ",
  );
function homeAtlas(catalog) {
  const first = (id) => poses[id][0],
    last = (id) => poses[id][1];
  const patch = (p, i, ...v) => [
    ...p.slice(0, i),
    ...v,
    ...p.slice(i + v.length),
  ];
  const arm = (p, ...v) => patch(p, 10, ...v);
  const legs = (p, ...v) => patch(p, 6, ...v);
  const both = (p, ...v) =>
    patch(arm(p, ...v), 18, ...[156 - v[0], v[1], 156 - v[2], v[3]]);
  const down = last("air"),
    face = first("hammer"),
    wide = first("sumo"),
    low = last("sumo"),
    stand = first("rdl"),
    bend = last("rdl"),
    base = first("bridge"),
    lift = last("bridge"),
    high = first("highplank"),
    table = first("rock");
  const ready = [...high, 54, 92, 26, 107, 114, 91, 114, 116];
  const march = [...stand, 69, 94, 69, 116, 76, 57, 80, 77];
  const step = [
    75, 21, 75, 37, 75, 69, 101, 70, 99, 96, 56, 49, 72, 64, 72, 94, 72, 116,
    92, 50, 105, 35,
  ];
  const long = [
    20, 105, 38, 107, 75, 108, 103, 110, 131, 114, 59, 114, 79, 115,
  ];
  const kneel = first("kneepush");
  const groups = [
    "Cardio",
    "Squat & lunge",
    "Hinge & glutes",
    "Core",
    "Push",
    "Pull",
    "Arms & shoulders",
    "Mobility",
  ];
  function add(id, name, group, muscles, flags, alt, a, b, start, move, check) {
    const equipment = flags.includes("2")
      ? "Dumbbells"
      : flags.includes("1")
        ? "Dumbbell"
        : flags.includes("w")
          ? "Wall"
          : "Bodyweight";
    catalog[id] = {
      name,
      pattern: groups[group],
      type: flags.includes("h") ? "hold" : "strength",
      level: flags.includes("a")
        ? "Advanced"
        : flags.includes("i")
          ? "Intermediate"
          : "Beginner",
      equipment,
      group: muscles + " · " + equipment,
      side: flags.includes("s"),
      view: flags.includes("f") ? "front" : "side",
      mat: flags.includes("u") ? "up" : flags.includes("d") ? "down" : "",
      toes: flags.includes("t"),
      alt,
      cue: check,
    };
    poses[id] = [a, b || a];
    cues[id] = [muscles, start, move];
  }
  add(
    "jumpjack",
    "Jumping jacks",
    0,
    "Full body & calves",
    "fi",
    "jack",
    face,
    [
      78, 28, 78, 45, 78, 76, 98, 95, 111, 116, 99, 27, 104, 8, 58, 95, 45, 116,
      57, 27, 52, 8,
    ],
    "Stand with feet close and arms relaxed. Clear space overhead.",
    "Hop your feet apart as your arms sweep overhead. Hop back to finish one rep.",
    "Land quietly with soft knees. Step one foot out at a time for less impact.",
  );
  add(
    "climber",
    "Mountain climbers",
    0,
    "Core & hip flexors",
    "idts",
    "marchup",
    ready,
    legs(ready, 104, 94, 79, 107),
    "Start in a high plank with shoulders over wrists.",
    "Draw one knee toward your chest, return it and alternate at a controlled pace.",
    "Keep hips steady. Slow down before your back starts to dip.",
  );
  add(
    "highknees",
    "High knees",
    0,
    "Hip flexors & calves",
    "is",
    "marchup",
    step,
    [
      75, 18, 75, 34, 75, 67, 72, 91, 72, 114, 92, 47, 105, 32, 102, 64, 99, 91,
      56, 46, 72, 61,
    ],
    "Stand tall with arms bent and feet under hips.",
    "Jog in place, lifting alternate knees and driving the opposite arm forward.",
    "Land softly. March instead if bouncing feels uncomfortable.",
  );
  add(
    "buttkicks",
    "Butt kicks",
    0,
    "Hamstrings & calves",
    "is",
    "legcurl",
    march,
    legs(first("marchup"), 68, 94, 46, 78),
    "Stand upright with enough room behind you.",
    "Jog lightly, bending one knee at a time to lift the heel toward your seat.",
    "Keep knees pointing down. A small heel lift is enough.",
  );
  add(
    "punches",
    "Alternating air punches",
    0,
    "Shoulders & arms",
    "s",
    "marchup",
    [...arm(stand, 87, 53, 88, 32), 67, 94, 63, 116, 85, 54, 86, 34],
    [...arm(stand, 92, 39, 112, 38), 67, 94, 63, 116, 85, 54, 86, 34],
    "Stand with knees soft and hands near your chin.",
    "Reach one fist forward at shoulder height and bring it back. Alternate hands.",
    "Use empty hands and stop before locking the elbow.",
  );
  add(
    "stepknee",
    "Side step to knee lift",
    0,
    "Glutes & hip flexors",
    "fs",
    "sidestep",
    first("sidestep"),
    [
      91, 21, 91, 38, 91, 71, 99, 94, 100, 116, 111, 52, 96, 44, 66, 76, 68,
      100, 69, 52, 83, 44,
    ],
    "Stand with a clear step of space to each side.",
    "Step right, bring your left knee up, then reverse the sequence.",
    "Pause for balance. Tap the toes down if needed.",
  );
  add(
    "sumoair",
    "Bodyweight sumo squat",
    1,
    "Inner thighs & glutes",
    "f",
    "air",
    wide,
    low,
    "Set feet wider than shoulders, toes turned slightly out.",
    "Bend hips and knees together and stand back up through your whole feet.",
    "Let knees follow toes and use a comfortable stance.",
  );
  add(
    "forward",
    "Forward lunge",
    1,
    "Quads & glutes",
    "is",
    "split",
    patch(
      first("reverse"),
      0,
      46,
      22,
      46,
      38,
      46,
      71,
      49,
      94,
      50,
      116,
      63,
      54,
      56,
      39,
      43,
      93,
      43,
      116,
      60,
      54,
      53,
      39,
    ),
    last("split"),
    "Start upright with enough room for a long step.",
    "Step forward onto a flat foot. Lower both knees and push back to standing.",
    "Use parallel tracks for balance. Keep your front heel down.",
  );
  add(
    "wallsit",
    "Wall sit",
    1,
    "Quads",
    "wh",
    "chair",
    [47, 39, 47, 55, 47, 89, 81, 89, 81, 116, 67, 73, 85, 86],
    null,
    "Lean your back against a wall with both feet a step out.",
    "Slide down a comfortable distance and hold. Push through your feet to rise.",
    "Keep shins nearly vertical and breathe freely. A shallow hold counts.",
  );
  add(
    "squatcalf",
    "Squat to calf raise",
    1,
    "Quads & calves",
    "i",
    "air",
    down,
    [70, 15, 70, 31, 70, 64, 71, 87, 70, 109, 89, 32, 108, 32],
    "Stand tall, feet hip-width apart. Start with a shallow squat.",
    "Rise from the squat, then lift both heels. Lower heels before the next squat.",
    "Stay over the balls of both feet and pause to regain balance.",
  );
  add(
    "singlebridge",
    "Single-leg glute bridge",
    2,
    "Glutes & hamstrings",
    "uis",
    "bridge",
    [...legs(base, 105, 99, 131, 91), 99, 85, 115, 116, 60, 112, 80, 114],
    [...legs(lift, 100, 74, 126, 59), 102, 78, 114, 116, 60, 112, 80, 114],
    "Lie on your back with one foot planted and the other leg reaching long.",
    "Press the planted foot down to raise your hips. Lower gently and repeat, then switch.",
    "Keep both hip bones level. Use two feet if your back arches.",
  );
  add(
    "bridgemarch",
    "Bridge march",
    2,
    "Glutes & core",
    "uis",
    "bridge",
    [...lift, 102, 73, 114, 116, 60, 112, 80, 114],
    [...legs(lift, 83, 59, 108, 60), 102, 73, 114, 116, 60, 112, 80, 114],
    "Raise your hips into a two-foot bridge.",
    "Float one foot off the mat, set it down and alternate legs.",
    "Keep your pelvis still and take small steps.",
  );
  add(
    "donkey",
    "Donkey kick",
    2,
    "Glutes",
    "ds",
    "legreach",
    [...table, ...table.slice(6)],
    [...legs(table, 32, 71, 30, 43), ...table.slice(6)],
    "Begin on hands and knees with a neutral neck.",
    "Keep one knee bent as you lift that thigh toward hip height. Lower and repeat on both sides.",
    "Keep your ribs tucked. Stop before the lower back arches.",
  );
  add(
    "goodmorning",
    "Bodyweight good morning",
    2,
    "Hamstrings & glutes",
    "",
    "hinge",
    arm(stand, 87, 51, 74, 33),
    arm(bend, 98, 71, 90, 53),
    "Stand tall with arms folded loosely across your chest.",
    "Soften the knees and send hips backward. Stand by pressing the floor away.",
    "Keep your head in line with your torso. Stop when the hamstrings feel taut.",
  );

  const up = [32, 79, 47, 91, 77, 108, 101, 86, 120, 116, 69, 87, 90, 84];
  const crunch = arm(base, 60, 103, 80, 101);
  const hollow = [25, 89, 40, 99, 75, 108, 101, 97, 129, 86, 61, 100, 80, 99];
  const tuck = [49, 62, 56, 78, 77, 106, 94, 77, 119, 90, 77, 79, 99, 78];
  const side = [
    126, 63, 110, 70, 79, 81, 50, 98, 20, 113, 110, 115, 134, 115, 50, 98, 20,
    113, 108, 48, 105, 26,
  ];
  const sideK = legs(side, 57, 113, 30, 113);
  add(
    "crunch",
    "Abdominal crunch",
    3,
    "Abs",
    "u",
    "slide",
    crunch,
    up,
    "Lie on your back, knees bent and hands reaching toward your thighs.",
    "Exhale to curl the shoulder blades off the mat, then lower slowly.",
    "Leave room under your chin. Keep your hips down.",
  );
  add(
    "reversecrunch",
    "Reverse crunch",
    3,
    "Abs",
    "iu",
    "toetap",
    first("toetap").slice(0, 14),
    [22, 104, 40, 105, 73, 95, 55, 70, 81, 59, 60, 112, 80, 114],
    "Lie on your back with knees over hips and arms alongside you.",
    "Tilt the pelvis to lift your tailbone slightly. Lower until hips settle back on the mat.",
    "Keep your neck relaxed. Avoid swinging the legs.",
  );
  add(
    "vup",
    "Abdominal V-up",
    3,
    "Abs & hip flexors",
    "au",
    "tuckup",
    long,
    [51, 58, 59, 75, 78, 106, 94, 80, 109, 52, 81, 69, 102, 60],
    "Lie on your back with legs long and arms at your sides.",
    "Lift torso and legs together, reaching toward your shins. Lower with control.",
    "Bend your knees or use a tuck-up if your back lifts on the descent.",
  );
  add(
    "tuckup",
    "Bent-knee tuck-up",
    3,
    "Abs & hip flexors",
    "iu",
    "crunch",
    hollow,
    tuck,
    "Balance just behind your sitting bones with knees bent, arms reaching ahead.",
    "Lean back as legs lengthen, then bring knees and chest closer together.",
    "Keep the chest open. Rest the heels between reps if needed.",
  );
  add(
    "hollow",
    "Hollow body hold",
    3,
    "Abs",
    "auh",
    "deadbug",
    hollow,
    null,
    "Lie down and gently press your lower back against the mat.",
    "Lift shoulders and legs just enough to hover, reaching your arms forward.",
    "Keep breathing. Raise or bend your legs if the lower back arches.",
  );
  add(
    "leglower",
    "Lying leg raises",
    3,
    "Abs & hip flexors",
    "iu",
    "toetap",
    legs(long, 79, 78, 82, 49),
    legs(long, 102, 97, 127, 84),
    "Lie on your back with both legs raised and knees soft.",
    "Lower both legs a short distance, then return them above the hips.",
    "Stop as soon as your lower back starts to lift. Bend knees to shorten the lever.",
  );
  add(
    "flutter",
    "Flutter kicks",
    3,
    "Abs & hip flexors",
    "ius",
    "toetap",
    [...legs(long, 103, 99, 129, 88), 104, 105, 131, 100, 59, 114, 79, 115],
    [...legs(long, 104, 105, 131, 100), 103, 99, 129, 88, 59, 114, 79, 115],
    "Lie on your back with arms down. Lift legs high enough to keep your back comfortable.",
    "Alternate short up-and-down kicks from the hips.",
    "Keep the movement small and stop before your back arches.",
  );
  add(
    "sideplank",
    "Side plank",
    3,
    "Obliques & shoulders",
    "ihs",
    "kneeside",
    side,
    null,
    "Lie on one side with your elbow under your shoulder and feet stacked or staggered.",
    "Push through the forearm and lift your hips into a straight line. Hold on both sides.",
    "Keep your chest facing forward and shoulder away from your ear.",
  );
  add(
    "kneeside",
    "Kneeling side plank",
    3,
    "Obliques & shoulders",
    "hs",
    "kneeplank",
    patch(sideK, 14, 57, 113, 30, 113),
    null,
    "Lie on your side with knees bent and elbow directly below your shoulder.",
    "Press through your forearm and bottom knee to lift the hips. Switch after the hold.",
    "Stack your hips and keep your neck long.",
  );
  add(
    "tapplank",
    "Plank shoulder taps",
    3,
    "Core & shoulders",
    "idts",
    "bear",
    ready,
    arm(ready, 96, 85, 113, 69),
    "Take a high plank and widen the feet slightly.",
    "Shift onto one hand. Tap the opposite shoulder and replace the hand, then alternate.",
    "Keep the hips facing the mat. Try from your knees if needed.",
  );
  add(
    "planklift",
    "Plank leg lift",
    3,
    "Core & glutes",
    "idts",
    "legreach",
    ready,
    legs(ready, 52, 81, 22, 87),
    "Start in a high plank with hands below shoulders.",
    "Lift one foot a little without moving your trunk. Lower it before changing sides.",
    "Keep toes pointing down and pelvis level.",
  );
  add(
    "bearsteps",
    "Bear hover knee taps",
    3,
    "Core & quads",
    "ids",
    "bear",
    [...first("bear"), ...first("bear").slice(6, 14)],
    legs([...first("bear"), ...first("bear").slice(6, 14)], 65, 114, 40, 107),
    "Start on all fours, tuck toes and float both knees just off the floor.",
    "Touch one knee lightly down, raise it and switch sides.",
    "Move only a few centimetres. Keep the back steady.",
  );
  add(
    "narrowpush",
    "Close-grip push-up",
    4,
    "Triceps & chest",
    "idt",
    "narrowknee",
    high,
    patch(last("push"), 10, 100, 101, 113, 116),
    "Set hands just inside shoulder width. Step back into a plank.",
    "Bend elbows close to your sides, lower the chest and press up.",
    "Use a comfortable hand spacing and keep the body aligned.",
  );
  add(
    "narrowknee",
    "Close-grip knee push-up",
    4,
    "Triceps & chest",
    "d",
    "wall",
    kneel,
    patch(last("kneepush"), 10, 103, 100, 115, 116),
    "Place hands just inside shoulder width and lower knees to the mat.",
    "Bend elbows back alongside your ribs, then straighten your arms.",
    "Keep a straight line from shoulders to knees.",
  );
  add(
    "pike",
    "Pike push-up",
    4,
    "Shoulders & triceps",
    "adt",
    "incline",
    [117, 66, 101, 61, 75, 37, 52, 72, 28, 107, 108, 88, 114, 116],
    [128, 96, 111, 87, 77, 56, 52, 81, 28, 107, 93, 100, 114, 116],
    "Start in a high plank. Walk feet forward, lifting hips into an inverted V.",
    "Bend your elbows to lower your head slightly forward between your hands. Press back up.",
    "Keep weight in hands and feet. Never rest your head on the floor.",
  );
  add(
    "scapular",
    "Scapular push-up",
    4,
    "Shoulder blades & core",
    "idt",
    "wall",
    high,
    [129, 64, 114, 73, 82, 80, 54, 93, 26, 107, 114, 94, 114, 116],
    "Start in a high plank with elbows straight.",
    "Let the shoulder blades glide toward each other slightly. Push the floor away to spread them again.",
    "Keep elbows straight and avoid sagging at the waist.",
  );
  add(
    "proney",
    "Prone Y raise",
    5,
    "Upper back & shoulders",
    "d",
    "proneW",
    [114, 105, 98, 106, 68, 108, 41, 111, 14, 113, 117, 111, 139, 114],
    [114, 105, 98, 106, 68, 108, 41, 111, 14, 113, 117, 98, 137, 90],
    "Lie face down with arms angled forward into a Y and thumbs up.",
    "Gently lift your hands and arms a little, then return them to the floor.",
    "Keep your forehead close to the mat and your ribs down.",
  );
  add(
    "wallslide",
    "Wall slide",
    7,
    "Shoulders & upper back",
    "w",
    "mobility",
    [82, 24, 82, 40, 82, 73, 87, 95, 83, 116, 107, 54, 116, 33],
    [82, 24, 82, 40, 82, 73, 87, 95, 83, 116, 103, 26, 116, 9],
    "Stand facing a wall with forearms lightly against it.",
    "Slide your hands upward within a comfortable range, then slide back down.",
    "Keep your ribs down and do not force your shoulders overhead.",
  );

  const rack = first("press"),
    over = last("press");
  const hang = (p) =>
    patch(
      arm(p, p[2] + 4, p[3] + 20, p[2] + 5, p[3] + 40),
      18,
      p[2] - 5,
      p[3] + 19,
      p[2] - 6,
      p[3] + 38,
    );
  const fwd = [...stand, 66, 94, 62, 116, 72, 58, 73, 77];
  const altpress = [
    78, 29, 78, 45, 78, 76, 90, 96, 91, 116, 109, 50, 109, 30, 66, 96, 65, 116,
    47, 50, 47, 30,
  ];
  const chairCurl = [54, 24, 54, 40, 54, 76, 86, 76, 86, 115, 56, 60, 62, 80];
  const lowrack = arm(down, 92, 73, 91, 54);
  add(
    "vraise",
    "Dumbbell V-raise",
    6,
    "Front & side deltoids",
    "2f",
    "front",
    face,
    both(face, 105, 38, 120, 38),
    "Use light dumbbells beside your thighs. Keep your thumbs pointing up as you lift.",
    "Raise your arms diagonally, halfway between forward and sideways. From above, they form a V. Stop at shoulder height, then lower slowly.",
    "Keep elbows soft, shoulders low and trunk still.",
  );
  add(
    "altcurl",
    "Alternating dumbbell curl",
    6,
    "Biceps",
    "2fs",
    "curl",
    face,
    arm(face, 96, 57, 100, 37),
    "Stand with palms facing forward and a weight in each hand.",
    "Curl one weight toward that shoulder. Lower completely and switch arms.",
    "Keep elbows near your ribs and wrists straight.",
  );
  add(
    "crosscurl",
    "Cross-body hammer curl",
    6,
    "Biceps & forearms",
    "2fs",
    "hammer",
    face,
    arm(face, 95, 57, 75, 42),
    "Hold weights by your sides with palms facing in.",
    "Bend one elbow to bring the weight toward your opposite collarbone. Lower and alternate.",
    "Keep your chest facing ahead and avoid twisting.",
  );
  add(
    "reversecurl",
    "Reverse dumbbell curl",
    6,
    "Forearms & biceps",
    "2",
    "curl",
    stand,
    arm(stand, 74, 58, 91, 45),
    "Hold very light weights with palms facing your thighs.",
    "Keep palms down as you bend your elbows, then lower with control.",
    "Keep wrists in line with forearms.",
  );
  add(
    "seatedcurl",
    "Seated dumbbell curl",
    6,
    "Biceps",
    "2",
    "curl",
    chairCurl,
    arm(chairCurl, 56, 60, 69, 43),
    "Sit upright near the edge of a stable chair. Let weights hang beside the seat.",
    "Turn palms forward and curl both weights toward your shoulders. Lower slowly.",
    "Keep feet flat and upper arms still.",
  );
  add(
    "concentration",
    "Concentration curl",
    6,
    "Biceps",
    "1s",
    "seatedcurl",
    [81, 38, 70, 50, 54, 76, 86, 76, 86, 115, 81, 69, 88, 91],
    [81, 38, 70, 50, 54, 76, 86, 76, 86, 115, 81, 69, 96, 53],
    "Sit on a sturdy chair, knees apart. Brace your upper arm against the inside of one thigh.",
    "Curl a light dumbbell toward your shoulder, then lower slowly. Switch arms after the set.",
    "Maintain a long spine and keep the elbow free of direct pressure.",
  );
  add(
    "lyingtri",
    "Lying dumbbell triceps extension",
    6,
    "Triceps",
    "2iu",
    "triceps",
    last("floor"),
    arm(last("floor"), 40, 83, 20, 82),
    "Lie on your back, knees bent. Hold light weights above your shoulders, palms facing in.",
    "Bend your elbows to bring the weights beside your head, then straighten your arms.",
    "Keep weights outside your head and upper arms steady.",
  );
  add(
    "overtri",
    "Overhead triceps extension",
    6,
    "Triceps",
    "1i",
    "triceps",
    over,
    arm(over, 70, 23, 50, 31),
    "Stand tall and secure one light dumbbell in both hands overhead.",
    "Bend your elbows to lower the weight behind your head. Extend back up.",
    "Keep ribs down. Choose kickbacks if overhead work feels awkward.",
  );
  add(
    "altpress",
    "Alternating shoulder press",
    4,
    "Shoulders & triceps",
    "2ifs",
    "press",
    altpress,
    arm(altpress, 96, 26, 97, 7),
    "Stand tall with a light weight at each shoulder and forearms vertical.",
    "Press one weight overhead. Return it to shoulder height and alternate.",
    "Keep your torso upright without leaning away.",
  );
  add(
    "neutralpress",
    "Neutral-grip shoulder press",
    4,
    "Shoulders & triceps",
    "2",
    "seatedpress",
    arm(rack, 90, 50, 92, 29),
    arm(over, 81, 27, 79, 6),
    "Hold weights in front of your shoulders with palms facing each other.",
    "Press upward in a comfortable path and lower to the starting position.",
    "Avoid leaning back or forcing the weights together.",
  );
  add(
    "onefloor",
    "Single-arm floor press",
    4,
    "Chest, triceps & core",
    "1ius",
    "floor",
    first("floor"),
    last("floor"),
    "Lie with knees bent and one weight above a bent elbow. Rest your free arm on the mat.",
    "Press the weight above your shoulder, then lower until the upper arm gently touches down. Switch sides.",
    "Keep both shoulders and hips grounded.",
  );
  add(
    "squeeze",
    "Dumbbell squeeze press",
    4,
    "Chest & triceps",
    "2iu",
    "floor",
    arm(base, 60, 112, 50, 93),
    arm(base, 45, 85, 48, 64),
    "Lie on your back with knees bent. Hold two light flat-sided weights together above your chest.",
    "Gently press the weights together as you extend the elbows. Lower toward the chest.",
    "Keep wrists stacked. Use a regular floor press if weights could slip.",
  );
  add(
    "shrugrow",
    "Wide-elbow dumbbell row",
    5,
    "Upper back & rear deltoids",
    "2if",
    "tworow",
    first("fly"),
    [
      78, 49, 78, 56, 78, 72, 92, 95, 88, 116, 111, 50, 109, 71, 64, 95, 68,
      116, 45, 50, 47, 71,
    ],
    "Hinge at the hips, knees soft and weights hanging below the shoulders.",
    "Row with elbows angled away from the torso. Lower the weights slowly.",
    "Keep your neck neutral and stop before shoulders shrug.",
  );
  add(
    "underrow",
    "Underhand bent-over row",
    5,
    "Lats & biceps",
    "2i",
    "row",
    first("tworow"),
    patch(last("tworow"), 10, 63, 59, 74, 76),
    "Hinge forward holding two weights, palms facing forward.",
    "Draw elbows close to your ribs and pull toward your waist. Return to a hang.",
    "Keep your back steady and avoid jerking the weights.",
  );
  add(
    "suitcase",
    "Dumbbell suitcase squat",
    1,
    "Quads & glutes",
    "2",
    "air",
    fwd,
    hang([...down, 74, 94, 65, 116, 82, 80, 86, 100]),
    "Hold two dumbbells by your sides with a comfortable stance.",
    "Bend hips and knees as weights travel outside your legs. Press through your feet to rise.",
    "Keep weights close and shoulders relaxed.",
  );
  add(
    "racksquat",
    "Dumbbell front squat",
    1,
    "Quads, glutes & core",
    "2i",
    "squat",
    rack,
    lowrack,
    "Rest two light weights at shoulder height with elbows pointing slightly forward.",
    "Sit down between your hips and stand smoothly, keeping weights at shoulder level.",
    "Keep heels grounded. Use a goblet squat if the rack position is tiring.",
  );
  add(
    "dbsplit",
    "Dumbbell split squat",
    1,
    "Quads & glutes",
    "2is",
    "split",
    hang(first("split")),
    hang(last("split")),
    "Take a staggered stance and hold weights at your sides.",
    "Lower straight down. Drive through the front foot to stand. Switch legs after the set.",
    "Stay balanced. Master the unweighted version first.",
  );
  add(
    "dbreverse",
    "Dumbbell reverse lunge",
    1,
    "Glutes & quads",
    "2is",
    "reverse",
    hang(first("reverse")),
    hang(last("reverse")),
    "Stand tall with weights hanging beside your thighs.",
    "Step back, bend both knees and press through your front foot to return. Alternate legs.",
    "Keep the weights quiet and leave space between your feet.",
  );
  add(
    "dblateral",
    "Goblet lateral lunge",
    1,
    "Inner thighs & glutes",
    "1ifs",
    "lateral",
    first("lateral"),
    last("lateral"),
    "Hold a light weight at your chest and start with feet hip-width apart.",
    "Step sideways and sit back into that hip, then push the floor away to return. Switch sides.",
    "Keep the other leg long and the working heel down.",
  );
  add(
    "dbcalf",
    "Dumbbell calf raise",
    2,
    "Calves",
    "2",
    "calf",
    stand,
    stand.map((v, i) => (i % 2 ? v - 7 : v)),
    "Stand on level ground with light weights at your sides.",
    "Lift both heels together, pause and lower under control.",
    "Stay balanced over your toes. Use the supported version if you wobble.",
  );
  add(
    "sumodead",
    "Dumbbell sumo deadlift",
    2,
    "Glutes & hamstrings",
    "1if",
    "hinge",
    both(low, 89, 77, 80, 96),
    both(wide, 89, 61, 80, 80),
    "Take a wide stance and hold one weight securely in both hands between your legs.",
    "Hinge and bend your knees to lower the weight. Drive through both feet to stand.",
    "Keep arms long and your spine neutral. The weight need not touch the floor.",
  );
  add(
    "singlerdl",
    "Single-leg dumbbell deadlift",
    2,
    "Hamstrings & glutes",
    "1as",
    "stagger",
    fwd,
    [
      112, 55, 95, 60, 62, 70, 71, 93, 67, 116, 95, 80, 95, 101, 36, 65, 12, 60,
      92, 79, 91, 99,
    ],
    "Stand on one leg, soft knee, with a light weight in the opposite hand.",
    "Hinge while reaching the free leg behind you. Press through the planted foot to stand. Switch sides.",
    "Keep hips square. Try a kickstand stance before loading.",
  );
  add(
    "suitmarch",
    "Dumbbell suitcase march",
    3,
    "Obliques & hips",
    "1ifs",
    "marchup",
    face,
    patch(face, 14, 58, 74, 59, 100),
    "Hold one light weight at your side. Stand tall and level.",
    "March slowly, lifting alternate knees. After equal reps per leg, repeat with the weight in the other hand.",
    "Avoid leaning toward the weight. Lower the knee if balance is difficult.",
  );
  add(
    "dbbug",
    "Dumbbell dead bug",
    3,
    "Abs & hip flexors",
    "1ius",
    "deadbug",
    arm(first("toetap"), 40, 85, 40, 64),
    arm(legs(first("toetap"), 104, 98, 129, 88), 40, 85, 40, 64),
    "Lie on your back, knees above hips. Hold one light weight firmly in both hands above the chest.",
    "Keep the weight still while you extend one leg, bring it back and alternate.",
    "Keep your back gently grounded. Use the unweighted version first.",
  );
  add(
    "shortwall",
    "Short-range wall push-up",
    4,
    "Chest & triceps",
    "w",
    "wall",
    [80, 20, 77, 36, 72, 70, 68, 94, 65, 116, 98, 37, 118, 38],
    [90, 23, 84, 39, 76, 72, 70, 95, 65, 116, 99, 52, 118, 38],
    "Face a solid wall, palms at shoulder height just wider than your shoulders. Keep your feet close enough to feel steady.",
    "Bend your elbows just a little. Move your chest a few centimetres toward the wall, then press gently away.",
    "Keep your body in one line and stay within a pain-free range. Move closer to make it lighter.",
  );
  add(
    "tablepush",
    "Tabletop push-up",
    4,
    "Chest & triceps",
    "d",
    "shortwall",
    [114, 66, 98, 71, 62, 72, 62, 112, 35, 112, 98, 93, 98, 116],
    [119, 90, 104, 93, 63, 76, 62, 112, 35, 112, 82, 96, 98, 116],
    "Start on hands and knees on a firm mat, with knees under hips and hands just wider than shoulders.",
    "Keep hips over the knees as you bend the elbows slightly. Lower the chest between your hands and press up.",
    "Keep your neck long. Use a wall if the kneeling position bothers you.",
  );
  add(
    "shortknee",
    "Short-range knee push-up",
    4,
    "Chest & triceps",
    "d",
    "tablepush",
    first("kneepush"),
    [135, 69, 119, 78, 90, 95, 63, 112, 33, 112, 103, 94, 115, 116],
    "Start on your knees with hands just wider than shoulders. Walk the hands forward until shoulders, hips and knees form one line.",
    "Lower your chest a short distance by bending your elbows. Press back up before your hips start to sag.",
    "Move your hips and shoulders together. Gradually explore a deeper bend only when comfortable.",
  );
  add(
    "lowincline",
    "Low-incline push-up",
    4,
    "Chest & triceps",
    "it",
    "incline",
    [121, 37, 106, 47, 78, 67, 52, 87, 26, 107, 111, 70, 115, 93],
    [136, 64, 119, 71, 87, 84, 57, 96, 26, 107, 96, 78, 115, 93],
    "Use a fixed, non-slip stair or low platform that supports your weight. Plant both palms firmly and step back to a plank.",
    "Bend your elbows toward your sides as your chest approaches the edge. Push the platform away.",
    "Do not use loose furniture. Switch to a higher counter if your torso dips.",
  );
  catalog.lowincline.equipment = "Fixed step";
  catalog.lowincline.group = "Chest & triceps · Fixed step";
  add(
    "dbforward",
    "Dumbbell forward lunge",
    1,
    "Quads & glutes",
    "2is",
    "forward",
    hang(first("forward")),
    hang(last("forward")),
    "Stand tall with a light dumbbell on each side and enough room to step forward.",
    "Plant the front foot, bend both knees and push back to the start. Alternate legs.",
    "Keep weights still and front heel down. Start without weights until you can balance confidently.",
  );
  add(
    "freecalf",
    "Standing calf raise",
    2,
    "Calves",
    "",
    "calf",
    first("dbcalf"),
    last("dbcalf"),
    "Stand on level ground with feet hip-width apart and arms relaxed.",
    "Rise slowly onto the balls of both feet. Pause and lower your heels with control.",
    "Keep weight spread across your toes. Hold a fixed support if you feel unsteady.",
  );
  add(
    "kickhinge",
    "Kickstand hip hinge",
    2,
    "Glutes & hamstrings",
    "s",
    "hinge",
    first("stagger"),
    last("stagger"),
    "Stand with most of your weight on one foot. Set the other toes a short step behind.",
    "Soften the front knee and push your hips back. Reach toward the front shin, stand tall and repeat on the other side.",
    "Keep the back toes lightly grounded and both hips facing forward.",
  );
  add(
    "singlehinge",
    "Single-leg hip hinge",
    2,
    "Glutes & hamstrings",
    "is",
    "kickhinge",
    first("singlerdl"),
    last("singlerdl"),
    "Stand on one leg with a soft knee. Begin beside a fixed support if needed.",
    "Tip forward from the hip as the free leg reaches behind. Keep the range small at first. Stand tall, then repeat on both sides.",
    "Keep both hips facing the floor. Set the free toes down for more stability.",
  );
  // Only group true load variations with compatible doses, never just muscle matches.
  for (const family of [
    ["air", "squat", "suitcase", "racksquat"],
    ["sumoair", "sumo"],
    ["forward", "dbforward"],
    ["reverse", "dbreverse"],
    ["lateral", "dblateral"],
    ["split", "dbsplit"],
    ["hinge", "rdl"],
    ["kickhinge", "stagger"],
    ["singlehinge", "singlerdl"],
    ["bridge", "weightedbridge"],
    ["freecalf", "dbcalf"],
    ["deadbug", "dbbug"],
  ])
    for (const id of family) catalog[id].family = family;
  for (const id of pushupFamily) catalog[id].family = pushupFamily;
  for (const id of ["scapular", "narrowknee"])
    catalog[id].level = "Intermediate";
  for (const id of ["concentration", "seatedcurl"])
    catalog[id].group += " + chair";
}
