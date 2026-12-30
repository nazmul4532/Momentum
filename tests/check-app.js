/* Pure logic and wiring smoke test; run with node tests/check-app.js. */
const vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const handlers = {};
const elements = new Map(),
  storage = new Map();
const node = () => ({
  textContent: "",
  innerHTML: "",
  value: "",
  classList: { toggle() {}, add() {}, remove() {} },
  focus() {document.activeElement=this;},
  querySelector() { return null; },
  showModal() {},
  close() {},
});
const document = {
  querySelector(s) {
    if (!elements.has(s)) elements.set(s, node());
    return elements.get(s);
  },
  querySelectorAll() {
    return [];
  },
  addEventListener(event,fn) {handlers[event]=fn;},
};
const context = vm.createContext({
  document,
  localStorage: {
    getItem: (k) => storage.get(k),
    setItem: (k, v) => storage.set(k, v),
  },
  console,
  setTimeout() {},
  clearTimeout() {},
  confirm: () => true,
});
const run = (s) => vm.runInContext(s, context);
context.el = id => document.querySelector("#" + id);
context.window = { addEventListener() {} };
run(fs.readFileSync(path.join(__dirname, "../web/session.js"), "utf8"));
delete context.window;
for (const name of [
  "guides",
  "planner",
  "movements",
  "atlas",
  "home",
  "figure",
  "angles",
  "motion",
  "library",
  "weight",
  "checkins",
  "cats",
  "companion",
  "profile",
  "habits",
  "personal",
  "training",
  "help",
  "views",
  "editor",
  "coach-tools",
  "analytics",
  "coach",
  "replan",
  "schedule",
  "app",
])
  run(fs.readFileSync(path.join(__dirname, "../web/" + name + ".js"), "utf8"));
