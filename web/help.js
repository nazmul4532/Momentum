"use strict";
function helpTopics() {
  const cloud = typeof cloudAI !== "undefined";
  const admin = cloud && gpuAvailable;
  return [
    ["privacy", "What does AI receive?", cloud
      ? "The AI service receives your message, recent questions, the last AI reply, companion name and training preferences. Enabled memories and permitted goals or energy can also be included. " +
        (admin ? "Your admin routing choice can also send this context to your PC." : "If you allow backup processing, the site owner’s PC can receive and read the same context during outages. Change this in Chat tools when available.")
      : "AI runs on the host PC. It can use recent chat, training preferences, workout context and enabled memories. Sharing goals and energy is optional."],
    ["journal", "Can my companion read my journal?",
      "Journal entries, earlier versions and weigh-ins stay out of automatic AI prompts. Anything you type or paste into chat is part of your message. Keep sensitive details out of chat."],
    ["saves", "Where is my progress saved?", cloud
      ? "With sync on, your workouts and journal are saved to your Cloud account. Wait for Synced before changing devices. Tab-only data disappears on reload. Personal and Cloud have separate histories."
      : "Your Windows PC stores your workouts and private journal. Wait for Saved on PC. To use the same account on a phone, connect through your private phone address while Momentum is running."],
    ["buddyAI", "How do I turn AI on or off?",
       "Open your initial, choose your buddy’s settings and toggle Use AI for chat and plans. This only changes your account. Built-in planning, reports and tracking still work. The switch keeps this chat and previews until you leave the session."],
     ["limits", "What are the AI limits?", cloud
      ? "Cloud allows up to 40 AI attempts per account and 250 across the site per UTC day. Failed attempts can count. Provider capacity can run out sooner."
      : "Personal uses the host PC’s model when available. Planning still works with AI off."],
    ["memory", "How do I manage saved memories?",
      "Open Chat tools, then Companion settings. Use Forget beside a memory to remove it, or pause saved memories to keep them for later. Older backups may retain copies."],
    ["voice", "What happens to voice input?",
      "Your browser may send audio to its speech provider. Check the transcript before sending. Voice controls are in Chat tools."],
    ["terms", "How should I use Momentum?",
      "Use Momentum for personal fitness planning and tracking. Review suggestions before applying them. AI can make mistakes and cannot diagnose or treat health conditions. See Help center → Terms for the full conditions."],
    ["about", "What is Momentum?",
      "Momentum is a fitness companion for planning workouts, logging habits and keeping a private journal. You’re using Momentum " + (cloud ? "Cloud." : "Personal.") + " You can use the core trackers without AI."],
  ];
}
function helpReply(text) {
  const q = text.trim().toLowerCase().replace(/[?!.,]+$/,"");
  const topics = allHelpTopics();
  const exact = topics.find(([,title]) => title.toLowerCase().replace(/\?$/,"") === q);
  if (exact) return exact[2];
  if (!/^(?:please |can |could |does |do |is |are |who |where |what|how |tell |explain |show |privacy|terms|about )/.test(q)) return "";
  if (/\b(?:exercise|workout plan|heart rate|calories|speed|weight limit|lifting)\b/.test(q)) return "";
  const app = /\b(momentum|this app|your|you|coach|companion|chat|ai|cloudflare)\b/.test(q);
  const topic =
    /\bjournal\b/.test(q) && /\b(read|see|access|share|shared|private|privacy|sent)\b/.test(q) ? "journal" :
    /\b(terms of (use|service)|terms and conditions)\b/.test(q) && (app || /^(?:terms|explain (?:the )?terms|what are (?:the )?terms)/.test(q)) ? "terms" :
    /^(?:what is|tell me about|about) momentum(?: app)?$/.test(q) ? "about" :
    app && /\b(voice|audio|microphone)\b/.test(q) && /\b(send|sent|privacy|record|share)\b/.test(q) ? "voice" :
    /\b(ai|cloud|messages?|chat|requests?|quota)\b/.test(q) && /\b(limit|limits|quota|messages per day)\b/.test(q) ? "limits" :
    /\b(memories|ai memory)\b/.test(q) && /\b(forget|delete|remove|manage|disable)\b/.test(q) ? "memory" :
    /\b(saved|stored|sync|backed up)\b/.test(q) && /\b(workouts?|progress|journal|momentum)\b/.test(q) ? "saves" :
    (app || q.startsWith("privacy")) && /\b(privacy|what data|what information|what do you send|who can see my (messages|chats)|who receives my (messages|data)|data sharing)\b/.test(q) ? "privacy" : "";
  return topics.find(([id]) => id === topic)?.[2] || "";
}
function guideSections(cloud) {
  const groups = [
    ["Set up your week", [
      ["profile","Where do I set my equipment and workout goals?",
        "Open your initial → My profile → Edit profile. Choose equipment, focus areas, available dumbbell sizes and whether to avoid jumping. Under Personal goals, set active minutes, strength days and your first day of the week."],
      ["week","What if I start on Wednesday?",
        "Choose Wednesday on Today and select Plan my week. Review the remaining days through your chosen week end. Saved days can limit what changes. Use Calendar to jump to another date."],
      ["edit","How do I replace one exercise?",
        "On Today, open Edit routine and choose Swap variation. Check the sets and reps before saving. For a bigger change, ask your companion for a new routine and review the preview before applying it."],
      ["guides","How do I find an easier version?",
        "Open Exercises and filter by equipment, difficulty or body area. Try Push-ups to compare variations. Open a guide for the movement, setup and form cues. Show steps freezes the poses. Reduced motion starts with stills."],
    ]],
    ["Train and recover", [
      ["start","What happens when I press Begin workout?",
        "Check the lineup, enter optional weights and choose a warm-up. Count reps yourself and confirm each set. Timed moves count down. During rest, add 10 seconds or start the next exercise when ready."],
      ["load","Does kg each mean the combined weight?",
        "No. With two 4 kg dumbbells, enter 4 in kg each. For a single dumbbell, enter its weight. A blank field means unlogged. Check any suggested weight before using it."],
      ["resume","Can I finish a workout later?",
        "Choose Save & end. Return to the same date and select Begin workout → Resume session. After an interruption, check the saved step and time. Unsaved seconds may be missing."],
      ["time","Why are active minutes shorter than my session?",
        "The guided timer counts exercise and warm-up time separately from rest. Pauses and the preview do not add minutes. Use Activity log for extra activity only. Record how it felt and add a note after training."],
      ["audio","Why is my timer silent when music plays?",
        "Timed moves and rests tick every second and chime twice at zero. +10 sec gives a short chirp. In My profile → Edit profile → Sound, raise Timer sounds and try Test chime. Check media volume, site sound permission and Bluetooth output. Keep the workout visible. Rep sets have no countdown."],
      ["music","Can I listen to Spotify instead?",
        "Mute music with the speaker button. Timer sounds are independent. Open Music to manage tracks or remove Paw Power. Start your own player separately."],
    ]],
    ["Track your days", [
      ["checkin","What changes when I log my energy?",
        "Daily check-in records how you feel. Your companion can use today’s energy if you enable sharing. After training, rate the effort so future suggestions can adapt. Check your companion’s Settings to review permissions."],
      ["daily","Where are Habits and Journal on my phone?",
        "Open Today for Journal and Habits shortcuts. Daily check-in brings your energy, journal, weigh-in and habits together. In Habits, add a tracker and tap a date to mark or correct it."],
      ["undo","Can I recover a journal entry I edited?",
        "While editing, use Options → Undo edits. In reading mode, open Version history, preview a copy and confirm Restore this version. Each day keeps up to five earlier versions. Autosaves within an edit share a version."],
      ["weight","Where did the Weight tab go?",
        "In My profile → Weight tracking, turn on Show Weight tab. Log a weigh-in, change the chart range or select a point. Hiding the tab keeps your records."],
      ["badges","Will a rest day break my streak?",
        "Tap the flame on Today to see your streak and best run. Finish a workout, log recovery or record your energy to count the day. A day without a log resets the daily streak. Your weekly streak only needs one finished workout per week."],
      ["reminders","Why didn’t I get a reminder?",
        "Check My profile → Reminders, local time and browser notification permission on this device. Keep Momentum open and signed in. Check your device’s focus or battery settings if alerts are delayed."],
    ]],
    ["Your companion", [
      ["buddy","How do I change my cat or its personality?",
        "Choose Customize on Today or Customize buddy in your buddy’s settings. For personality and memory, open your initial and choose your companion’s Settings."],
      ["ask","How do I ask for advice without changing my plan?",
        "Open your companion and choose Chat for advice or Workout for a preview. Try “I have 15 minutes, no weights and a downstairs neighbor.” Review the dates and movements before applying changes."],
      ["reports","Can I check my progress without sending my weight to AI?",
        "Open Chat tools → Progress reports. Enable the relevant report in your companion’s Settings. Reports use the current account on this device. Anything you paste into chat becomes part of the message."],
    ]],
    ["Accounts and devices", [
      ["phone","How do I switch from desktop to phone?", cloud
        ? "Wait for Synced, then open this site in your phone browser and use the same Google account. To install, use Chrome’s Install app or Safari’s Add to Home Screen. Avoid editing the same entry on two devices."
        : "On the host PC, enable Phone access. Keep Momentum running. Connect your phone to the private Tailscale network and use the HTTPS address shown on the PC. Sign in to the same Personal account."],
      ["account","Can my family use the same device?", cloud
        ? "Each adult needs their own Google account. Sign out before switching users. The Cloud admin can see verified email and manage access. For deletion, open Help center → Contact us."
        : "Use separate Personal accounts. The owner manages access under Admin → Family access. Use Account & security for sign-in options. Sign out before switching people."],
      ["device","Why can’t I see the workout I logged on another device?", cloud
        ? "Check that both devices use the same Google account and that Cloud sync is on. If the original tab says Tab only, use Sync my progress before reloading. Cloud does not import Personal history automatically."
        : "Use the same Personal account and host PC. Wait for Saved on PC on the first device before refreshing the second. A Cloud login has a separate history."],
      ["backup","Is a fitness export a journal backup?", cloud
        ? "No. Wait for Synced before switching devices. Keep a separate private copy of irreplaceable writing. Tab-only changes disappear when the page reloads."
        : "No. Fitness exports omit the journal and can contain readable saved memories. Store them privately. Ask the PC owner to check the protected database backup before changing computers."],
    ]],
  ];
  if (cloud ? document.body?.dataset?.admin === "yes" : typeof ownerPC !== "undefined" && ownerPC)
    groups.push(["Administration", [["admin","Where do I manage access and service health?", cloud
      ? "Open Admin → Users to verify an email before disabling or deleting an account. Monitoring shows recent activity. Alerts shows thresholds and delivery status. AI & GPU controls fallback. Check recovery copies separately."
      : "In Admin, review Family access requests and check the signup reference before approving. Local AI controls the shared model. Check backup status on the host before deleting an account."]]]);
  return groups;
}

