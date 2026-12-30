"use strict";
function offlineAnswer(t) {
  let q = t.toLowerCase(),
    plan = copy(getDay().plan).map((x) => ({
      ...x,
      part: 0,
      sideTwo: false,
      logged: 0,
      completedSets: 0,
      done: false,
      kg: "",
    }));
  if (
    /pain|injur|dizz|chest (?:pressure|tight|hurt|ache|discomfort)|faint|breathless|sick/.test(
      q,
    )
  )
    return {
      reply:
        "If you feel pain, dizziness or illness, stop the workout and rest. Seek urgent care for severe symptoms such as chest pain or fainting; get professional advice before resuming if symptoms persist.",
      plan: [],
    };
  const exact = exactRoutine(t);
  if (exact) return exact;
  if (/rest|exhaust/.test(q))
    return {
      reply:
        "Rest is productive. There is no need to make up missed exercise. Here is a rest day instead.",
      plan: [],
    };
  if (
    /push[ -]?ups?/.test(q) &&
    /beginner|eas(y|ier)|too hard|modified|can.t do/.test(q) &&
    !/(remove|skip|avoid|without|no) (the )?push/.test(q)
  ) {
    const id = /no wall|on the floor|on a mat|tabletop/.test(q)
      ? "tablepush"
      : "shortwall";
    const index = plan.findIndex((x) => pushupFamily.includes(x.id));
    const first = item(id, 1, 5);
    if (index < 0)
      return {
        reply:
          "Here’s a short push-up practice. Try a small range and stop if uncomfortable.",
        plan: [item("marchup", 1, 0, 5), first],
      };
    plan[index] = first;
    return {
      reply:
        "Try the " +
        catalog[id].name.toLowerCase() +
        " with a small, controlled bend.",
      plan,
    };
  }
  if (
    /arm (workout|day)/.test(q) &&
    /bodyweight|free[ -]?hand|no (equipment|weight)|without weight/.test(q)
  )
    return {
      reply:
        "Here’s an equipment-free upper-body session. Keep the movements comfortable.",
      plan: [
        item("marchup", 1, 0, 5),
        item("punches", 1, 20),
        item("narrowknee", 1, 5),
        item("proney", 1, 6),
      ],
    };
  const focus = /leg day|leg workout/.test(q)
    ? "legday"
    : /arm workout|arm day/.test(q)
      ? "armday"
      : /core workout|core day/.test(q)
        ? "coreday"
        : /free[ -]?hand/.test(q)
          ? "freehand"
          : /dumbbell workout/.test(q)
            ? "lightweights"
            : "";
  if (focus && !/easy|easier|tired|low energy|light/.test(q))
    return {
      reply:
        "Try this short session with a marching warm-up. Rest between exercises.",
      plan: buildRoutine(focus, 15),
    };
  if (/bodyweight|no equipment|no weight|without weight/.test(q))
    return {
      reply:
        "Let’s keep it simple with bodyweight movements. Take breaks as needed.",
      plan: [
        item("chair"),
        item("wall"),
        item("bridge"),
        item("bird"),
        item("plank", 1, 15),
      ],
    };
  if (/cycl|bike/.test(q))
    return {
      reply:
        "Swap today’s routine for a gentle bike ride. Keep resistance low and a comfortable pace.",
      plan: [item("cycle", 1, 0, 15)],
    };
  if (/walk|treadmill/.test(q))
    return {
      reply:
        "A comfortable treadmill walk is a good option. Start and finish slowly.",
      plan: [item("walk", 1, 0, 15)],
    };
  if (/easy|easier|tired|low energy|light/.test(q)) {
    if (!plan.length)
      return {
        reply:
          "It is already a rest day. If you want to move, try a little gentle mobility.",
        plan: [item("mobility", 1, 0, 5)],
      };
    return {
      reply:
        "I’ve reduced the workload. Use lighter weights, take breaks and keep the effort comfortable.",
      plan: plan.slice(0, 5).map((x) => ({
        ...x,
        sets: 1,
        reps: x.reps
          ? Math.max(usesSeconds(x) ? 10 : 5, Math.round(x.reps * 0.7))
          : 0,
        minutes: x.minutes ? Math.min(x.minutes, 8) : 0,
      })),
    };
  }
  if (/minute|min\b|short|time|quick/.test(q)) {
    let n = clamp((q.match(/(\d+)\s*min/) || [])[1] || 15, 5, 30);
    if (n <= 10)
      return {
        reply:
          "For a short session, choose easy movement instead of rushing through strength exercises.",
        plan: [item("walk", 1, 0, n)],
      };
    return {
      reply:
        "Here is a compact routine of about " +
        n +
        " minutes depending on rests. Prioritize quality, not speed, and stop when your time is up.",
      plan: [item("walk", 1, 0, 5), item("chair"), item("floor"), item("row")],
    };
  }
  if (/harder|increase|progress/.test(q))
    return {
      reply:
        "Only increase when you have recovered well and can finish with good technique. Try a small increase in weight or one extra set on just one exercise, using Edit routine. Offline mode won’t increase intensity automatically.",
      plan: null,
    };
  if (
    directPlanRequest(t) &&
    !/(only|exactly|exclude|without|avoid|except|injury)/i.test(t)
  ) {
    const style = trainingStyle();
    return {
      reply: "Offline workout preview. Review the exercises before applying.",
      plan: styleRoutine(buildRoutine("freehand", 15), style, 15),
    };
  }
  return {
    reply:
      "Try a shorter or easier workout, walking, cycling, bodyweight or rest. Enable AI in Profile for chat.",
    plan: null,
  };
}
// Prefer a measured local option only when a model needs to be chosen.
function preferredModel(available, saved) {
  return (
    [saved, "qwen3.5:4b", "gemma3:4b"].find(
      (name) => name && available.includes(name),
    ) ||
    available[0] ||
    ""
  );
}
// This is an account preference. Only Admin controls the shared worker.
function setBuddyAI(enabled) {
  state.profile.mode = enabled ? "ai" : "offline";
  // Invalidate late replies, keeping the current draft, messages and previews.
  const preview = currentSchedule();
  requestVersion++;
  if (preview) preview.version = requestVersion;
  busy = false;
  if (enabled && !aiBlock()) refreshModels();
}