assert.match(document.querySelector("#content").innerHTML, /Workout routine/);
assert.equal(run('catSVG()'),fs.readFileSync(path.join(__dirname,"../web/buddy.svg"),"utf8").replaceAll("\r\n","\n").trim());
assert.equal(run('new Set(catPresets.map(c=>catSVG(c))).size'),4);
assert.equal(run('new Set(catPresets.map(c=>buddyTile(c))).size'),4);
assert.equal(run('buddyTile({cat:"private name", coat:"invalid"})'),run('buddyTile()'));
assert.doesNotMatch(run('buddyTile({scarf:"<script>"})'),/<script>|undefined/);
assert.equal(run('catPresets.every(({catStyle,...legacy})=>catLook(legacy).catStyle==="Headband" && catSVG(legacy).includes("M14 31Q60 19"))'),true);
assert.equal(run('catLook({cat:"Pip",coat:"Silver"}).catStyle'),"Detailed");
assert.equal(run('catLook({...catPresets[0],catStyle:"Detailed"}).catStyle'),"Detailed");
assert.doesNotMatch(run("journey()"), /Neko/);
run(`(()=>{
  const previous = state.profile.cat;
  for (const cat of [...catPresets.map(p => p.cat), "Kit <img> & Co"]) {
    state.profile.cat = cat;
    if (!renderToday().includes("Adjust with " + esc(cat)) ||
        !reportPreferences(normalizePersonal()).includes("What " + esc(cat) + " can see") ||
        !buddyPanel(normalizePersonal()).includes(esc(cat) + " · Personality"))
      throw Error("Companion name mismatch");
  }
  state.profile.cat = previous;
})()`);
assert.equal(run('cleanBuddyName("A\\u202eB\\u0000")'), "AB");
assert.equal(run('cleanBuddyName("12345678901234567🐈")'), "12345678901234567");
assert.equal(run('cleanBuddyName({})'), "");
assert.equal(run('cleanBuddyName("মিঠু 🐈")'), "মিঠু 🐈");
assert.equal(run('catLook().cat'),"Neko");
assert.equal(run('catLook({coat:"invalid"}).coat'),"Midnight");
assert.equal(run('savedCats(Array(20).fill(catPresets[0])).length'),8);
assert.doesNotMatch(run('catSVG({cat:"<script>",eyes:"<script>",fur:"<script>"})'),/<script>/);
assert.equal(run('normalizeState({version:1,days:{},profile:{cat:"Kiki",myCats:[catPresets[1]]}}).profile.myCats[0].cat'),"Leo");
const row = run("exerciseRow(item('floor'), 2)");
assert.match(row, /data-guide="floor"/);
assert.match(row, /data-kg="2"/);
assert.doesNotMatch(row, /Planned|How to do it/);
assert.doesNotMatch(run("exerciseRow(item('bird'), 3)"), /data-kg/);
assert.equal(run("defaultPlan('2026-12-28').length"), 7);
assert.equal(run("defaultPlan('2027-01-03').length"), 0);
assert.equal(run("defaultPlan('2026-12-31')[0].id"), "cycle");
assert.equal(
  run(
    "selected='2026-12-28';writeDay().plan[0].done=true;writeDay().extra=12;activeMinutes(getDay())",
  ),
  17,
);
assert.equal(run("completed(getDay())"), 1);
assert.match(run("renderToday()"), /id="extraMinutes"/);
assert.match(run("renderToday()"), /id="recovery"/);
assert.doesNotMatch(run("renderToday()"), /Movement goal|Daily goals/);
assert.equal(run("renderToday().includes('checkLink')"),run("selected===today()"));
assert.equal(
  run("persist();JSON.parse(localStorage.getItem(KEY)).days[selected].extra"),
  12,
);
assert.equal(run("offlineAnswer('Switch to cycling').plan[0].id"), "cycle");
assert.equal(run("offlineAnswer('I feel dizzy').plan.length"), 0);
assert.equal(run("offlineAnswer('Use bodyweight only').plan.length"), 5);
assert.throws(() =>
  run("normalizePlan([{id:'unknown',sets:1,reps:10,minutes:0}],true)"),
);
assert.throws(() =>
  run("normalizePlan([{id:'squat',sets:99,reps:10,minutes:0}],true)"),
);
assert.throws(() =>
  run("normalizePlan([item('walk',1,0,25),item('cycle',1,0,15)],true)"),
);
assert.equal(
  run(
    "normalizeState(JSON.parse(localStorage.getItem(KEY))).days[selected].extra",
  ),
  12,
);
handlers.input({target:{id:"note",value:"draft <test>"}});
const toggle={dataset:{act:"toggle",i:"0"}};
const event={target:{closest:selector=>selector==="[data-act]"?toggle:null}};
handlers.click(event);
assert.equal(document.activeElement,document.querySelector('[data-act="toggle"][data-i="0"]'));
assert.match(document.querySelector("#content").innerHTML,/draft &lt;test&gt;/);
handlers.click(event);
run("setDate('2026-12-29')");
assert.doesNotMatch(document.querySelector("#content").innerHTML,/draft &lt;test&gt;/);
run("setDate('2026-12-28')");
assert.match(document.querySelector("#content").innerHTML,/draft &lt;test&gt;/);
assert.doesNotMatch(run("JSON.stringify(state)"),/draft <test>/);
run("showCompletionNote()");
assert.match(document.querySelector("#session").innerHTML,/draft &lt;test&gt;/);
handlers.input({target:{id:"recapNote",value:"Updated in recap"}});
assert.equal(document.querySelector("#note").value,"Updated in recap");
assert.equal(run("noteDrafts.get(selected)"),"Updated in recap");
assert.doesNotMatch(run("JSON.stringify(state)"),/Updated in recap/);
run("noteDrafts.clear()");
console.log("PASS: workout note draft isolation, escaping and focus after checking an exercise");
run("navigate('history')");
run(`(()=>{
  const saved=state.days;
  try {
    state.days={};
    for(let i=0;i<55;i++){const k=shift(selected,-i);state.days[k]={...getDay(k),touched:true};}
    if((workoutDays().match(/history-row/g)||[]).length!==10 ||
       (workoutDays("",5).match(/history-row/g)||[]).length!==5)
      throw Error("Workout history paging");
  } finally {state.days=saved;}
})()`);
assert.match(document.querySelector("#content").innerHTML, /17 min/);
run("var ownerPC = false; navigate('today'); navigate('admin')");
assert.equal(run("view"), "today");
assert.equal(document.querySelector("#adminTab").hidden, true);
run("ownerPC = true; render()");
assert.equal(document.querySelector("#adminTab").hidden, false);
run("ownerPC = false");
run("navigate('settings')");
assert.match(
  document.querySelector("#content").innerHTML,
  /Export JSON backup/,
);
for(const t of ["Why do I need a rest day on Monday?", "How do I do push-ups?", "Plan my meals for next week", "I want to buy dumbbells", "Help me choose a hobby", "Is this workout too long?"])assert.equal(run("wantsWorkout("+JSON.stringify(t)+",true)"),false,t);
for(const t of ["Plan the next 5 days","I only have 15 minutes","Use bodyweight only","Give me a rest day","Make it easier","Can you create a workout for tomorrow?", "I only have 12 minutes today. Can we do easy cycling?"])assert.equal(run("wantsWorkout("+JSON.stringify(t)+")"),true,t);
assert.equal(run('coachText({role:"assistant",chat:true,text:"**Hello** <img>"})'),"<strong>Hello</strong> &lt;img&gt;");
assert.equal(run('lookupCard("Show me how to do wall push-ups").kind'),"guides");
assert.equal(run('companionGuides(["wall push-ups"])[0]'),"wall");
assert.equal(run('lookupCard("Which badge can I unlock next?").kind'),"badges");
assert.equal(run('lookupCard("Plan a camping trip")'),null);
assert.equal(run('lookupCard("Can I see what badges my sister earned?")'), null);
assert.equal(run('wantsWorkout("I want to change my workout preferences")'), false);
assert.match(run('localCardMessage({kind:"progress",facts:{last7days:{minutes:0},previous7days:{minutes:0}}}).text'),/same/);
assert.equal(run('toolContent({kind:"unknown",items:[]},0)'),"");
assert.match(run('toolContent({kind:"checklist",items:["<tag>"]},0)'),/&lt;tag&gt;/);
assert.match(run('toolContent({kind:"flashcards",items:["Test | <tag>"]},0)'),/&lt;tag&gt;/);
assert.doesNotMatch(run('JSON.stringify(companionFacts())'),/journal|note|password|weight|playlist/);
run('state.personal=normalizePersonal({enabled:true,tone:"Playful",notes:["short replies"],remind:"25:00",tracks:[{name:"<tag>",target:8,hits:{"2025-02-30":true}}]})');
assert.equal(run("coachPreferences().approvedMemories[0]"),"short replies");
assert.equal(run("state.personal.remind"),"");
assert.equal(run("Object.keys(state.personal.tracks[0].hits).length"),0);
assert.match(run("trackingPanel(state.personal)"),/&lt;tag&gt;/);
for (const hidden of [false,true]) {
  const markup=run("trackingPanel({...state.personal,hideWeight:"+hidden+"})");
  assert.equal(markup.includes('data-view="weight"'),!hidden);
  assert.match(markup,hidden ? /Journal[\s\S]*Habits/ : /Journal[\s\S]*Weigh-in[\s\S]*Habits/);
}
run(`(()=>{
  const entries={"2026-12-22":91,"2026-12-23":83,"2026-12-29":81,"2026-12-30":82,"2027-01-01":90};
  const rows=weightSeries(entries,7,"2026-12-30");
  if(rows.length!==2 || rows[0].average!==82 || rows[1].average!==81.5)
    throw Error("Rolling averages must use seven calendar days, ignoring gaps and future data");
  if (!weightSettings(false,{}).includes("Log first weight") ||
      !weightSettings(true,entries).includes('hidden data-view="weight"') ||
      !weightSettings(false,entries).includes("Open weight tracker"))
    throw Error("Profile must offer weight tracking after skipped setup");
  const chart=weightChart(weightSeries(entries,0,"2026-12-30"));
  if(/NaN|Infinity/.test(chart)||!chart.includes("left:12.5%"))throw Error("Uneven day spacing");
  if(!normalizePersonal({hideWeight:true}).hideWeight || normalizePersonal({hideWeight:true}).weightReports)
    throw Error("Independent tracker visibility");
})()`);
assert.equal(run('habitWeek("2027-01-01").join()'),"2026-12-28,2026-12-29,2026-12-30,2026-12-31,2027-01-01,2027-01-02,2027-01-03");
assert.equal(run('habitStats({hits:{"2026-12-31":true,"2027-01-01":true,"2027-01-04":true}},"2027-01-01").current'),2);
assert.match(run('habitRows(state.personal.tracks,habitWeek(today()),today())'),/&lt;tag&gt;/);
assert.match(run('habitRows(state.personal.tracks,habitWeek("2027-01-01"),"2027-01-01")'),/data-date="2027-01-02"[^>]*disabled/);
run("state.personal.enabled=false");
assert.equal(run("coachPreferences().approvedMemories"),undefined);
assert.equal(run("normalizeState(state).personal.tone"),"Playful");
for (const request of ["Put together my next three training days please.", "Draft a short routine for this evening without jumping.", "Could you please create my next four workouts?", "Plan my next 3 sessions", "Plan the next 3 days."]) {
  assert.equal(run("directPlanRequest("+JSON.stringify(request)+")"), true, request);
}
for (const request of ["What if I switched routines?", "Plan my meals for next week", "Draft a text about my workout", "Schedule a photo session", "Create a workout checklist", "Create a workout? No changes please."]) {
  assert.equal(run("directPlanRequest("+JSON.stringify(request)+")"), false, request);
}
run(`(()=>{
  const anchor = shift(today(), 28);
  const original = state.days;
  try {
    state.days = {};
    const eligible = Array.from({length: 15}, (_,i) => shift(anchor,i)).filter(k=>getDay(k).plan.length);
    state.days[eligible[0]]={plan:[{...item("wall"),done:true}]};
    state.days[eligible[2]]={plan:[],touched:true};
    for(const text of ["next three training days","next 3 workouts","next three training sessions"]) {
      if(requestedDates(text,anchor).join()!==[eligible[1],eligible[3],eligible[4]].join()) throw Error(text);
    }
    if(requestedDates("next 3 days",anchor).join()!==[anchor,shift(anchor,1),shift(anchor,2)].join())throw Error("calendar dates");
    if(requestedDates("next 22 workouts",anchor).length)throw Error("too many sessions");
  } finally {state.days=original;}
})()`);
const datesFor = text => Array.from(run("requestedDates("+JSON.stringify(text)+",'2026-12-29')") || []);
const newYear=["2026-12-30","2026-12-31","2027-01-01","2027-01-02","2027-01-03"];
for(const text of ["I don't want this for just today, I want it for Dec 30 Dec 31 Jan 1 Jan 2 and Jan 3.","Dec 30 through Jan 3","Dec 30, 31, Jan 1, 2 and 3","2026-12-30 to 2027-01-03","Wednesday to Sunday"])assert.deepEqual(datesFor(text),newYear);
assert.deepEqual(datesFor("Jan 1-3"),newYear.slice(2));
assert.deepEqual(datesFor("Dec 30 and Jan 3"),[newYear[0],newYear[4]]);
assert.deepEqual(datesFor("Feb 30 through Mar 3"),[]);
assert.deepEqual(datesFor("next 22 days"),[]);
assert.equal(run("protectPlan({plan:[{kg:'',completedSets:1}]})"),true);
console.log("PASS: cross-year schedules, specific dates, invalid ranges and partial set protection");
run("navigate('coach')");
assert.match(
  document.querySelector("#chatSource").textContent,
  /AI off/,
);
assert.equal(run(`coachUtilities().split('data-prompt="Show my progress"').length`),2);
assert.doesNotMatch(run("renderCoach()"),/Progress reports|coachContext|Details/);
for(const q of ["Explain the terms and conditions", "Can you read my journal?", "What data does AI receive?", "Where are my workouts saved?", "What are my chat limits?"])
  assert(run("helpReply("+JSON.stringify(q)+")"),q);