function tourArt(step) {
  if (step === 2) return pose("walk", 0) + pose("walk", 1);
  if (step === 0 || step === 5)
    return `<img alt="" src="${catImage(state.profile, step === 5)}"><div class="tourSample">${step === 0 ? "Freehand<br>+ Dumbbells" : "★ First steps<br>1 / 1 workout"}</div>`;
  if (step === 4)
    return '<div class="tourPaper"><b>My journal</b><br>Today I tried my first workout. Next time I’ll…</div>';
  const habit = step === 3;
  return `<div class="tourSample">${habit ? "Lunchtime walk" : "Plan my week"}
    <div class="tourWeek">${["M","T","W","T","F","S","S"].map((day,i)=>
      `<span>${day}<b>${habit ? (i < 3 ? "✓" : "○") : i < 2 ? "·" : ["1","2","3","4","5"][i-2]}</b></span>`).join("")}</div></div>`;
}

function allHelpTopics() {
  return [...helpTopics(), ...guideSections(typeof cloudAI !== "undefined").flatMap(([,rows])=>rows)];
}

function mountHelp(section = "Guide") {
  const panel = $("#aboutPanel"), body = $("#aboutBody");
  const cloud = typeof cloudAI !== "undefined";
  const groups = guideSections(cloud);
  const basics = helpTopics();
  const tour = [
    ["settings","Make the plan yours","Choose your equipment, week start and training goals. Set your timer volume and rest length in Edit profile.","My profile"],
    ["today","Plan the days ahead","Pick a date and try Plan my week. Review the remaining days before you apply anything.","Today"],
    ["today","Follow one move at a time","Begin workout shows the lineup. Tap a movement for its guide. Enter weights now or as you go.","Today"],
    ["habits","Build a small habit","Start with something simple like a lunchtime walk. Mark a day when you do it.","Habits"],
    ["journal","Keep a private page","Write a few lines and wait for the save indicator. Saved days open in reading mode.","Journal"],
    ["history","Look back","Review your activity, weekly streak and next badge. Tell your companion how the session felt to help plan the next one.","Progress"],
  ];
  const tabs = ["Guide","FAQ","Tour","Terms","About"];
  body.innerHTML = `<div class="helpNav" role="group" aria-label="Help sections">${tabs.map(t=>`<button class="secondary" data-help="${t}">${t==="About"?"About Us":t}</button>`).join("")}</div>
    <input type="search" id="helpSearch" maxlength="100" aria-label="Search guide and FAQ" placeholder="Search guide and FAQ">
    ${cloud ? '<button class="link" type="button" data-contact>Contact us</button>' : ""}
    <div id="helpResults"></div>`;
  const search = $("#helpSearch"), results = $("#helpResults");
  let step = 0;
  const article = ([id,title,answer]) => `<details><summary>${esc(title)}</summary><p>${esc(answer)}</p>
    <button class="link" data-explain="${id}" ${busy ? "disabled" : ""}>Ask ${buddyName()} in chat</button></details>`;
  function draw() {
    const query = search.value.trim().toLowerCase();
    for (const b of panel.querySelectorAll("[data-help]"))
      b.setAttribute("aria-pressed", !query && b.dataset.help === section);
    search.hidden = ["Tour","Terms","About"].includes(section);
    if (section === "Tour") {
      const [to,title,copy,label] = tour[step];
      const art = tourArt(step);
      results.innerHTML = `<div class="helpTour"><div class="tourArt" aria-hidden="true">${art}</div>
        <progress value="${step+1}" max="${tour.length}" aria-label="Tour progress"></progress>
        <h3 tabindex="-1">${step+1} of ${tour.length} · ${esc(title)}</h3>
        <p>${esc(copy)}</p><button class="link" data-jump="${to}">Open ${label} →</button>
        <div class="tourActions"><button class="secondary" data-tour="-1" ${step ? "" : "disabled"}>Back</button>
        <button class="primary" data-tour="1">${step === tour.length-1 ? "Finish" : "Next"}</button></div></div>`;
      results.querySelector("h3").focus({preventScroll:true});
    } else if (section === "About") {
      results.innerHTML = `<div class="helpIntro">
        <img alt="" src="${catImage(state.profile, true)}">
        <div><h3>About Us</h3>Momentum ${cloud ? "Cloud" : "Personal"}</div>
      </div>
      <h3>Why we built Momentum</h3>
      <p>Momentum started as a way to make working out at home easier to stick with. We wanted a place to plan the next session, celebrate small wins and write about the rest of the day.</p>
      <h3>Meet ${buddyName()}</h3>
      <p>Your companion grows alongside you. Choose a look and name on Today, or change its personality in your account menu. Workouts, habits and journaling also work with AI off.</p>
      <h3>Your edition</h3>
      <p>${cloud ? "Cloud lets you sign in with Google and sync across devices. Personal has a separate history." : "Personal keeps your records on the host PC. You can connect your phone over your private network."}</p>`;
    } else if (section === "Terms") {
      results.innerHTML = (cloud ? '<a class="link" href="/privacy" target="_blank" rel="noopener">Privacy policy ↗</a>' : '') + '<h3>Terms of Use</h3><p>Revised ' + termsDate + '</p>' +
        termsSections(cloud).map(([title,text])=>`<h3>${esc(title)}</h3><p>${esc(text)}</p>`).join("");
    } else {
      const faq = basics.filter(([id])=>id!=="terms" && id!=="about");
      if (query) {
        const hits = [...groups.flatMap(([,rows])=>rows), ...faq].filter(([,title,text])=>
          query.split(/\s+/).every(word=>(title+" "+text).toLowerCase().includes(word)));
        results.innerHTML = hits.map(article).join("") || "<p role='status'>No matches. Try a shorter search.</p>";
      } else if (section === "FAQ") {
        const common = new Set(["load","audio","resume","week","badges","weight","undo","reminders","phone","device","account"]);
        results.innerHTML = [...groups.flatMap(([,rows])=>rows).filter(([id])=>common.has(id)),...faq].map(article).join("");
      } else {
        results.innerHTML = `<div class="helpIntro"><img alt="" src="${catImage(state.profile, false)}"><div><h3>Momentum ${cloud ? "Cloud" : "Personal"}</h3>
          <p>Plan workouts, track habits and keep a private journal with ${buddyName()}.</p>
          <button class="link" data-help="Tour">Take the quick tour →</button></div></div>` +
          groups.map(([name,rows])=>`<h3>${esc(name)}</h3>${rows.map(article).join("")}`).join("");
      }
    }
    results.scrollTop = 0;
    resetBrowseScroll();
  }
  search.oninput = draw;
  panel.onclick = e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (cloud && b.hasAttribute("data-contact")) return openSupport();
    if (b.dataset.jump) {
      return navigate(b.dataset.jump);
    }
    if (b.dataset.help) {
      section = b.dataset.help;
      step = 0;
      search.value = "";
    } else if (b.dataset.tour) {
      step += Number(b.dataset.tour);
      if (step === tour.length) {
        section = "Guide";
        body.querySelector("[data-help=Guide]").focus();
      }
    } else return;
    draw();
  };
  draw();
}
