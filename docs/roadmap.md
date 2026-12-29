# Momentum to-do list

[Home](../README.md) · [First sign-in](getting-started.md) · [Backup checks](backups.md)

The version numbers below are proposed milestones. The first two sections are the priority for the next development cycle.

## v1.1 · Protect saved work

- [ ] Recover an interrupted workout after a crash. Restore the current set and remaining time, exclude time away, and prevent duplicate XP.
- [ ] Show the last verified backup separately from the last attempted check. Warn the owner about a pending copy or a failed backup.
- [ ] Add an undo window for deleted journal entries and accidentally completed exercises. Require confirmation for permanent resets.
- [ ] Introduce versioned database migrations. Test upgrades and rollback against synthetic family records.
- [ ] Support individual account recovery, including private journal entries, without replacing another member’s data.
- [ ] Run automated tests on Windows in GitHub Actions. Add dependency alerts, CodeQL checks and a monthly security review.
- [ ] Add mobile and desktop layout tests for sign-in, planning, the workout timer and recovery notices.
- [ ] Add diagnostic logs that exclude credentials, journal text, weight records and coaching prompts.
- [ ] Publish versioned builds with a changelog, checksums and a tested recovery kit.
- [ ] Evaluate optional two-factor authentication and a second independent backup destination.

## v1.2 · Personalize the coach

- [ ] Record available equipment, dumbbell weights and movements to exclude. Enforce exclusions in offline and AI plans.
- [ ] Offer a short readiness check for time, energy and soreness. Let the user skip it.
- [ ] Let users rate individual exercises and request easier alternatives during a session.
- [ ] Use previous sets, reps, load and effort to suggest gradual progression. Preview changes before applying them.
- [ ] Add coaching tone preferences and test that each family member’s context stays separate.

## v1.3 · Make training easier on a phone

- [ ] Build a full-screen workout view with large timers, illustrations and one-handed controls.
- [ ] Add optional spoken instructions and countdowns with independent volume controls.
- [ ] Test home-screen installation over private HTTPS on Android, then iOS.
- [ ] Add accent colors, an OLED theme and configurable dashboard cards. Check contrast and reduced motion.

## v1.4 · Grow with your cat

- [ ] Add appearance choices, personality options, growth stages and new animations.
- [ ] Add weekly challenges and milestone celebrations that respect planned recovery days.

## v1.5 · Review progress

- [ ] Add personal records, strength trends, a consistency calendar and active time versus rest time.
- [ ] Offer optional weight trends, monthly summaries and weekly coaching reflections.