for(const q of ["What is my weight limit for lifting?", "Can you check my workout plan?", "What are the limits of a cactus?","What is momentum in physics?"])
  assert.equal(run("helpReply("+JSON.stringify(q)+")"),"");
assert.match(run("renderCoach()"),/data-prompt="Plan my week"/);
assert.match(run("renderCoach()"),/data-prompt="Show wall push-ups"/);
run("proposal=[item('walk',1,0,10)];schedule={version:requestVersion,anchor:selected};setBuddyAI(false)");
assert.equal(run("proposal.length"),1);
assert.equal(run("!!currentSchedule()"),true);
run("schedule=null");
run("proposal=[item('walk',1,0,10)];setDate('2026-12-29')");
assert.equal(run("proposal"), null);
console.log(
  "PASS: render smoke, dates, plan generation, logging, persistence, offline coach, guardrails, history, settings, date-scoped suggestions.",
);
async function checkSetup() {
  context.api = async () => ({
    json: async () => ({ connected: true, models: ["other", "gemma3:4b"] }),
  });
  await run("refreshModels(true)");
  assert.equal(run("state.profile.mode"), "ai");
  assert.equal(run("state.profile.model"), "gemma3:4b");
  assert.equal(run("state.days['2026-12-28'].extra"), 12);
  context.api = async () => ({
    json: async () => ({ connected: true, models: ["gemma3:4b", "qwen3.5:4b"] }),
  });
  await run("refreshModels(true)");
  assert.equal(run("state.profile.model"), "gemma3:4b", "keep a selected model");
  run("state.profile.model=''");
  await run("refreshModels()");
  assert.equal(run("state.profile.model"), "qwen3.5:4b");
  assert.equal(run("preferredModel(['other'],'missing')"),"other");
  assert.equal(run("preferredModel([])"),"");
  run("state.profile.mode='offline';persist()");
  await run("refreshModels()");
  assert.equal(run("state.profile.mode"), "offline");
  console.log(
    "PASS: local coach setup preserves logs and respects offline mode on refresh.",
  );
}
checkSetup().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

