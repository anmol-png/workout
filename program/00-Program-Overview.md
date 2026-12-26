# Program Overview — 3-Day Full Body

> **Built for:** 26M · 82 kg · fully equipped gym · intermediate upper body, **lagging legs** ·
> 6–7 h sleep · goal = **size first**, blended with strength, athleticism and conditioning.
> **Rebuilt 26 Dec 2026** from 32 logged sessions. The previous 5-day PPLUL split is retired —
> see §1 for exactly why.

---

## 1. The split

| Day | Session | Emphasis |
|---|---|---|
| **Mon** | [Day A — Legs & Push](01-Day-A.md) | Squat · Bench · Quads · Delts |
| Tue | Rest | Walk, 8–10k steps |
| **Wed** | [Day B — Legs & Pull](02-Day-B.md) | Hinge · Pull-up · Hams · Back |
| Thu | Rest | Walk, 8–10k steps |
| Fri | Rest | Walk, 8–10k steps |
| **Sat** | [Day C — Upper](03-Day-C.md) | Chest · Back · Delts · Arms |
| Sun | Rest | Walk, 8–10k steps |

Plus **Arms & Core** as an optional fourth session, and the **Cardio & Core** block for training
around an injury. Neither is scheduled.

### Why the 5-day split was retired

Not on theory. On 32 logged sessions between 13 Aug and 23 Dec 2026:

- **Attendance was three days a week, never five.** December: 10 sessions in 23 days.
- **The Lower day was trained 0 times out of 32.** Hip thrust, Bulgarian split squat, leg
  extension, seated calf raise — prescribed for five months, performed never.
- **16 of 48 prescribed exercises had never been performed once**, including the hang power clean
  and the ab wheel. The pattern in what got skipped is consistent: anything novel or technical.
- A five-day split attended three days delivered, in December, **15.0 weekly sets to the triceps
  and 4.2 to the quads**, and trained **nothing** twice a week — most muscles got 0.9 to 1.8
  sessions. The program was written to put 39% of all work on legs. It delivered the inverse,
  because Arms was the biggest day in it at 26 sets and the one picked up with a spare session.

### Why three days fixes it

- **Split shape is not the lever.** Ramos-Campo et al., *J Strength Cond Res* 2024 (14 studies,
  392 people): with weekly sets equated, split and full-body routines produce statistically
  indistinguishable gains. Frequency is not magic either — Schoenfeld's 2016 meta-analysis
  favoured 2×/week, but his own 2019 reanalysis found no difference once volume was equated.
- **Distribution is the lever.** Three days is the only shape that fits 10+ weekly sets into every
  muscle on three sessions. Everything is now trained on two of the three days.
- **A missed session costs a third of a muscle's week, not all of it.** This matters more than
  anything else in the rebuild: the log contains a 71-day gap, 23 Sep to 3 Dec.
- **A rest day between every session.** Mon / Wed / Sat, so no session runs on the last one's
  fatigue.
- **Legs open the week**, as before and for the same reason: Monday follows two rest days, and a
  priority muscle trained last on accumulated fatigue stays lagging.
- **Day C carries no barbell legs at all**, so Saturday never interferes with Monday's squat.

---

## 2. Weekly volume — the number that actually matters

Weekly **hard sets per muscle** is the primary driver of hypertrophy. Frequency and exercise
selection mostly matter as ways to *distribute* that volume well. The productive band is roughly
**10–20 hard sets per muscle per week**; below 10 you're under-stimulating, above ~20 the return
per set collapses and the recovery cost does not.

A set counts **1.0** toward each muscle it works directly and **0.5** toward each muscle it works
as an assistant — a bench press is a chest set and half a triceps set. That's closer to the truth
than counting it fully for both (which wildly inflates arms) or ignoring the assistance entirely.
These are the exact numbers the tracker computes:

| Muscle | Sets/wk | Days | Where |
|---|---|---|---|
| **Quads** | **10** | 2 | A: squat 4 + leg press 3 · B: leg extension 3 |
| **Hamstrings** | **11** | 2 | A: leg curl 3 · B: RDL 3 + lying curl 3 · squat spillover |
| Glutes | 6.5 | 2 | RDL 3 direct · squat and leg press spillover |
| Calves | 6 | 2 | A: standing 3 · C: seated 3 |
| Chest | 10 | 2 | A: bench 4 · C: incline 3 + machine 3 |
| Back | 13.5 | 2 | B: pull-up 3 + row 3 · C: pulldown 3 + CSR 3 · RDL spillover |
| Side delts | 6 | 2 | A: shoulder press 3 · C: lateral raise 3 |
| Rear delts | 6 | 2 | B: reverse pec deck 3 + row spillover |
| Front delts | 8 | 2 | All pressing |
| Biceps | 10 | 2 | 4 direct (B, C) + every pull |
| Triceps | 10.5 | 2 | 4 direct (A, C) + every press |
| Core | 2 | 1 | Compound bracing only — direct work is on the optional days |

**63 working sets a week across three sessions**, 27.5 of them on legs. Every muscle the program
claims to train is trained **twice**, which is the single thing the old split never managed.

> **Two bands were lowered deliberately, and the code says so.** **Glutes** to 6–16, because no
> direct glute isolation survives — the hip thrust was the one prescribed, and it was performed
> zero times. The squat, leg press and RDL are real glute work but not ten sets of it, and a
> target nothing can satisfy is a warning light that is always on. **Side delts** to 6–16, because
> the shoulder injured in September is the joint whose press regressed in December (18 kg × 12
> @ RPE 8 on the 4th, × 7 @ RPE 10 ten days later).

> **Arms dropped from 26 sets to 17 on the optional day.** They still accumulate to ~10 counted
> sets each through spillover. The 26-set version is the direct reason triceps outranked quads
> nearly four to one.

> **RPE ceilings are now 8 on compounds, 9 on isolations.** 27% of every set logged was at RPE 10,
> and double progression requires the top of the range *at or below* the ceiling — so the
> increment almost never fired. The triceps pushdown sat at 30–35 kg from August to December for
> exactly this reason. Stopping 1–3 reps short matches training to failure for hypertrophy at a
> fraction of the fatigue (Refalo et al.), and strength gains peak around 2–4 reps in reserve.

---

## 3. The progression engine — double progression

Every exercise has a **rep range**. Start at the bottom.

> When you hit the **top of the rep range on all working sets at or below the target RPE**,
> add the smallest increment next session and drop back to the bottom of the range.

**Add reps first. Add load second. Always.**

Increments: **2.5 kg** on barbells · **next dumbbell pair** (usually +2 kg/hand) · **one notch**
on machines · **one plate per side** on leg press.

**Worked example — Back Squat, 4 × 5–8 @ RPE 7–8:**

| Week | Session | What happened |
|---|---|---|
| 1 | 4×5 @ 50 kg | Calibration. Confirm it lands at RPE 7. |
| 2 | 4×6 @ 50 kg | Added a rep to every set. |
| 3 | 4×7 @ 50 kg | Added another. |
| 4 | 4×8 @ 50 kg | **Top of range, all sets, RPE ≤ 8** → load goes up. |
| 5 | 4×5 @ 52.5 kg | New load, restart the rep climb. |

That's +2.5 kg/month on squat from a 50 kg start — which compounds to a meaningfully different
squat inside a year. Small repeatable jumps beat ego jumps every time.

**Stalling:** three sessions with no added reps or load on a lift → take a 10 % back-off on that
lift for one session, or rotate to its listed substitute. A stall is information, not failure.

---

## 4. RPE — how hard each set should be

RPE = **reps left in the tank.**

| RPE | Meaning |
|---|---|
| 10 | Failure — 0 reps left |
| 9 | 1 rep left |
| 8 | 2 reps left |
| 7 | 3 reps left |

**We train RPE 7–9.** Hard enough to grow, short of the grinding failure that wrecks recovery —
which matters more than usual at 6–7 h sleep.

