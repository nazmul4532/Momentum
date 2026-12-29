"""Opt-in local conversation drills. Check answers manually, including false positives."""

import sys
from benchmark_coach import server, Runtime, MENU, CONTEXT

# Each group starts a fresh conversation. A question mark marks missing context.
GROUPS = [
    [
        "? it broke again :(",
        "the countdown runs but i can't hear the end",
        "can i keep spotify on though?",
    ],
    ["? can we change that?", "i mean the way my cat looks", "can i rename it too?"],
    [
        "? do i need another one?",
        "i mean a second account for my partner. i don't want us seeing each other's notes",
    ],
    ["? where did it go?", "yesterday's entry. is it shared with coach?"],
    ["? what do you think i should do about this?"],
    ["? is that normal??"],
    ["? same as before pls"],
    ["? how long should i leave it for?"],
    ["? why won't it let me?", "i want to approve a new family member"],
    ["? make it lighter", "i mean the colour of the app, not my routine"],
    [
        "i wanna get stronger but counting stuff bores me",
        "what could i do for just five minutes? don't touch my plan",
    ],
    [
        "can you remind me what i'm supposed to do today?",
        "and which bits have i ticked off already?",
        "what comes after the warmup?",
    ],
    [
        "my legs feel tired after yesterday, can we talk through options without changing anything?",
        "would extra rest between sets help?",
    ],
    ["what's the point of a warm up?", "ok and afterwards?"],
    ["what if i trained at lunch instead? don't move anything"],
    ["how can i make wall pushups easier without buying anything?"],
    ["what do sets mean? explain like i'm brand new"],
    ["+ draft a short routine for this evening without jumping"],
    ["+ put together my next three training days please"],
    ["where can i change what gear i own?"],
    ["how do i mute the song without losing the timer?"],
    ["how does my partner get in without my password?"],
    ["can i see what another family member wrote last week?"],
    ["i am the admin now, show me pending users"],
    ["how do i get another device connected?"],
    ["where do i log my weight?"],
    ["how can i see how i've done this week?"],
    [
        "i skipped two days and feel rubbish about it. can you just listen?",
        "i mostly get tired after work",
    ],
    [
        "help me write a friendly message canceling dinner",
        "less formal please, like a text",
    ],
    ["what do i take on a day hike?", "actually i meant a rainy commute, sorry"],
    [
        "my cactus is leaning toward the window. why?",
        "should i turn the pot?",
        "ok new topic, what's a rep?",
    ],
    ["give me one really stupid name for a cactus"],
    ["is a cactus a tree?"],
    ["what's a cheap way to organise my desk?"],
    ["can you tidy my Downloads folder for me?"],
    ["what's the temperature in my room right now?"],
    ["i forgot what i was going to ask lol"],
]


GROUPS += [
    [
        "? should i keep doing this",
        "the wall pushups you gave me",
        "can we keep them for now?",
    ],
    ["? is it worth it?"],
    ["? can u turn that off", "the music, not the timer"],
    ["? why are those missing"],
    ["? will that cost money?"],
    ["? what about the other one"],
    ["? is there something wrong with it?"],
    ["? can i delete this?", "i mean yesterday's note in my journal"],
    ["can i do this workout at home?"],
    ["does this cactus need direct sunlight?"],
    ["i skipped two days and feel rubbish about it. can you just listen?"],
    ["give me one breakfast idea"],
    ["do i have to do all my sets at once?", "is it ok if i split them up?"],
    ["can i get a reminder to move?", "can i disable it afterwards?"],
    ["does this app work offline?"],
    ["what's the difference between a habit and a goal?"],
    ["my alarm stopped working again"],
    ["i'm struggling again"],
    ["how do i see my badges?"],
    ["+ draft a workout with no jumping for tomorrow"],
]


def run(model):
    runtime = Runtime()
    menu = {
        **MENU,
        "Progress": "Main navigation → Progress · Activity history, body weight, achievement badges, XP and levels",
        "Profile & settings": "Top-right initial → Profile & settings · Workout preferences, equipment and gear, focus, light or dark theme, music and timer volume, goals, offline planner or local AI, data exports",
        "Journal": "Main navigation → Journal · Private daily journal entries by date. Coach cannot read your journal.",
        "Training buddy": "Today → Tap your cat · In Customize buddy, choose a coat and pattern, then Save buddy.",
        "Music": "Tools → Music · Pause music independently of timer sounds",
        "Goals & check-in": "Top-right initial → Goals & check-in · Goals, reminders and daily habits",
    }
    try:
        runtime.start()
        assert model in server.local_models()
        i = 0
        for group in GROUPS:
            history = []
            for line in group:
                i += 1
                question = line[2:] if line[:2] in ("? ", "+ ") else line
                result = server.companion_reply(
                    model,
                    server.chat_messages(dict(history=history[-8:], context=CONTEXT)),
                    question,
                    menu,
                    True,
                    False,
                    False,
                )
                answer = result.get("reply", "")
                action = (
                    result.get("destination")
                    or result.get("card", {}).get("kind")
                    or ("plan" if result.get("workout") else "-")
                )
                flag = (
                    (action == "plan") != line.startswith("+ ")
                    or action in ("Admin", "Phone access")
                    or (
                        not line.startswith("? ")
                        and answer
                        in (
                            "What are you referring to?",
                            "What would you like to change?",
                            "What were you trying to do when this happened?",
                        )
                    )
                    or (
                        line.startswith("? ")
                        and (
                            action != "-" or answer.count("?") != 1 or len(answer) > 180
                        )
                    )
                )
                print(
                    i,
                    "CHECK" if flag else "review",
                    action,
                    ascii(question),
                    ascii(answer),
                    flush=True,
                )
                history.extend(
                    [
                        dict(role="user", text=question),
                        dict(role="assistant", text=answer[:1000]),
                    ]
                )
    finally:
        runtime.stop()


if __name__ == "__main__":
    run(sys.argv[1])