assert.equal(
  run(
    "Object.keys(catalog).every(id=>poses[id].length===2&&cues[id].length===3)",
  ),
  true,
);
assert.equal(
  run(
    "activeMinutes({extra:2,sessions:[{work:125000,rest:60000}],plan:[{minutes:15,done:true,logged:125000}]})",
  ),
  4,
);
assert.equal(run("Object.keys(catalog).length"), 120);
assert.equal(run("pushupFamily.length"), 12);
assert.equal(
  run("pushupFamily.filter(id=>catalog[id].level==='Beginner').length"),
  6,
);
assert.equal(
  run(
    "offlineAnswer('make my push-ups easier').plan.some(x=>x.id==='shortwall')",
  ),
  true,
);
assert.equal(
  run(
    "Object.values(catalog).filter(c=>c.family&&c.family!==pushupFamily&&c.equipment==='Bodyweight').length",
  ),
  12,
);
assert.ok(
  run(
    "Object.values(catalog).every(c=>!c.family||c.family.every(id=>catalog[id].family===c.family&&catalog[id].side===c.side&&catalog[id].type===c.type))",
  ),
);
assert.ok(
  run(
    "Object.keys(catalog).filter(canPlay).every(id=>[0,.25,.5,.75,1].every(t=>sampleMotion(id,t).every(Number.isFinite)))",
  ),
);
assert.ok(
  run(
    "Object.keys(catalog).every(id=>poses[id].every(p=>[14,18,22].includes(p.length)))",
  ),
);
assert.ok(
  run(
    "offlineAnswer('arm workout no equipment').plan.every(x=>catalog[x.id].equipment==='Bodyweight')",
  ),
);
run(`(()=>{
  if (angleKinds.size !== Object.keys(catalog).length) throw Error("Check second-view coverage");
  for (const id of Object.keys(catalog)) {
    const double = demoFrame(id, 350);
    const single = demoFrame(id, 350, "normal", false);
    if (!double.includes("<text") || !double.includes("268 132") || !single.includes("160 132") || pose(id,0).includes("268 132"))
      throw Error("Wrong diagram layout: " + id);
  }
  for (const id of Object.keys(catalog)) {
    const period = demoPeriod(id);
    if (demoGuide(id).includes("<select")) throw Error("Unexpected speed selector: " + id);
    if (!canPlay(id) || !(period > 0)) throw Error("Missing demo: " + id);
    const frames = new Set();
    for (let i = 0; i < 40; i++) {
      const frame = demoFrame(id, period*i/20, "normal");
      if (!frame.startsWith("<svg") || /NaN|undefined|Infinity/.test(frame))
        throw Error("Invalid animation: " + id);
      frames.add(frame);
    }
    if (frames.size < 6) throw Error("Static animation: " + id);
    if (catalog[id].type === "hold" && sampleMotion(id,0).join() !== sampleMotion(id,1).join())
      throw Error("Hold shifted: " + id);
  }
  for (const u of [0,0.25,0.5,0.75,1]) {
    const cycle=sampleMotion("cycle",u);
    if (Math.abs(Math.hypot(cycle[8]-82,cycle[9]-90)-16.5)>1e-5 ||
        Math.abs(cycle[16]+cycle[8]-164)>1e-5 || Math.abs(cycle[17]+cycle[9]-180)>1e-5)
      throw Error("Misaligned pedals");
    for (const id of ["push","wall","incline","pike","rock"]) {
      const frame=sampleMotion(id,u);
      if (frame[12]!==poses[id][0][12] || frame[13]!==poses[id][0][13])
        throw Error("Hand drift: "+id);
    }
  }
})()`);
assert.match(run("demoFrame('lateralraise', 500)"), /Out to sides/);
assert.match(run("demoFrame('vraise', 500)"), /Forward \+ out/);
assert.ok(run("demoPeriod('jumpjack') < demoPeriod('squat') && demoPeriod('squat') < demoPeriod('squat','slow')"));
console.log("PASS: full motion catalogue, fixed holds, pedal paths, hand placement and raise directions.");
assert.equal(run("new Set(Object.values(catalog).map(c=>c.pattern)).size"), 8);
assert.ok(
  run(
    "Object.entries(catalog).every(([id,c])=>c.level&&c.equipment&&c.view&&c.cue&&(!c.alt||catalog[c.alt])&&[0,1].every(i=>!(/NaN|undefined|Infinity/.test(pose(id,i)))&&pose(id,i).includes('<svg')))",
  ),
);
assert.equal(run("timeLabel({sessions:[{work:125000,rest:60000}]})"), "3:05");
for (const block of [
  "gentle",
  "foundation",
  "supported",
  "bodyweight",
  "mix",
  "bike",
  "walk",
  "stroll",
  "stability",
  "legday",
  "coreday",
  "armday",
  "freehand",
  "lightweights",
  "dumbbells",
  "standing",
  "mat",
  "lowimpact",
  "mobility",
  "rest",
]) {
  for (const n of [10, 15, 20, 25, 30])
    run(`normalizePlan(buildRoutine('${block}',${n}),true)`);
}
console.log("PASS: guide coverage, elapsed time and all planning blocks.");

run(`(()=>{
 const original = state;
 state=copy(defaults);
 for(let i=0;i<4;i++){
   const d=writeDay(shift(today(),-i));
   d.plan=[{...item('air'),done:true}];
 }
 state.weights={[today()]:72.3};state.profile.cat='Miso';
 state.days[today()].effort='hard';
 state.days[today()].note="private text";
 state=normalizeState(JSON.parse(JSON.stringify(state)));
 const check=(ok)=>{if(!ok)throw Error('Journal regression')};
 check(state.weights[today()]===72.3);
 check(state.profile.cat==='Miso');
 check(progressFor().awards.length===72);
 check(new Set(progressFor().awards.map(a=>a[1])).size===72);
 check(badgeShelf(progressFor()).split('class="badgeSeries"').length===13);
 const sampleDays={personal:{energy:{"2026-12-31":"High","2027-01-01":"Low"}},days:{
   "2027-01-01":{recovery:true,plan:[]}, "2027-01-02":{plan:[{done:true}]},
   "2027-01-03":{plan:[{done:false}]}, "2027-01-05":{recovery:true,plan:[]}
 }};
 check(dailyChain(sampleDays,"2027-01-02").active);
 const pendingDay=dailyChain(sampleDays,"2027-01-03");
 check(!pendingDay.active && pendingDay.current===3 && pendingDay.days.size===3);
 check(dailyChain(sampleDays,"2027-01-04").current===0);
 check(dailyChain(sampleDays,"2027-01-05").current===1 && dailyChain(sampleDays,"2027-01-05").best===3);
 check(dailyChain({days:{}}).current===0);
 const rolls=["2026-12-23","2026-12-24","2026-12-30","2027-01-05"];
 const openWeek=weekChain(rolls,"2027-01-11","Monday");
 check(openWeek.current===3 && openWeek.best===3 && !openWeek.recent.at(-1).done);
 const afterBreak=weekChain(rolls,"2027-01-18","Monday");
 check(afterBreak.current===0 && afterBreak.best===3);
 check(weekChain(["2027-01-02","2027-01-03"],"2027-01-03","Sunday").current===2);
 check(weekChain([],"2027-01-03","Sunday").current===0);
 check(progressFor().awards[8][3]===4);
 check(progressFor().awards[9][3]===4);
 check(progressFor(state,shift(today(),40)).awards[8][3]===4);
 check(progressFor().level===2&&progressFor().stage===1&&progressFor().xp===100);
 state.days[today()].plan[0].done=false;
 check(progressFor().xp===75);
 state.days[today()].plan[0].done=true;
 check(progressFor().xp===100);
 const future=writeDay(shift(today(),1));
 future.plan=[{...item('air'),done:true}];
 check(progressFor().xp===100);
 const memory=coachingMemory(today());
 check(memory.scaleBack&&memory.completedDays===4);
 check(!JSON.stringify(memory).includes('private text')&&!JSON.stringify(memory).includes('72.3'));
 check(movementGuide('air','slow').includes('Return slowly'));
 state=original;
})()`);
console.log(
  "PASS: level progression, no XP duplication, profile restore, private feedback, illustrated variations.",
);