- **Barbell compounds → RPE 7–8.** Stay 2–3 reps shy. Protects technique and joints, and taking
  a heavy squat or bench to failure costs far more recovery than the extra rep is worth.
- **Machines and isolation → RPE 9.** Low skill, stable, low joint stress. Safe to push close to
  failure, and that's where these exercises do their best work.

Training close to but not at failure captures nearly all the hypertrophy of failure training at a
fraction of the fatigue cost. On your sleep budget that trade is strongly in your favour.

---

## 5. Mesocycle — a 6-week block

| Week | Instruction |
|---|---|
| **1** | **Calibration.** Bottom of every rep range. Compounds capped at RPE 7. Find your real loads and write them down. **Do not chase progression.** |
| **2–5** | **Accumulation.** Double progression on every lift. If recovery is holding, add 1 set to Legs and Lower in weeks 3 and 5. |
| **6** | **Deload.** Half the sets, same loads, RPE ≤ 6. |

**Week 1 is not wasted.** Starting too heavy is the single most common way an intermediate program
dies in week 3 — you burn your recovery on loads you haven't earned, form degrades, and the
progression has nowhere to go. Starting light gives you four clean weeks of climbing.

**The deload is not optional.** Adaptation is realized during recovery, not during work. Skipping
week 6 doesn't get you 6 weeks of gains — it gets you a week 7 that feels like week 6 and a week 8
where the numbers go backwards.

After week 6: re-test, then start Block 2 with the new loads and rotated accessory variations
(swap the listed substitutes in). Compounds stay; accessories rotate.

---

## 6. Autoregulation — mandatory, not optional

You sleep 6–7 h. That is the binding constraint on this entire program, and some weeks will be
worse. **Grinding through a bad day is how you end up injured or stalled.**

**Trigger:** sleep < 6 h, or you rate readiness ≤ 2 out of 5.

**The cut:**
1. Drop the **last set** of every exercise.
2. Subtract **1 from every RPE target** (stop one rep earlier everywhere).
3. **Skip the finisher.**

You keep ~80 % of the stimulus for ~60 % of the fatigue. The app detects this from your sleep
entry and offers the adjusted session automatically.

**Consistency over months beats heroics on a tired Tuesday.** This is the highest-leverage rule
in the document.

---

## 7. Universals (apply to every session)

- **Warm-up: ~6–8 min.** 3–4 min easy bike, dynamic mobility for the day's pattern, then 2–3
  ramping sets on the first exercise. Ramp sets are **not** working sets — they prime the nervous
  system without adding fatigue.
- **Tempo:** ~2 s lowering, controlled lift, no bouncing. The eccentric is where a large share of
  the growth stimulus lives, and controlling it protects joints.
- **Full range of motion**, especially the stretched position. Partial reps at the top are the
  cheapest way to make a set feel hard while doing less.
- **Rest as prescribed.** 2.5–3 min on heavy compounds so you can actually apply force on the next
  set; 60–90 s on isolation. Cutting compound rest to save time costs you reps, which costs you
  the progression.
- **Log every working set.** No log → no precise overload → plateau. That's what the app is for.

---

## 8. How you'll know it's working

| Horizon | Signal |
|---|---|
| **Weekly** | The log shows added reps or load on most lifts. |
| **2–4 weeks** | A given load feels easier; you're reaching the top of rep ranges. |
| **6–8 weeks** | Clear strength jump on squat / bench / hip thrust. Visible leg development. Bulgarian split squat L/R balance evens out. |
| **12 weeks** | Bodyweight up ~2.5–4 kg at 0.2–0.4 kg/week, mostly lean. Legs no longer the obvious weak point. |

**Red flags** — persistent joint pain, reps dropping week over week, or fatigue that a rest day
doesn't touch. These mean **recovery or nutrition**, not insufficient volume. The correct response
is more sleep, more food, or a deload — never more sets.

---

## Next

- **Nutrition:** [06-Nutrition.md](06-Nutrition.md) — the actual bottleneck if you're not tracking.
- **Tracker:** [`../app/`](../app/) — logs every set, computes the progression, charts the volume.
