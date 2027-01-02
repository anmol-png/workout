# Program Overview — 5-Day Push / Pull / Legs

> **Built for:** 26M · 82 kg · fully equipped gym · intermediate upper body, **lagging legs** ·
> 6–7 h sleep · goal = **size first**, blended with strength, athleticism and conditioning.
> **Rebuilt 30 Dec 2026** from 32 logged sessions, on a commitment to train five days a week.
> The three-day full-body block it replaces lasted four days; the findings behind that rebuild are
> still what shape this one — see §1.

---

## 1. The split

| Day | Session | Emphasis |
|---|---|---|
| **Mon** | [Legs](01-Legs.md) | Squat · Quads · Hams · Calves |
| **Tue** | [Push](02-Push.md) | Chest · Delts · Triceps |
| **Wed** | [Pull](03-Pull.md) | Back · Rear Delts · Biceps |
| **Thu** | [Intervals](06-Intervals.md) | 4 hard rounds · guided · ~45 min |
| **Fri** | [Lower](04-Lower.md) | Hinge · Hams · Quads · Calves |
| **Sat** | [Upper](05-Upper.md) | Chest · Back · Delts · Arms |
| **Sun** | [Zone 2](07-Zone-2.md) | Easy walk or ride · guided · 30–60 min |

Plus the **Injury Block** for training around an injury. It is not scheduled.

### Why there are two conditioning days, and why they cost you nothing

Five lifting days leave Thursday and Sunday empty, and both now carry cardio. The reason they can
simply be *added*, rather than traded against lifting volume, is Schumann et al. (*Sports Medicine*
2022) — 43 studies, the current best evidence on concurrent training. Measured against an
identical strength-training prescription with no aerobic work, adding cardio gave **SMD −0.01 for
hypertrophy (p = 0.919)** and **−0.06 for maximal strength (p = 0.446)**. Neither is a loss. The
one real cost was **explosive** strength (−0.28, p = 0.007), and even that was confined to
same-session pairing (p = 0.043) and vanished when the two were separated by at least three hours
(p > 0.05). Modality, weekly frequency, training status and age moderated nothing.

This program trains neither explosive strength nor anything measured by a jump, and the cardio
sits on days with no lifting at all — so the single documented cost does not apply to it.

The days are kept structurally separate in the code: they prescribe **no sets of any muscle**, so
the router cannot offer one in place of a lift, cannot count one toward the week's volume, and
cannot delay a session on their account. A test sweeps 224 week states to confirm it.

### The one design decision everything else follows from

**The first three days are the complete Push/Pull/Legs.** Train Monday to Wednesday and every
muscle in the body has had one exposure and the week is coherent. Friday and Saturday are what
lift it from one exposure to two, which is where the hypertrophy evidence sits.

That ordering is not cosmetic. The log says attendance has been **three days a week since August,
never five**, with a 71-day gap in it, and the three-day rebuild of 26 Dec existed for exactly that
reason. Going to five days is the opposite bet — so the week is built to lose its last two days
without breaking. A bad week degrades to a complete PPL instead of to an incoherent fragment, and
nothing has to be rewritten when it happens.

Legs leads the week instead of Push, against the usual P/P/L ordering. Legs is the priority that
went **0 for 32 sessions** on the old Lower day and averaged **4.2 weekly sets** in December
against a 10-set floor, and Monday is the weekday with the best attendance in the log. The split is
unchanged; only its starting point is.

### What the 32 logged sessions established, and still constrain

- **Triceps ran at 15.0 weekly sets and quads at 4.2.** A separate 26-set Arms day was the biggest
  session in the program and the one picked up with a spare slot. There is no Arms day now: arm
  work is folded into Push, Pull and Upper, and triceps sit at 5 direct sets a week.
- **Rear delts averaged 2.3 weekly sets**, the lowest number in the whole log. They now get 3
  direct sets plus row spillover on two days.
- **The Lower day was trained 0 times out of 32.** The hip thrust, the Bulgarian split squat and
  the hang power clean stay retired — five months prescribed, zero performed. Lower is rebuilt
  around the RDL and the hack squat instead.