assert.ok(
  run(
    "Object.keys(catalog).every(id=>!illustrations(id).includes('undefined'))",
  ),
);
run(`(()=>{
 const check=v=>{if(!v)throw Error("Guided session assertion failed")};
 check(previewSummary([],today()).includes("Rest day"));
 check(previewSummary([item("wall"),item("air")],today()).includes("2 exercises, starting with Wall push-up"));
 check(previewSummary([item("chair",1,10)],today()).includes("Chair squat"));
 const list=offlineAnswer("Give me a workout with only 50 seconds of jumping jacks and 15 push-ups.").plan;
 check(list.length===2&&exerciseSeconds(list[0])===50&&exerciseSeconds(list[1])===0&&list[1].reps===15);
 check(!exactRoutine("no jumping jacks and 15 push-ups"));
 check(exactRoutine("90 seconds of jumping jacks").plan===null);
 const saved=normalizeState({version:1,days:{[today()]:{plan:[{...list[0],part:12200},{id:"jumpjack",reps:10,sets:1}]}}}).days[today()];
 check(saved.plan[0].part===12200&&exerciseSeconds(saved.plan[1])===0);
 check(adjustRoutine([item('push',1,8)],{readyForMore:true})[0].reps===8);
 const easy={effort:'easy',plan:[{...item('push',1,8),done:true}]};
 const repeated=progressionHistory([['2026-12-12',easy],['2026-12-10',easy]]);
 check(adjustRoutine([item('push',1,8),item('chair',1,8)],{readyForMore:true,progression:repeated}).map(x=>x.reps).join()==='9,8');
 check(!progressionHistory([['2026-12-12',easy],['2026-12-10',easy]],'2026-12-29').push);
 check(adjustRoutine([{...item('push',1,8),kg:5}],{readyForMore:true,progression:repeated})[0].reps===8);
 check(!progressionHistory([['2026-12-12',{...easy,plan:[item('push',1,8)]}],['2026-12-10',easy]]).push);
 check(!progressionHistory([['2026-12-12',easy],['2026-12-10',{...easy,effort:'hard'}]]).push);
 check(adjustRoutine([item('jumpjack')],{scaleBack:true})[0].reps<50);
 check(feedbackPlan([item('squat')],{effort:"hard",preference:"Freehand only"},"").plan.every(x=>catalog[x.id].equipment==="Bodyweight"));
})()`);
console.log(
  "PASS: explicit lists, timed intervals, saved progress, prior rep logs and feedback.",
);
run(`(()=>{
 const check=(v,label)=>{if(!v)throw Error(label)};
 const p=profileOptions({quiet:true,gear:"Freehand only",cueLevel:0,musicLevel:140,restSeconds:35,theme:"unknown"});
 check(p.pawPower && profileOptions({pawPower:false}).pawPower===false,"Paw Power defaults on and respects opt-out");
 check(p.cueLevel===15&&p.musicLevel===100&&p.restSeconds===60&&p.theme==="System","profile normalization");
 const request=t=>requestedStyle(t,trainingStyle(p),exactRoutine(t));
 check(request("avoid dumbbells and jumping jacks").quiet&&request("avoid dumbbells").gear===p.gear,"negative request");
 check(request("12 dumbbell curls").gear==="Dumbbells"&&p.gear==="Freehand only","temporary exception");
 check(!request("Jumping jacks for 50 seconds").quiet&&p.quiet,"jump exception");
 check(exactRoutine("I only want jumping jacks for 50 seconds and 15 push-ups").plan.map(x=>x.reps).join()==="50,15","amounts after movement name");
 check(!permittedMove("jumpjack",p)&&!permittedMove("squat",p),"profile exclusion");
 for(const gear of gearOptions)for(const focus of focusOptions)for(const plan of [buildRoutine("dumbbells",15),buildRoutine("bike",25),buildRoutine("mat",10),[]]){
   const style={gear,focus,quiet:true};
   const result=normalizePlan(styleRoutine(plan,style,20),true);
   check(result.every(x=>permittedMove(x.id,style)),"style restrictions");
   check(!!result.length===!!plan.length,"rest day");
 }
 const saved=normalizeState({version:1,profile:{...p,setup:true},days:{}});
 check(saved.profile.setup&&saved.profile.gear===p.gear&&saved.profile.cueLevel===15,"profile restore");
})()`);
console.log(
  "PASS: account preferences, exception detection, explicit amounts, weekly plans and rest days.",
);
run(`(()=>{
 const old=state.profile.name;
 state.profile.name="O'Neil & <family>";
 const html=renderSettings();
 if(html.includes("<family>")||!html.includes("&lt;family&gt;"))throw Error("Profile encoding");
 if (!html.includes("Edit profile") || html.includes('id="profileName"') ||
     !["goals","buddy","reminders"].every(key=>profileCard().includes('data-personal="'+key+'"')))
   throw Error("Profile actions");
 state.profile.name=old;
})()`);
run(`(()=>{
 const p=profileOptions({setup:true,equipment:["Freehand","Dumbbells","Bike","Treadmill"],focuses:["Core","Arm workout","Leg day","More cycling","More walking"],quiet:true});
 const check=(v)=>{if(!v)throw Error("Profile multi-selection failed")};
 check(p.focuses.length===5&&p.equipment.length===4);
 check(!permittedMove("wall",p)&&!permittedMove("jumpjack",p)&&permittedMove("curl",p));
 const strength=[0,1,2].map(i=>styleRoutine(buildRoutine("foundation",20),p,20,i));
 check(strength[0].some(x=>x.id==="air")&&strength[1].some(x=>x.id==="dbbug")&&strength[2].some(x=>x.id==="curl"));
 const cardio=[0,1].map(i=>styleRoutine(buildRoutine("lowimpact",20),p,20,i)[0].id);
 check(cardio.join()==="walk,cycle");
 const old=profileOptions({setup:true,gear:"Freehand only",focus:"Core"});
 check(old.focuses.join()==="Core"&&old.equipment.join()==="Freehand");
 const saved=normalizeState({version:1,profile:p,days:{}});
 check(saved.profile.focuses.join()===p.focuses.join());
 check(!selectedStyle({...p,equipment:["Freehand"]}).focuses.includes("More cycling"));
})()`);
console.log(
  "PASS: multiple equipment choices, focus rotation and legacy profiles",
);
run(`(()=>{
 const check=(x)=>{if(!x)throw Error("Coach verification failed")};
 const old=state.days, k=today(), next=shift(k,1);
 state.days={[k]:{plan:[{...item("wall",2,6),done:true},{...item("chair",2,8),completedSets:1}]}};
 const fact=factualTurn("What exercises have I checked off today?");
 check(fact.text.includes("Wall push-up")&&fact.text.includes("8 reps"));
 check(factualTurn("And yesterday?",fact).text.includes("No workout logged"));
 check(!factualTurn("How many books are left today?",fact));
 check(!factualTurn("What exercises did my wife finish today?",fact));
 check(checkedReply("Your 4 kg dumbbells are perfect for starting rows.",k).includes("last few reps"));
 check(checkedReply("How did your 4 kg rows feel?",k)==="How did your 4 kg rows feel?");
 check(checkedReply("This bag is perfect for packing.",k,"How do I pack 4 kg of clothes?").includes("packing"));
 check(checkedReply("I updated your profile",k).includes("No changes"));
 check(checkedReply("You're done for the day",k).includes("Remaining"));
 check(checkedReply("You're done with the chair squats and glute bridges.",k,"What should I skip?").includes("skip the remaining"));
 check(checkedReply("I'd suggest doing just the wall push-ups.",k,"I'm wiped. What would you skip?").includes("skip the remaining"));
 check(contradictsLog("Wall push-ups are still pending.",k));
 check(!contradictsLog("Wall push-ups are logged.",k));
 check(!contradictsLog("Once you are done with chair squats, rest.",k));
 check(checkedReply("You did a great job naming your cactus.",k).includes("cactus"));
 verifyRequestedMoves("Wall push-ups without chair squats",[item("wall")]);
 let excluded=false;
 try{verifyRequestedMoves("Wall push-ups without chair squats",[item("wall"),item("chair")])}catch{excluded=true}
 check(excluded);
 let caught=false;
 try{verifyRequestedMoves("Add wall push-ups and chair squats",[item("wall")])}catch{caught=true}
 check(caught);
 const rows=[{date:next,plan:[item("air")]}],style=profileOptions({equipment:["Freehand"],setup:true});
 check(verifySchedule([k,next],rows,style));
 check(!verifySchedule([next,next],rows,style));
 check(!verifySchedule([next],[{...rows[0],date:k}],style));
 check(!verifySchedule([next],[],style));
 state.days[next]={plan:[],touched:true};
 check(!verifySchedule([next],rows,style));
 state.days=old;
 for(let i=0;i<51;i++)recordCoachRequest(1000,{ok:true,text:"private"});
 recordCoachRequest(500,null);
 check(coachSamples.length===50&&!coachSamples.at(-1).ok&&qualityPanel().includes("1.00 s"));
 check(!JSON.stringify(coachSamples).includes("private"));
})()`);
console.log("PASS: grounded follow-ups, suggestion checks, date integrity and private diagnostics");
run(`(()=>{
 const old=state,end=today(),prev=shift(end,-1),early=shift(end,-400);
 const sample=(reps,done)=>({extra:0,plan:[{...item("wall",1,reps),done}],sessions:[{work:120000}]});
 state={days:{[early]:sample(5,true),[prev]:sample(10,false),[end]:sample(8,true),[shift(end,1)]:sample(12,true)},weights:{[early]:84,[prev]:82,[end]:81},personal:normalizePersonal({energy:{[end]:"High"},tracks:[{name:"<script>",hits:{[prev]:true,[end]:true}}]})};
 const check=(test,name)=>{if(!test)throw Error("Reports: "+name)};
 const report=(q,last)=>reportIntent(q,last);
 const view=r=>renderReport(r.report);
 const snapshot=JSON.stringify(state);
 const training=report("Show my lifetime workout history");
 for (const goal of ["My main goal is to slim down and feel stronger physically",
   "I wanna get stronger", "I want to improve my workout consistency",
   "I’m trying to lose weight and build stronger muscles",
   "Getting stronger and improving my energy this year",
   "I want to beat my personal best at push-ups"]) {
   check(!report(goal, {role:"assistant",text:"What are your goals?"}) &&
     !report(goal,training) && !reportIntent(goal,null,"exercise"),"goal as conversation");
 }
 check(!report("Could you help me choose my first workout?"),"first workout advice");
 check(report("When was my first workout?")?.report.kinds.includes("training"),"first workout history");
 check(report("Am I getting stronger?")?.report.kinds.includes("exercise"),"strength comparison");
 check(report("Have I gotten stronger since last month?")?.report.kinds.includes("exercise"),"strength range");
 check(view(training).includes("2 completed workouts · 6 active min"),"lifetime");
 check(view(report("And the last 7 days?",training)).includes("1 completed workout"),"range");
 check(view(report("My wall push-up records")).includes("Best 8"),"personal record");
 check(report("I want to see my weight history")?.report.kinds.includes("weight"),"explicit history");
 check(view(report("How has my weight changed?")).includes("Off in"),"weight opt in");
 check(view(report("Show my habits")).includes("&lt;script&gt;")&&view(report("Show my habits")).includes("Best streak 2"),"escape and streak");
 check(view(report("Show my energy history")).includes("1 workout days"),"energy");
 check(!report("Could you name my cactus?")&&!report("How many chair squats does that leave?"),"unrelated");
 check(!report("Show my wife's weight history")?.report,"family isolation");
 check(reportPeriod("last month","2024-03-31").join()==="2024-02-01,2024-02-29","leap month");
 check(reportPeriod("last year","2024-02-29").join()==="2023-01-01,2023-12-31","past year");
 check(!reportPeriod("2026-02-31"),"invalid");
 check(snapshot===JSON.stringify(state),"read only");
 state.personal.weightReports=true;
 check(view(report("Show my weight history")).includes("-3.0 kg"),"change");
 check(view(report("Show my weight and habits over the past six months")).includes("-1.0 kg"),"combined");
 state.personal.history=false;
 check(!view(report("My exercise records")).includes("Best 8"),"privacy");
 state=old;
})()`);
console.log("PASS: history, permission gates, dates, multi-report follow-ups and escaped charts");
run(`(()=>{
 const day="2026-12-27",keys=(p,d)=>pendingReminders(p,day,d).map(([k])=>k).join();
 const p=normalizePersonal({remind:"18:00",topics:["check","training","habit","recap","other"],tracks:[{name:"Read",hits:{}}]});
 if(p.chatContext||p.privacyReviewed||p.weightReports)throw Error("Unexpected disclosure by default");
 const d={plan:[item("wall",1,6)]};
 if(keys(p,d)!=="check,training,habit,recap")throw Error("Missing daily reminders");
 p.energy[day]="High";d.plan[0].done=true;p.tracks[0].hits[day]=true;
 if(keys(p,d)!=="recap")throw Error("Reminder for completed task");
 p.history=false;
 if(keys(p,d))throw Error("Report access ignored");
 if(keys(normalizePersonal({remind:"18:00"}),d)!=="check")throw Error("Legacy reminder changed");
 if(normalizePersonal({privacyReviewed:true,chatContext:true}).chatContext!==true)throw Error("Opt-in not restored");
})()`);
console.log("PASS: privacy defaults, legacy check-ins, reminder topics and Sunday recap");