async function refreshModels(setup = false) {
  const version = requestVersion;
  try {
    const r = await api("/api/models");
    const d = await r.json();
    connected = !!d.connected;
    if (typeof detectDesktop === "function") detectDesktop(d);
    models = d.models || [];
    if (
      setup &&
      version === requestVersion &&
      models.length &&
      !storageError
    ) {
      state.profile.mode = "ai";
      state.profile.model = preferredModel(models, state.profile.model);
      persist();
    } else if (
      state.profile.mode === "ai" &&
      !state.profile.model &&
      models.length
    ) {
      state.profile.model = preferredModel(models);
      persist();
    }
  } catch {
    connected = false;
    models = [];
  }
  if (view === "settings") {
    const focus = document.activeElement;
    if (view === "settings" && focus?.closest?.("#settingsForm")) return;
    const draft = $("#prompt")?.value;
    render();
    if (draft && $("#prompt")) $("#prompt").value = draft;
  } else if ($("#coachPanel")?.open) paintCoach();
  else if (typeof syncTools === "function") syncTools();
}
// Auto only treats direct workout requests as edits. Chat always stays read-only.
function requestBody(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/^(?:(?:can|could|would|will) you )?(?:please )?/, "");
}
function discussionOnly(text) {
  return /\b(?:no (?:edits?|changes?)|don['’]t (?:edit|change|modify|move|replace|update)|do not (?:edit|change|modify|move|replace|update)|leave (?:it|(?:my|the) (?:routine|plan|workout|schedule)) (?:alone|unchanged)|just (?:discuss|explain|talk))\b/i.test(
    text,
  );
}
function directPlanRequest(text) {
  const t = requestBody(text);
  return (
    !discussionOnly(t) &&
    /^(?:put together|plan|draft|build|create|generate|design|make|schedule|prepare)\b/.test(
      t,
    ) &&
    (sessionCount(t) ||
      /\b(?:workouts?|training|exercises?|routines?|leg day|arm day|cardio|week|days?)\b/.test(
        t,
      )) &&
    !/\b(?:message|text|email|post|story|poem|caption|about|discuss|if|whether)\b/.test(
      t,
    ) &&
    wantsWorkout(text)
  );
}
function wantsWorkout(text, pending = false) {
  const t = requestBody(text);
  if (discussionOnly(t) || describesGoal(t) ||
      /^(?:i want|i need) (?:to (?:try|understand|learn|talk|discuss)|energy|help|motivation)/.test(t)) return false;
  if (
    /\b(?:preferences?|settings?|ideas?|checklists?|quiz|flashcards?|badges?|achievements?|progress|guides?|illustrations?|advice|tips|learn|understand|buy|shopping|explain|meal|meals|recipe|study|vacation|trip|budget|presentation|interview|meeting|homework|sleep routine|morning routine|evening routine|skincare|work schedule)\b/.test(
      t,
    )
  )
    return false;
  if (
    /^i (?:only )?have \d+ (?:minutes?|mins?)\b.*\b(?:cycling|training|workout|cardio|exercises?)\b/.test(
      t,
    )
  )
    return true;
  if (
    /^(why|how|what|when|where|which|should|is|are|does|do|explain|tell me|help me understand|compare|recommend a good)\b/.test(
      t,
    )
  )
    return false;
  if (
    /^(?:draft|put together|plan|schedule|build|create|design|give me|generate|make|change|edit|adjust|replace|swap|add|remove|include|update|adapt|switch|i want|i need|suggest|prepare|write|set up)\b/.test(
      t,
    ) &&
    /\b(workouts?|training|exercises?|routines?|sessions?|rest day|leg day|arm day|cardio|cycling|push[- ]?ups?|squats?|planks?|dumbbells?|freehand|bodyweight|reps?|sets?)\b/.test(
      t,
    )
  )
    return true;
  if (
    /^(plan (?:my |the )?(?:next |this )?(?:week|\d+ days?|today|tomorrow)|(?:i (?:only )?have )?\d+ (?:mins?|minutes?)$|(?:use )?(?:bodyweight|dumbbells?|freehand) only|(?:give me a )?rest day|(?:make it |go )?(?:easier|harder)|no jumping)\b/.test(
      t,
    )
  )
    return true;
  if (
    pending &&
    /^(?:(?:swap|replace|change|adjust|add|remove) (?:the |my |these |those |it\b)|make (?:it|them|these) (?:shorter|longer|easier|harder|lighter)|(?:more|less) (?:cardio|strength)|shorter$|longer$)/.test(
      t,
    )
  )
    return true;
  return (
    /^(?:plan |from |next |i want it for |i don't want this for |(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d|\d{4}-)/.test(
      t,
    ) && !!requestedDates(t)
  );
}

// Choices are produced locally and expire on the next message. A model
// cannot supply button actions, change mode, or approve its own proposal.
function clarifyIntent(text,kind){
  const workout=kind==="workout";
  return {
    role:"assistant",chat:true,privateReport:true,
    text:workout?"Would you like a workout preview or just advice?":
      "Do you want advice or a look at your "+reportLabels[kind].toLowerCase()+" history?",
    clarification:{kind,text}
  };
}
function ambiguousRequest(text,last,pending){
  const q=requestBody(text).replace(/[?.!]+$/,"").trim();
  // A bare confirmation cannot choose between advice and a report or plan.
  if(last?.clarification && /^(?:yes|yeah|yep|sure|ok(?:ay)?|please|do it|go ahead)(?: please)?$/.test(q))
    return clarifyIntent(last.clarification.text,last.clarification.kind);
  if(last?.suggested && /\?\s*$/.test(last.text) && !last.report) return null;
  if(!pending && /^(?:make it (?:easier|harder|shorter|longer)|(?:i (?:only )?have )?\d+ (?:mins?|minutes?)|(?:more|less) (?:cardio|strength)|(?:use )?(?:bodyweight|dumbbells?|freehand) only|rest day|no jumping|change it|easier|harder)$/.test(q))
    return clarifyIntent(text,"workout");
  if(historySignal(text,last)!=="unclear")return null;
  const kind=/\bweight\b/.test(q)?"weight":/\benergy\b/.test(q)?"energy":/\bhabits?\b/.test(q)?"habits":/\bmuscles\b/.test(q)?"muscles":"training";
  return clarifyIntent(text,kind);
}
function resolveClarification(choice) {
  const pending=messages.at(-1)?.clarification;
  if(!pending || busy)return;
  const {kind,text}=pending;
  if(choice==="chat"){
    const prompt=("Just give me advice about this. "+text).slice(0,480);
    return askCompanion(prompt,true);
  }
  if(choice!=="confirm")return;
  if(kind==="workout")return sendCoach(text,null,true);
  if(!Object.hasOwn(reportLabels,kind))return;
  const range=reportPeriod(text);
  const result=range?makeReport([kind],range,movementMentions(text),text):{text:"Which past dates should I use?"};
  messages.push({role:"user",text:"Show my records",chat:true,privateReport:true},
    {role:"assistant",chat:true,privateReport:true,...result});
  paintCoach();
}
async function askCompanion(text, plain = false) {
  const token = requestVersion;
  const field = $("#prompt");
  const interactive = !plain && $("#coachMode").value === "auto" &&
    !discussionOnly(text) && !describesGoal(text) &&
    !/^(?:i (?:feel|felt|struggle|struggled|am worried|broke|have no)|i['’]m (?:worried|struggling)|my .+ (?:feels?|hurts?))\b/i.test(text);
  const fact = !plain && (reportIntent(text, messages.at(-1)) || factualTurn(text, messages.at(-1)));
  if (fact) {
    field.value = "";
    messages.push(
      { role: "user", text, chat: true, privateReport: !!fact.report },
      { role: "assistant", chat: true, ...fact },
    );
    paintCoach();
    if (typeof window !== "undefined") speakIfRequested();
    return;
  }
  const direct = interactive && lookupCard(text);
  if (direct?.kind === "progress" && !reportAccess().history) {
    field.value = "";
    messages.push(
      { role: "user", text, chat: true },
      {
        role: "assistant",
        chat: true,
        ...makeReport(["training"], ["", today()]),
      },
    );
    paintCoach();
    return;
  }
  if (direct) {
    const card = { ...direct, facts: companionFacts() };
    field.value = "";
    messages.push(
      { role: "user", text, chat: true },
      { role: "assistant", chat: true, card, ...localCardMessage(card) },
    );
    paintCoach();
    if (typeof window !== "undefined") speakIfRequested();
    return;
  }
  if (aiBlock() || state.profile.mode !== "ai" || !state.profile.model) {
    field.value = text;
    const hint = $("#chatHint");
    hint.hidden = false;
    hint.textContent =
      aiBlock() ||
      (state.profile.mode === "ai"
        ? "Select a local model to chat."
        : "Enable AI to chat. Draft kept.");
    $("#coachStream").scrollTop = 0;
    return;
  }
  const destinations = coachDestinations();
  const facts = interactive ? companionFacts() : undefined;
  const history = messages
    .filter((m) => !m.report && !m.privateReport)
    .slice(-8)
    .map((m) => ({
      role: m.role,
      text: (
        m.text +
        (m.card?.items?.length
          ? "\n" +
            m.card.items
              .map((item, n) =>
                m.card.kind === "checklist"
                  ? (m.card.checked[n] ? "[done] " : "[ ] ") + item
                  : item,
              )
              .join("\n")
          : "")
      ).slice(0, 1000),
    }));
  const memory = coachingMemory();
  const day = getDay();
  const general = {
    companionName: buddyLabel(),
    selectedDate: selected,
    today: today(),
    scheduledRoutine:
      selected < today() && !state.days[selected]
        ? "No log"
        : routineText(day.plan),
    stillPending: dayFacts(selected).pending,
    loggedAsCompleted: day.plan
      .filter((x) => x.done)
      .map((x) => catalog[x.id].name),
    style: styleText(state.profile),
    availableDumbbellsKg: availableLoads(),
    energyToday:
      state.personal?.chatContext && reportAccess().energy
        ? state.personal?.energy?.[today()]
        : undefined,
    goals:
      state.personal?.chatContext && reportAccess().habits
        ? state.personal?.tracks?.map((g) => g.name).slice(0, 5)
        : undefined,
    effort: memory.lastRatings,
    completedDaysIn28: memory.completedDays,
    recent: memory.recent.slice(0, 2).map((r) => ({
      ...r,
      completed: r.completed.map((id) => catalog[id]?.name || id),
    })),
    companion: coachPreferences(),
    preview: proposal
      ? routineText(proposal)
      : currentSchedule()?.rows.map((r) => [r.date, routineText(r.plan)]),
  };
  // Keep the current workout intact even if a long preview or memories will not fit.
  let context = JSON.stringify(general);
  for (const key of ["preview", "recent", "companion", "goals"]) {
    if (context.length <= 3000) break;
    delete general[key];
    context = JSON.stringify(general);
  }
  field.value = "";
  messages.push({ role: "user", text: plain ? "Just advice" : text, chat: true });
  busy = true;
  paintCoach();
  try {
    const response = await api("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: state.profile.model,
        history,
        interactive,
        navigation: coachMenu(destinations),
        context,
        prompt: text,
      }),
    });
    const answer = await response.json();
    if (
      response.ok &&
      interactive &&
      answer.workout === true &&
      token === requestVersion
    ) {
      if (!wantsWorkout(text, !!(proposal || currentSchedule()))) {
        messages.at(-1).privateReport=true;
        messages.push(clarifyIntent(text,"workout"));
        return;
      }
      messages.pop();
      busy = false;
      field.value = text;
      paintCoach();
      return sendCoach(text, null, true);
    }
    if (
      response.ok &&
      interactive &&
      token === requestVersion &&
      Object.hasOwn(reportLabels, answer.report)
    ) {
      const data = reportIntent(text, messages.at(-2), answer.report);
      if (!data && !answer.reply) {
        messages.at(-1).privateReport = true;
        messages.push(clarifyIntent(text,answer.report));
        return;
      }
      if (data) {
        messages.at(-1).privateReport = true;
        messages.push({ role: "assistant", chat: true, ...data });
        return;
      }
    }
    if (
      (answer.paused || answer.unavailable || (!response.ok && aiBlock())) &&
      token === requestVersion
    ) {
      messages.push({
        role: "assistant",
        text: aiBlock() || answer.error,
        chat: true,
      });
      return;
    }
    if (!response.ok || !answer.reply) throw Error();
    if (token === requestVersion) {
      const verified = checkedReply(answer.reply, selected, text);
      const trusted = verified === answer.reply;
      const card =
        trusted &&
        interactive &&
        answer.card &&
        (answer.card.kind !== "progress" || reportAccess().history)
          ? { ...answer.card, facts, checked: [] }
          : null;
      messages.push({
        role: "assistant",
        text: verified,
        chat: true,
        card,
        followups: trusted && interactive ? answer.followups : null,
        suggested: true,
        destination:
          trusted && destinations.has(answer.destination)
            ? answer.destination
            : null,
      });
    }
  } catch {
    if (token === requestVersion) {
      messages.push({
        role: "assistant",
        text: "No usable reply. Try again or switch to Chat for plain text.",
        chat: true,
      });
      if (!field.value) field.value = text;
    }
  } finally {
    if (token === requestVersion) {
      busy = false;
      paintCoach();
      if (typeof window !== "undefined") speakIfRequested();
    }
  }
}