- **27% of every set logged was at RPE 10.** Ceilings are 8 on compounds, 9 on isolations, and
  double progression requires the top of the range *at or below* the ceiling — which is why the
  pushdown sat at 30–35 kg from August to December.
- **The shoulder injured in September is the joint whose press regressed in December** (18 kg × 12
  @ RPE 8 on the 4th, × 7 @ RPE 10 ten days later). Side delts are capped at 8 weekly sets and the
  shoulder press is never the first lift of a session.

### Why this shape rather than another five-day

- **Split shape is not the lever.** Ramos-Campo et al., *J Strength Cond Res* 2024 (14 studies,
  392 people): with weekly sets equated, split and full-body routines produce statistically
  indistinguishable gains. Frequency is not magic either — Schoenfeld's 2016 meta-analysis
  favoured 2×/week, but his own 2019 reanalysis found no difference once volume was equated.
- **Distribution is the lever**, and five days is what lets every muscle reach two exposures
  without any session exceeding 19 sets. PPL run three days gives one exposure each; PPL run six
  gives two but demands six. PPL + Upper/Lower is the five-day shape that gets two.
- **Lower is deliberately not a second Legs day.** Every movement in it differs from Monday's, so
  the second lower exposure four days later is fresh stimulus rather than a repeat at 70%.
- **Same-muscle sessions never sit closer than two days apart.** Legs/Lower are four days apart,
  Push/Upper four, Pull/Upper three. Legs sits the day before Push because they share nothing.
- **Upper is last on purpose** — the machine-and-cable day, the lowest joint stress of the five,
  placed where four days of accumulated fatigue make that matter most.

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
| **Quads** | **13** | 2 | Legs: squat 4 + leg press 3 + extension 3 · Lower: hack squat 3 |
| **Hamstrings** | **12** | 2 | Legs: seated curl 3 · Lower: RDL 4 + lying curl 3 · squat spillover |
| Glutes | 9 | 2 | Lower: RDL 4 direct · squat, leg press and hack spillover |
| Calves | 6 | 2 | Legs: standing 3 (gastroc) · Lower: seated 3 (soleus) |
| Chest | 13 | 2 | Push: bench 4 + incline 3 · Upper: machine press 3 + pec deck fly 3 |
| Back | 17 | 2 | Pull: pull-up 3 + barbell row 3 + cable row 3 · Upper: pulldown 3 + CSR 3 |
| Side delts | 8 | 2 | Push: shoulder press 3 + laterals 3 · Upper: machine laterals 2 |
| Rear delts | 7.5 | 2 | Pull: reverse pec deck 3 · row spillover on both days |
| Front delts | 8 | 2 | All pressing |
| Biceps | 15.5 | 2 | Pull: incline curl 3 + hammer 2 · Upper: EZ curl 3 · every pull |
| Triceps | 13.5 | 2 | Push: pushdown 3 + overhead 2 · Upper: pushdown 2 · every press |
| Core | 8 | 2 | Legs: cable crunch 3 · Lower: leg raise 3 · squat bracing |

**89 working sets a week across five lifting sessions**, 35 of them on the two leg days — 39% of
the program, against the 20% the old split actually delivered. Plus two conditioning days that
prescribe no sets at all. Every muscle is trained **twice**, and every muscle is
also covered by the Monday–Wednesday PPL on its own.

> **Two bands were lowered deliberately, and the code says so.** **Glutes** to 6–16, because no
> direct glute isolation survives — the hip thrust was the one prescribed, and it was performed
> zero times. The squat, leg press and RDL are real glute work but not ten sets of it, and a
> target nothing can satisfy is a warning light that is always on. **Side delts** to 6–16, because
> the shoulder injured in September is the joint whose press regressed in December (18 kg × 12
> @ RPE 8 on the 4th, × 7 @ RPE 10 ten days later).

> **There is no Arms day.** Arm work lives on Push, Pull and Upper, where it costs nothing extra
> because the compounds have already paid most of the bill. The 26-set standalone Arms day is the
> direct reason triceps outranked quads nearly four to one.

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

- **Nutrition:** [08-Nutrition.md](08-Nutrition.md) — the actual bottleneck if you're not tracking.
- **Tracker:** [`../app/`](../app/) — logs every set, computes the progression, charts the volume.