run(`(()=>{
  const original=state, previousDate=selected;
  state=copy(defaults); selected=today(); state.personal=normalizePersonal();
  const check=(ok)=>{if(!ok)throw Error('Dumbbell advice regression')};
  const now=today(), date=shift(now,-2), lift=item('floor');
  for(const msg of ['I have 2.5, 5 and 7.5 kg dumbbells','My dumbells are 2.5kg, 5kg & 7.5kg','I own 2.5 kg dumbbells and 5 kg and 7.5kg dumbbells'])check(dumbbellTurn(msg).inventory.join()==='2.5,5,7.5');
  check(dumbbellTurn('I have 2 x 5kg dumbbells').inventory.join()==='5');
  check(!dumbbellTurn('I have 2-10kg dumbbells').inventory.length);
  check(!dumbbellTurn('I have 25 lb dumbbells').inventory.length);
  check(!dumbbellTurn('Plan a workout, I have 5kg dumbbells'));
  check(!dumbbellSizes('2, -5') && !dumbbellSizes('abc') && !dumbbellSizes([201]));
  state.profile.dumbbellKg=[2.5,5,7.5];state.days[now]={plan:[lift]};
  const old={...lift,kg:5,done:false};state.days[date]={plan:[old]};
  check(!loadAdvice(lift,now));old.done=true;check(loadAdvice(lift,now).kg===5);
  check(!loadAdvice(item('row'),now));check(!loadAdvice(lift,now,[6,10]));
  check(loadAdvice({...lift,reps:12},now).kg===2.5);
  state.days[date].effort='hard';check(loadAdvice(lift,now).kg===2.5);
  check(dumbbellTurn('What weight should I use today?').text.includes('2.5 kg each'));
  check(!loadAdvice(lift,shift(now,29)));check(lift.kg==='');
  state.personal.history=false;check(!loadAdvice(lift,now));
  check(!availableLoads({equipment:['Freehand']}).length);
  state=original; selected=previousDate;
})()`);
console.log("PASS: inventory review, available sizes, hard sessions, history and unconfirmed loads");