// Inventory changes always go through the editable profile review.
function dumbbellTurn(text) {
  const q = text.toLowerCase().replace(/dumb[ -]?bells?|dumbells?|\bdbs?\b/g, "dumbbells");
  if (/\b(pain|injury|hurt|dizzy|sick|doctor|numb)\w*/.test(q)) return null;
  const rack = availableLoads();
  if (q.includes("dumbbells") && /\d/.test(q) &&
      /\b(i have|i own|i['’]?ve got|we have|my dumbbells|available|i got|my equipment)\b/.test(q) &&
      !/\b(plan|workout|routine|reps?|sets?|minutes?|yesterday|lifted)\b/.test(q)) {
    const values = q.replace(/dumbbells/g, " ").replace(/\b(?:a )?pair of\b/g, "")
      .replace(/\b2\s*[x×]\s*(?=\d)/g, "")
      .replace(/kilograms?|kilos?|kgs?/g, "")
      .replace(/\b(?:and|or|plus)\b|[,;&+]/g, " ")
      .replace(/[^\d.]+$/, "").replace(/\.$/, "").replace(/^[^\d.]*/, "");
    const sizes = /kg|kilo/.test(q) && !/lb|pound|[-\u2013−]|\bto\b/.test(q) && dumbbellSizes(values);
    if (!sizes?.length)
      return { text: "Which sizes do you have in kg per dumbbell? List them individually, for example 2.5, 5 and 7.5 kg.", inventory: rack };
    return { text: "I found " + sizes.join(", ") + " kg per dumbbell. Review the list before saving. It will replace your saved sizes and enable dumbbell workouts.", inventory: sizes };
  }
  if (/^(?:what|which|how|can|could|suggest|recommend)/.test(q) &&
      /(?:how heavy|what (?:dumbbell )?weights? should|which (?:dumbbells?|weights?) should|suggest (?:my )?dumbbell weights)/.test(q) &&
      !/\b(body|weigh|lose|gain|buy|fat|plan|routine)\b/.test(q) &&
      /\b(today|this workout|my workout|this session|my session)\b/.test(q)) {
    if (!rack.length) return { text: "Add the sizes you have in kg per dumbbell to get suggestions for this workout.", inventory: state.profile.dumbbellKg || [] };
    if (!reportAccess().history) return { text: "Training history is off in " + buddyLabel() + "’s preferences. I can’t use previous lifts for suggestions." };
    const day = /\btoday\b/.test(q) ? today() : selected;
    const lifts = getDay(day).plan.filter(x => !x.done && gearFor(x.id) === "Dumbbells");
    if (!lifts.length) return { text: "There are no remaining dumbbell exercises on the selected day." };
    const lines = [], unconfirmed = [];
    let suggested = false;
    for (const x of lifts) {
      const c = catalog[x.id], tip = loadAdvice(x, day);
      const entered = x.kg !== "";
      if (!entered && !tip) {
        unconfirmed.push(c.name);
        continue;
      }
      suggested ||= !entered;
      const weight = entered ? x.kg : tip.kg;
      lines.push(c.name + " · " + weight + (c.equipment === "Dumbbells" ? " kg each" : " kg") +
        " · " + (entered ? "Already entered" : tip.reason));
    }
    if (unconfirmed.length)
      lines.push("No matching load for " + unconfirmed.join(", ") + ". Start light and log what you actually use.");
    if (suggested) lines.push("Tap Use beside an exercise to confirm, or enter a different weight.");
    return { text: lines.join("\n") };
  }
  return null;
}
async function sendCoach(t, feedback = null, routed = false) {
  t = t.trim();
  if (!t || busy) return;
  if (typeof window !== "undefined") stopVoice();
  const base = trainingStyle(),
    exact = exactRoutine(t);
  const mode = $("#coachMode").value;
  const help = !feedback && !routed && mode !== "plan" && helpReply(t);
  if (help) {
    $("#prompt").value = "";
    showHelpReply(t, help);
    return;
  }
  if (!feedback && !routed && mode==="auto") {
    if (messages.at(-1)?.clarification) {
      const reply=t.toLowerCase().replace(/[.!?]+$/,"");
      const workout=messages.at(-1).clarification.kind==="workout";
      const chat=/^(?:just )?(?:advice|chat|talk|discuss|tips|advice please|talk about it|just talk)$/.test(reply);
      const confirm=workout?/^(?:workout|preview|preview workout|plan|draft it)$/.test(reply):
        /^(?:show (?:me )?(?:my )?(?:logs|records|history|report)|report|records|history|logs)$/.test(reply);
      if(chat||confirm){
        $("#prompt").value="";
        return resolveClarification(chat?"chat":"confirm");
      }
    }
    const clarify=ambiguousRequest(t,messages.at(-1),!!(proposal || currentSchedule()));
    if(clarify){
      $("#prompt").value="";
      messages.push({role:"user",text:t,chat:true,privateReport:true},clarify);
      paintCoach();
      return;
    }
  }
  const localTurn = !feedback && !routed && (
    /^(?:hey[, ]+)?(?:who are you|what(?:['’]s| is) your name|what should i call you|what are you called)[?!. ]*$/i.test(t)
      ? { text: "I’m " + buddyLabel() + ", your training buddy." }
      : dumbbellTurn(t)
  );
  if (localTurn) {
    $("#prompt").value = "";
    messages.push(
      { role: "user", text: t, chat: true, privateReport: true },
      { role: "assistant", ...localTurn, chat: true, privateReport: true },
    );
    paintCoach();
    return;
  }
  // Explicit drafts use the same validated planner in Auto and Workout.
  // Leave indirect questions to the model and keep discussions read-only.
  if (
    !feedback &&
    !routed &&
    (mode === "chat" ||
      (mode !== "plan" &&
        (discussionOnly(t) ||
          (!exact &&
            (state.profile.mode === "ai" && !aiBlock()
              ? !directPlanRequest(t)
              : !wantsWorkout(t, !!(proposal || currentSchedule())))))))
  )
    return askCompanion(t);
  const safe =
    /pain|injur|dizz|chest (?:pressure|tight|hurt|ache|discomfort)|faint|breathless|sick/i.test(
      t,
    );
  const prior = currentSchedule();
  const followUp =
    prior &&
    !feedback &&
    !exact &&
    !safe &&
    !/\b(today|tomorrow|only one day)\b/i.test(t) &&
    /\b(easier|shorter|change|replace|swap|these|those|them|instead|rest|bodyweight|equipment|dumbbells?|freehand|no jumping)\b/i.test(
      t,
    );
  const style = safe
    ? base
    : requestedStyle(
        feedback ? feedback.note : t,
        followUp ? prior.style : base,
        exact,
      );
  const explicit = safe || feedback || exact ? null : requestedDates(t);
  const dates = explicit || (followUp ? prior.dates : null);
  let decision = null;
  if (
    exact?.plan !== null &&
    styleText(style) !== styleText(base) &&
    typeof window !== "undefined"
  ) {
    const scope = await preferencePrompt(style, dates);
    if (!scope) {
      if (feedback) {
        el("prompt").value = t;
        el("prompt").focus();
      }
      return;
    }
    decision = { style, scope };
  }
  if ($("#prompt").value.trim() === t) $("#prompt").value = "";
  pendingStyle = decision;
  proposal = null;
  messages.push({ role: "user", text: t });
  coachDay = selected;
  let token = ++requestVersion;
  if (dates)
    return planDates(
      dates,
      t,
      style,
      token,
      followUp && !explicit ? prior : null,
    );
  function builtInPreview() {
    let a =
      feedback && !safe
        ? feedbackPlan(
            getDay().plan,
            { ...feedback.d, preference: "" },
            feedback.note,
          )
        : offlineAnswer(t);
    if (
      !safe &&
      !exact &&
      !feedback &&
      style.gear === "Dumbbells" &&
      /dumb[ -]?bells?/i.test(t) &&
      !/(without|avoid|no |skip|remove)/i.test(t) &&
      !a.plan?.some((x) => catalog[x.id].equipment.startsWith("Dumbbell"))
    )
      a = {
        reply: "Here’s a dumbbell session to review.",
        plan: buildRoutine("lightweights", 15),
      };
    if (
      !safe &&
      !exact &&
      !feedback &&
      style.gear === "Freehand only" &&
      /dumb[ -]?bells?|equipment|weight/i.test(t) &&
      !a.plan
    )
      a = {
        reply: "Try this freehand session.",
        plan: buildRoutine("freehand", 15),
      };
    if (
      !safe &&
      !exact &&
      !feedback &&
      /no jumping|low impact|avoid jumping/i.test(t) &&
      !a.plan
    )
      a = {
        reply: "Try this low-impact session.",
        plan: buildRoutine("lowimpact", 15),
      };
    if (a.plan?.length) {
      if (!exact && a.plan.some((x) => !permittedMove(x.id, style)))
        a.reply = "Here’s an alternative that fits your training preferences.";
      if (
        !exact &&
        !feedback &&
        /arm (day|workout)|leg (day|workout)|core (day|workout)/i.test(t)
      )
        a.plan = styleRoutine(a.plan, style, 15);
      if (feedback && decision) a.plan = styleRoutine(a.plan, style, 15);
      a.plan = fitStyle(a.plan, style);
      if (!feedback && !safe)
        try {
          verifyRequestedMoves(t, a.plan);
        } catch (error) {
          blockedSuggestions++;
          a = { plan: null, reply: error.message };
        }
    }
    messages.push({ role: "assistant", text: a.reply });
    proposal = a.plan;
  }
  if (
    !!aiBlock() ||
    state.profile.mode === "offline" ||
    exact ||
    !state.profile.model
  ) {
    builtInPreview();
    paintCoach();
    return;
  }
  if (
    /pain|injur|dizz|chest (?:pressure|tight|hurt|ache|discomfort)|faint|breathless|sick/.test(
      t.toLowerCase(),
    )
  ) {
    let a = offlineAnswer(t);
    messages.push({ role: "assistant", text: a.reply });
    proposal = a.plan;
    paintCoach();
    return;
  }
  busy = true;
  paintCoach();
  try {
    const memory = coachingMemory();
    memory.trainingStyle = style;
    memory.availableDumbbellsKg = availableLoads(style);
    if (["Freehand only", "No jumping"].includes(memory.preference))
      memory.preference = "";
    const allowed = Object.entries(catalog).filter(
      ([id, c]) =>
        permittedMove(id, style) &&
        (!feedback || !memory.scaleBack || c.level === "Beginner"),
    );
    const permitted = new Set(allowed.map(([id]) => id));
    let context = {
      date: selected,
      goals: "Improve activity and strength, support healthy body composition",
      dailyMinutes: state.profile.goal,
      workoutMemory: memory,
      loadVariants: Object.keys(catalog)
        .filter(
          (id) =>
            catalog[id].family?.[0] === id &&
            catalog[id].family !== pushupFamily,
        )
        .map((id) => catalog[id].family.filter((k) => permitted.has(k)))
        .filter((ids) => ids.length > 1),
      catalogFields:
        "id, exercise, type, muscles, equipment, level, pattern, optional side rule. Interval and hold use seconds in reps. Strength uses actual repetitions.",
      pushupProgressions: {
        supported: [
          "shortwall",
          "wall",
          "incline",
          "lowincline",
          "push",
        ].filter((id) => permitted.has(id)),
        mat: ["tablepush", "shortknee", "kneepush", "push"].filter((id) =>
          permitted.has(id),
        ),
      },
      easierOptions: Object.entries(catalog)
        .filter(([id, c]) => permitted.has(id) && permitted.has(c.alt))
        .map(([id, c]) => [id, c.alt]),
      catalog: allowed.map(([id, c]) => [
        id,
        c.name,
        c.interval ? "interval" : c.type,
        c.group,
        c.equipment,
        c.level,
        c.pattern,
        ...(c.side ? [c.interval ? "alternate" : "per side"] : []),
      ]),
      currentPlan: getDay().plan.map((x) => ({
        id: x.id,
        dose: dose(x),
        done: x.done,
      })),
      restOfWeek: weekKeys(selected)
        .filter((k) => k > selected)
        .map((k) => ({ date: k, plan: summarizePlan(getDay(k).plan) })),
      recentConversation: (decision
        ? []
        : messages.filter((m) => !m.report && !m.privateReport)
      )
        .slice(-7, -1)
        .map((m) => ({ role: m.role, text: m.text.slice(0, 420) })),
      request: t,
    };
    let r = await api("/api/coach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: state.profile.model,
        prompt: JSON.stringify(context),
      }),
    });
    let a = await r.json();
    if (token !== requestVersion) return;
    if (!r.ok) throw Object.assign(Error(a.error || "AI request failed"), { unavailable: a.unavailable || r.status >= 500 });
    if (Array.isArray(a.plan) && a.plan.some((x) => !permitted.has(x?.id))) {
      blockedSuggestions++;
      a = feedback
        ? feedbackPlan(getDay().plan, feedback.d, feedback.note)
        : {
            plan: null,
            reply:
              "That proposal conflicts with your training preferences. Try an alternative or adjust your preferences.",
          };
    }
    if (a.plan == null) a.reply = checkedReply(a.reply, selected, t);
    if (a.plan !== null && a.plan !== undefined) {
      try {
        a.plan = normalizePlan(a.plan, true);
        if (
          Array.isArray(a.plan) &&
          a.plan.length &&
          (feedback ||
            !/\d|\b(?:sets?|reps?|seconds?|minutes?|only|exactly)\b/i.test(t))
        ) {
          if (feedback && memory.scaleBack) a.plan = a.plan.slice(0, 4);
          if (memory.scaleBack || memory.readyForMore)
            a.plan = adjustRoutine(a.plan, memory);
        }
        proposal = normalizePlan(fitStyle(a.plan, style), true).map((x) => ({
          ...x,
          part: 0,
          sideTwo: false,
          logged: 0,
          completedSets: 0,
          done: false,
          kg: "",
        }));
        if (!feedback) verifyRequestedMoves(t, proposal);
        a.reply = previewSummary(proposal, selected);
      } catch (e) {
        proposal = null;
        blockedSuggestions++;
        a.reply = /^(Missing from|The suggestion had)/.test(e.message)
          ? e.message
          : "This routine exceeded the exercise limits. Try a shorter session or fewer sets.";
      }
    }
    messages.push({ role: "assistant", text: a.reply });
  } catch (e) {
    if (token === requestVersion && !feedback && (aiBlock() || e instanceof TypeError || e.unavailable)) {
      builtInPreview();
      messages.at(-1).text = "Using the built-in planner. " + messages.at(-1).text;
    } else if (token === requestVersion && feedback) {
      const fallback = feedbackPlan(getDay().plan, feedback.d, feedback.note);
      proposal = fitStyle(fallback.plan, style);
      messages.push({
        role: "assistant",
        text: "Local AI unavailable. " + fallback.reply,
      });
    } else if (token === requestVersion)
      messages.push({
        role: "assistant",
        text:
          aiBlock() ||
          e.message + " Built-in planning is available in buddy settings.",
      });
  } finally {
    if (token === requestVersion) {
      busy = false;
      paintCoach();
      if (typeof window !== "undefined") speakIfRequested();
    }
  }
}

// The model can describe different moves than the ones in its structured output.
function previewSummary(plan, date) {
  const day = formatted(date);
  if (!plan.length) return "Rest day preview for " + day + ".";
  const first = catalog[plan[0].id].name;
  if (plan.length === 1) return day + " · " + first + " · " + dose(plan[0]);
  return day + " · " + plan.length + " exercises, starting with " + first + ".";
}

// Recognize complete, explicit lists only. Leave substitutions and general requests to Coach.
function exactRoutine(text) {
  const input = text
    .toLowerCase()
    .trim()
    .replace(/[.!?]$/, "")
    .replace(/\s+/g, " ")
    .replace(/(?:,? please| only| today| for today)$/, "")
    .replace(
      /^(?:please )?(?:give me |i (?:only |just )?want |plan |can (?:i have|you give me) )?(?:a workout (?:with |of )?)?(?:only |just )?/,
      "",
    );
  const names = (s) => s.toLowerCase().replace(/[-\s]/g, "").replace(/s$/, "");
  const plan = [];
  for (const phrase of input.split(/\s*(?:,\s*(?:and )?|\+| and )\s*/)) {
    const ordered = phrase.replace(
      /^([a-z -]+?) (?:for |x )?(\d{1,3})\s*(seconds?|secs?|s|minutes?|mins?|reps?)?$/,
      (_, name, n, unit) => n + " " + (unit ? unit + " " : "") + name,
    );
    const m = ordered.match(
      /^(\d{1,3})\s*(seconds?|secs?|s|minutes?|mins?|reps?)?\s+(?:of )?([a-z -]+)$/,
    );
    if (!m) return;
    const id =
      {
        dumbbellcurl: "curl",
        bicepcurl: "curl",
        squat: "air",
        pushup: "push",
        plank: "plank",
      }[names(m[3])] ||
      Object.keys(catalog).find((k) => names(catalog[k].name) === names(m[3]));
    if (!Object.hasOwn(catalog, id)) return;
    const unit = m[2]?.startsWith("s")
      ? "seconds"
      : m[2]?.startsWith("m")
        ? "minutes"
        : "reps";
    const x = item(
      id,
      1,
      unit === "minutes" ? 0 : Number(m[1]),
      unit === "minutes" ? Number(m[1]) : 0,
    );
    if (
      (catalog[id].type === "cardio") !== (unit === "minutes") ||
      doseUnit(x) !== unit
    )
      return;
    plan.push(x);
  }
  try {
    return {
      plan: normalizePlan(plan, true),
      reply:
        "Here’s your list in order, one set each. You can warm up separately when you begin.",
    };
  } catch {
    return {
      plan: null,
      reply:
        "That list exceeds session limits. Try 5 to 15 reps, 10 to 60 seconds per interval, or up to 30 minutes of cardio.",
    };
  }
}
