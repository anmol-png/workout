# Training Program — 5-Day Push / Pull / Legs + Progress Tracker

> ### 👉 New here? Read **[START-HERE.md](START-HERE.md)** — just the steps, no theory.
> Everything else in this repo is the reasoning behind those steps.

---


A hypertrophy-led 5-day program (size first, blended with strength, athleticism and conditioning),
built around: **26M · 82 kg · fully equipped gym · intermediate upper body, lagging legs · 6–7 h
sleep.** Legs are the declared priority and get 35 of the 90 weekly working sets — 39 % of
everything you do.

---

## The week

| Day | Session | Emphasis |
|---|---|---|
| **Mon** | [Legs](program/01-Legs.md) | Squat · Quads · Hams · Calves |
| **Tue** | [Push](program/02-Push.md) | Chest · Delts · Triceps |
| **Wed** | [Pull](program/03-Pull.md) | Back · Rear Delts · Biceps |
| **Thu** | [Intervals](program/06-Intervals.md) | 4 hard rounds · guided · ~45 min |
| **Fri** | [Lower](program/04-Lower.md) | Hinge · Hams · Quads · Calves |
| **Sat** | [Upper](program/05-Upper.md) | Chest · Back · Delts · Arms |
| **Sun** | [Zone 2](program/07-Zone-2.md) | Easy walk or ride · guided · 30–60 min |

Five lifting days and two conditioning days. The conditioning days prescribe **no sets of
anything** — they are kept structurally separate, so the app never offers one in place of a lift,
never counts one toward the week's volume, and never delays a session on their account.

**The first three days are the complete Push/Pull/Legs.** Train Monday to Wednesday and every
muscle has had one exposure and the week still makes sense; Friday and Saturday lift it to two
exposures each. A bad week degrades to a coherent PPL rather than to a fragment — which matters,
because nineteen weeks of log say attendance is three days, not five.

**Rebuilt 26 Dec 2026**, from 32 logged sessions rather than from theory. The five-day PPLUL split
it replaces was attended three days a week throughout; December delivered 15 weekly sets to the
triceps and 4.2 to the quads, the Lower day was trained 0 times out of 32, and 16 of 48 prescribed
exercises had never been performed once. See
[the overview](program/00-Program-Overview.md) for the full reasoning.

Plus an **Injury Block** for training around an injury. It is not scheduled. (The old Arms day is
gone: its volume was folded into Pull and Upper, which is what stopped triceps running at 15 sets
a week while the quads got 4.)

---

## Documents

| File | What's in it |
|---|---|
| **[00-Program-Overview.md](program/00-Program-Overview.md)** | Split rationale, weekly volume table, double progression, RPE, the 6-week mesocycle, autoregulation. **Read this first.** |
| [01-Legs.md](program/01-Legs.md) · [02-Push.md](program/02-Push.md) · [03-Pull.md](program/03-Pull.md) · [04-Lower.md](program/04-Lower.md) · [05-Upper.md](program/05-Upper.md) | The five lifting sessions, with the reasoning behind every set, rep, RPE and load, plus cues and substitutes. |
| **[06-Intervals.md](program/06-Intervals.md)** · [07-Zone-2.md](program/07-Zone-2.md) | The two conditioning days — the 4 × 4 protocol and the heart-rate numbers, why cardio does not cost you muscle, and what cardio does and does not do for body fat. |
| **[08-Nutrition.md](program/08-Nutrition.md)** | Calorie and protein targets, the self-correcting bodyweight feedback loop, an India-friendly protein guide, supplements, sleep. |
| **[09-Pre-Workout.md](program/09-Pre-Workout.md)** | Energy for a 5:30pm session without wrecking sleep — the 4pm fuelling meal, caffeine timing maths, creatine and citrulline, and what to skip. |
| [`app/`](app/) | The progress tracker. |

---

## The tracker

### → **[anmol-png.github.io/workout/app](https://anmol-png.github.io/workout/app/)**

An **offline-first PWA**. Open that link on your phone, then **Share → Add to Home Screen**.
After that it launches like a native app and works with no signal at all — the whole app shell is
cached on-device by a service worker, and your training data never leaves your phone.

**What it does:** drives today's session · shows last week's numbers inline as the target to beat ·
logs weight/reps/RPE per set · computes double progression and tells you when to add weight ·
rest timer · plate calculator · strength and estimated-1RM charts · PR detection ·
weekly hard-sets-per-muscle chart · bodyweight trend against the target gain corridor ·
sleep and readiness log with automatic autoregulation prompts · JSON export/import.

**Run it locally:**
```bash
cd app && python3 -m http.server 8080   # then open http://localhost:8080
```

---

## Core principles

- **Progressive overload is the whole game.** Double progression: add reps to the top of the range,
  then add load. Every exercise, every week.
- **RPE 7–9.** Barbell compounds stay 2–3 reps shy of failure; machines and isolation go close.
- **Log every working set.** No log → no precise overload → plateau. That's what the app is for.
- **Autoregulate on bad sleep.** Under 6 h: drop the last set of everything, RPE −1, skip the
  finisher. Consistency over months beats heroics on a tired Tuesday.
- **Week 1 is calibration, week 6 is a deload.** Both are load-bearing parts of the plan.
- **Nutrition and sleep are the bottleneck**, not the training. 165 g protein, ~2,900 kcal,
  and more sleep if you can get it.

## Verifying the logic

The progression engine, plate calculator, volume maths and service-worker precache list have a
test suite — **233 assertions, no dependencies**:

```bash
tmp=$(mktemp -d) && cp -R app/. "$tmp/" && printf '{"type":"module"}' > "$tmp/package.json"
APP_DIR="$tmp/js" node tests/run.mjs; rm -rf "$tmp"
```

The copy step exists because Node needs a `{"type":"module"}` marker to load `.js` files as ES
modules, and `app/` is deliberately kept free of npm artefacts — there is no build step.

It checks, among other things, that the double-progression rule reproduces the worked example in
[00-Program-Overview.md](program/00-Program-Overview.md), that every shipped asset is in the
service worker's precache list, and that no path is root-absolute (which would silently break
offline support on a GitHub Pages subpath).

---

## Archive

[`archive/`](archive/) holds the superseded 4-day upper/lower plan (June 2026) — kept for
reference. The 5-day PPLUL plan that ran from August to December 2026 is in the git history; its
days and exercises still resolve inside the app so that the 32 sessions logged against them keep
rendering, they simply cannot be scheduled.