const intentCases = {
  "chat": [
    "I feel low on energy today",
    "My energy has changed since last week",
    "My muscles feel tight after my last workout",
    "Last week I missed a workout and feel guilty",
    "I struggle with consistency",
    "I want to track my weight",
    "How often should I weigh myself?",
    "How many calories did I burn last week?",
    "My habits are a mess",
    "How can I build consistency?",
    "I broke my streak today",
    "What about last week?",
    "I love my vinyl records",
    "I finished my workout last week",
    "How much energy does my PC use?",
    "How many sessions are left in my therapy course?",
    "Show me my current workout",
    "Can you show me how to track my weight?",
    "What are good habits for my first week?",
    "I want to try squats",
    "I need energy for my workout",
    "How do I know my workouts are working?",
    "plan my training for an interview",
    "How much weight should I use for rows?",
    "I can't keep up with my workouts this week",
    "I'm worried about my weight gain this year",
    "what's left in my morning routine",
    "Did I do the right thing by skipping my workout?",
    "My left knee hurts after squats",
    "How do I do a left side plank?",
    "What is a set in tennis?",
    "I did my best today",
    "my new workout routine",
    "am I getting stronger or do I need to train harder?",
    "today I feel great",
    "no more reports please",
    "Can we talk about my weight?",
    "could you help me choose a workout for this week",
    "What about energy drinks?",
    "why did my weight change this week?",
    "i don't want to track my weight",
    "How much energy do I need for training today?",
    "my energy today is low",
    "i am training for a 5k next week",
    "My main goal is to slim down and feel stronger physically",
    "How many hours should I sleep after a workout?",
    "No changes please, what if I use dumbbells?",
    "Don't show my training history",
    "I feel like my energy is dropping this month",
    "Tell me how to improve my workout consistency",
    "I need workout ideas",
    "Show me how to build stronger muscles",
    "What's a good habit before my workout?",
    "How much does my cat weigh?",
    "How do I check off a finished workout?",
    "I have no energy today",
    "show me my plans for next week",
    "What do you do for fun?",
    "Can you give my cactus a name?",
    "How much does my backpack weigh?",
    "Can you explain what left means in a workout?"
  ],
  "ask": [
    "My weight",
    "My workouts last week",
    "I have 15 minutes",
    "Make it easier",
    "what about my energy?",
    "my energy",
    "my habits",
    "rest day",
    "make it shorter",
    "freehand only"
  ],
  "report": [
    "How much do I weigh?",
    "Show my weight history",
    "can you show me my last 7 days?",
    "How many workouts did I complete last month?",
    "show my progress over time",
    "Which muscles have I neglected?",
    "Show my workout history",
    "My personal best",
    "How consistent have I been this month?",
    "When did I last do pushups?",
    "how are my habits going?",
    "How am I doing this week?",
    "how's my progress?",
    "show me my last workout",
    "i want to know my weight",
    "what is my streak?",
    "Am I getting stronger?",
    "What was my weight last month?",
    "Can I see my weight history?",
    "show my streak"
  ],
  "log": [
    "How many sets are left today?",
    "did i do all my sets today?",
    "Did I finish my workout today?"
  ],
  "card": [
    "Show my training progress",
    "show me how to do a plank",
    "Which badge can I unlock next?"
  ],
  "plan": [
    "Create my next three workouts",
    "Plan my next 3 sessions",
    "Build a 20 minute cardio workout"
  ]
};
for (const [expected,questions] of Object.entries(intentCases)) {
  for (const question of questions) {
    context.testQuestion = question;
    const actual=run(`(()=>{
      const q=testQuestion;
      if(ambiguousRequest(q,null,false))return "ask";
      if(reportIntent(q)?.report)return "report";
      if(factualTurn(q))return "log";
      if(lookupCard(q))return "card";
      if(directPlanRequest(q)||wantsWorkout(q))return "plan";
      return "chat";
    })()`);
    assert.equal(actual,expected,question);
  }
}
console.log("PASS: "+Object.values(intentCases).flat().length+" conversation routing cases");

run(`(()=>{
  const last={report:{kinds:["training"],range:["",today()],ids:[]}};
  for (const q of ["And I feel tired this week","What about my energy drinks?", "This week I missed my workouts","How about tips for better habits?"]) {
    if (reportIntent(q,last) || reportIntent(q,last,"training")) throw Error("Topic switch: "+q);
  }
  if (!reportIntent("And my habits?",last)?.report) throw Error("Report follow-up");
  for(const kind of ["workout","weight"]){
    const last=clarifyIntent("original",kind);
    for(const reply of ["sure","yes please","go ahead!"])
      if(ambiguousRequest(reply,last,false)?.clarification?.text!=="original") throw Error("Lost choice");
  }
  if (ambiguousRequest("15 minutes",{suggested:true,text:"How long do you have?"},false)) throw Error("Answered question");
  if (ambiguousRequest("Make it easier",null,true)) throw Error("Existing preview");
})()`);

assert.deepEqual(datesFor("Plan my week starting Wednesday"),newYear);
assert.deepEqual(datesFor("Plan my week"),["2026-12-29", ...newYear]);
assert.equal(datesFor("Plan the rest of this week").length,6);
assert.equal(datesFor("Plan next week")[0],"2027-01-04");
run(`(()=>{
  const old=state;
  state=copy(defaults);
  for(const start of ["Sunday","Monday"]){
    state.personal=normalizePersonal({weekStart:start});
    const keys=weekKeys(shift(today(),14));
    if(parseDate(keys[0]).getDay()!==(start==="Sunday"?0:1))throw Error("Week start");
    for(let i=0;i<7;i++){
      const dates=remainingWeek(keys[i]);
      if(dates.join()!==keys.slice(i).join())throw Error("Wrong boundary");
      for(let mask=0;mask<128;mask++){
        state.days={};
        keys.forEach((k,j)=>{if(mask&(1<<j))state.days[k]={touched:true,plan:[]};});
        const slots=scheduleSlots(dates,3);
        if(slots.map(s=>s.date).join()!==dates.filter(k=>!state.days[k]).join())throw Error("Protected day");
        const lifts=slots.filter(s=>s.kind==="strength");
        if(lifts.length>3||lifts.some((l,n)=>lifts[n+1]?.date===shift(l.date,1)))throw Error("Recovery");
      }
    }
    state.days={[keys[0]]:{plan:[{...item("wall"),done:true}]}};
    if(scheduleSlots(keys.slice(2),1).some(s=>s.kind==="strength"))throw Error("Weekly target exceeded");
    if(requestedDates("Plan my week",keys[6]).join()!==keys[6])throw Error("Last day");
    if(requestedDates("Wednesday to Friday",keys[0]).some((d,i)=>parseDate(d).getDay()!==i+3))throw Error("Weekday");
  }
  state=old;
})()`);
console.log("PASS: both week starts, all remaining lengths and 128 protected-day combinations");

// Exercise the real timer with a controlled clock, including checkpoint, pause,
// rest and resuming a rep-based exercise without waiting for wall time.
{
  const day = {extra:0, plan:[{id:"walk",minutes:5,done:false}],sessions:[]};
  let now = 1000, saves = 0;
  const testDoc = {addEventListener(){}};
  const controls = new Map();
  const ctx = vm.createContext({
    el: id => {if (!controls.has(id)) controls.set(id,node());return controls.get(id)},
    document:testDoc,window:{addEventListener(){}},Date:{now:()=>now},
    getDay:()=>day, workoutAudio:{cancel(){},unlock(){},preview(){}}, persist:()=>saves++,
  });
  const tick = code => vm.runInContext(code,ctx);
  tick(fs.readFileSync(path.join(__dirname,"../web/session.js"),"utf8"));
  tick('stage="move"; index=0; record={work:0,rest:0}; getDay().sessions.push(record); intervalStart=Date.now();limit=remaining=300000;');
  now+=65000;tick("updateClock()");
  assert.equal(saves,1);
  assert.equal(day.plan[0].part,65000);
  assert.equal(tick("savedStep(getDay()).elapsed"),65000);
  assert.equal(tick("savedStep({...getDay(),plan:[{id:'other'}]})"),null);
  now+=10000;tick("commitTime()");
  now+=120000;tick("updateClock()");
  assert.equal(day.sessions[0].work,75000);
  tick('stage="rest";stepTime=0;limit=remaining=60000;intervalStart=Date.now()');
  now+=11000;tick("updateClock();commitTime()");
  assert.equal(controls.get("totalElapsed").textContent,"01:15");
  assert.equal(tick("savedStep(getDay()).stage"),"rest");
  assert.equal(tick("savedStep(getDay()).elapsed"),11000);
  tick("extendRest();extendRest()");
  assert.equal(tick("remaining"),69000);
  assert.equal(tick("intervalStart"),0);
  assert.equal(tick("savedStep(getDay()).restMs"),80000);
  assert.equal(controls.get("timeBar").max,80000);
  assert.equal(day.sessions[0].rest,11000);
  day.plan[0].done=true;
  day.plan.push({id:"air",minutes:0,done:false});
  tick('stage="move";index=1;limit=0;intervalStart=Date.now()');
  now+=46000;tick("commitTime();commitTime()");
  assert.equal(day.sessions[0].rest,11000);
  assert.equal(day.sessions[0].work,121000);
  assert.equal(run("activeMinutes("+JSON.stringify(day)+")"),2);
  const log=run("activityLog("+JSON.stringify(day)+")");
  assert.match(log,/2:01/);
  assert.match(log,/0:11/);
  day.extra=5;
  assert.equal(run("activeMinutes("+JSON.stringify(day)+")"),7);
  const cues=[];
  ctx.workoutAudio.cue=ms=>cues.push(ms);
  ctx.clearInterval=()=>{};
  ctx.setInterval=()=>1;
  let confirms=0;
  ctx.state={profile:{cueLevel:75}};
  ctx.workoutAudio.unlock=()=>{};
  ctx.workoutAudio.preview=added=>{if(added) confirms++};
  controls.get("session").querySelector=()=>node();
  tick('stage="rest";stepTime=0;limit=remaining=60000;intervalStart=Date.now()');
  now+=4000;
  tick("extendRest()");
  assert.deepEqual(cues,[66000]);
  now+=56000;
  tick("updateClock()");
  assert.equal(tick("clockEnded"),false);
  assert.equal(controls.get("clock").textContent,"00:10");
  now+=10000;
  tick("updateClock()");
  assert.equal(tick("clockEnded"),true);
  now+=100000;
  tick("extendRest()");
  assert.equal(tick("clockEnded"),false);
  assert.deepEqual(cues,[66000,10000]);
  assert.equal(confirms,2);
  assert.equal(day.sessions[0].rest,81000);
  assert.equal(day.sessions[0].work,121000);
  console.log("PASS: guided time, checkpoints, pauses, rest, reps and separate manual minutes");
}

assert.match(fs.readFileSync(path.join(__dirname,"../web/index.html"),"utf8"), /<title>Momentum<\/title>/);
assert.equal(run('coachText({role:"assistant",text:"First \\u2014 second"})'), "First · second");
assert.equal(run('coachText({role:"user",text:"First \\u2014 second"})'), "First \u2014 second");
assert.equal(run('coachPunctuation("10\\u201320 seconds")'), "10 to 20 seconds");

assert.equal(run('profileNames({firstName:"  Ada ",lastName:"Roy",nickname:"A"}).firstName'),"Ada");
assert.equal(run('profileNames({nickname:"N".repeat(30)}).nickname.length'),18);
assert.equal(run('profileNames({lastName:"R"+String.fromCharCode(8238)+"oy"}).lastName'),"Roy");
assert.equal(run('normalizeState({version:1,profile:{firstName:"Ada",lastName:"Roy",nickname:"A"},days:{}}).profile.nickname'),"A");
