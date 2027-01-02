/**
 * program.js — THE PROGRAM AS DATA. Single source of truth.
 *
 * Everything the app does derives from this file: the logger renders from it, the progression
 * engine reads `repRange`/`rpeTarget`/`increment` from it, and the weekly-volume chart sums
 * `muscles.primary` across it. Change the program here and the whole app follows.
 *
 * Set counting for volume: a set counts 1.0 toward each PRIMARY muscle and 0.5 toward each
 * SECONDARY. That's the standard convention for "hard sets per muscle" — a bench press is a
 * chest set and half a triceps set, which is closer to the truth than counting it as neither
 * or as a full set for both.
 */

export const MUSCLES = [
  'quads', 'hamstrings', 'glutes', 'calves',
  'chest', 'back', 'sideDelts', 'rearDelts', 'frontDelts',
  'biceps', 'triceps', 'core',
];

export const MUSCLE_LABELS = {
  quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', calves: 'Calves',
  chest: 'Chest', back: 'Back', sideDelts: 'Side Delts', rearDelts: 'Rear Delts',
  frontDelts: 'Front Delts', biceps: 'Biceps', triceps: 'Triceps', core: 'Core',
};

/** Weekly hard-set targets from program/00-Program-Overview.md. Used as the chart's target band. */
export const VOLUME_TARGETS = {
  quads: [10, 20], hamstrings: [10, 20], calves: [6, 12],
  // The glute band is lower than the others on purpose. The program carries no direct glute
  // isolation any more: the hip thrust and the Bulgarian split squat were prescribed for five
  // months and performed zero times out of 32 sessions, so they were retired rather than kept as
  // decoration. What remains is the squat, the leg press and the RDL — which is real glute work,
  // but it is not 10 sets of it, and a band nothing can satisfy is not a target, it is a warning
  // light that is always on.
  glutes: [6, 16],
  chest: [10, 20], back: [10, 20], rearDelts: [6, 12],
  // Side delts sit at the low end deliberately. The shoulder was injured in September and the
  // overhead press is the lift that regressed afterwards (18 kg x 12 @ RPE 8 on 4 Dec, x 7 @ RPE
  // 10 ten days later). Six direct sets across two days, plus the spillover from every press, is
  // what that joint gets until it has been pain-free for a block. The Arms day is there to add to.
  sideDelts: [6, 16],
  // Arms and front delts carry heavy spillover from every press and pull, so their bands sit
  // higher than their direct-set count would suggest — 8 direct sets lands near 16 counted.
  frontDelts: [4, 14], biceps: [8, 18], triceps: [8, 18], core: [3, 10],
};

/** Increment types → how much load to add when double progression fires. */
export const INCREMENT = {
  BARBELL: 2.5,      // smallest pair of plates worth adding
  DUMBBELL: 2,       // per hand — next pair up in most gyms
  MACHINE: 5,        // roughly one notch/plate on a stack
  LEGPRESS: 10,      // a plate per side
  BODYWEIGHT: 2.5,   // added via dip belt
};

/**
 * The week.
 *
 * Three scheduled days, not five. This is the single change the logs most demanded: across 32
 * sessions the attendance rate is three a week, and a five-day split attended three days a week
 * delivered 4 weekly sets to the quads and 15 to the triceps. Layout is not the lever — a
 * volume-equated meta-analysis (Ramos-Campo 2024, 14 studies) finds split and full-body routines
 * indistinguishable — but DISTRIBUTION is, and three days is the only shape that gets every
 * muscle trained twice on the attendance that actually happens.
 *
 * A missed session now costs a third of a muscle's week instead of all of it.
 */
export const DAYS = [
  // Push / Pull / Legs, five days. The first three ARE the complete PPL: train only Monday to
  // Wednesday and every muscle in the body has had one exposure and the week is coherent. Friday
  // and Saturday are what lift it to two exposures each, which is where the hypertrophy evidence
  // sits. That ordering is the whole design — on a three-day week nothing has to be rewritten,
  // because the three days that survive are the three that were always the anchor.
  //
  // Legs leads the week instead of Push, against the usual P/P/L ordering. Legs is the day that
  // went untrained 0 times out of 32 sessions on the old split, and Monday is the day with the
  // best attendance in the log. The split is unchanged; only its starting point is.
  { key: 'legs',  name: 'Legs',  code: 'L',   subtitle: 'Squat · Quads · Hams · Calves',  weekday: 1, doc: '01-Legs.md' },
  { key: 'push',  name: 'Push',  code: 'PSH', subtitle: 'Chest · Delts · Triceps',        weekday: 2, doc: '02-Push.md' },
  { key: 'pull',  name: 'Pull',  code: 'PUL', subtitle: 'Back · Rear Delts · Biceps',     weekday: 3, doc: '03-Pull.md' },
  { key: 'lower', name: 'Lower', code: 'LWR', subtitle: 'Hinge · Hams · Quads · Calves',  weekday: 5, doc: '04-Lower.md' },
  { key: 'upper', name: 'Upper', code: 'UPR', subtitle: 'Chest · Back · Delts · Arms',    weekday: 6, doc: '05-Upper.md' },
  //
  // CONDITIONING. Two days that carry no resistance volume at all, and that distinction is
  // structural rather than cosmetic: `isLiftingDay` excludes them, so the router never offers
  // one in place of a lift, never counts one toward the week's sets, and never blocks a session
  // on their account. They sit on the two weekdays the lifting week leaves empty.
  //
  // They exist because cardiorespiratory fitness is not a nice-to-have. Mandsager et al. (JAMA
  // Netw Open 2018) followed 122,007 treadmill-tested adults over 1.1 million person-years:
  // below-average versus above-average fitness carried an adjusted hazard ratio of 1.41 for
  // all-cause mortality — the same number they measured for smoking (1.41) and larger than
  // coronary artery disease (1.29). Low versus elite was 5.04, with no upper limit of benefit
  // found. Nothing in the resistance program touches that, and five lifting days do not either.
  //
  // The reason they can simply be ADDED, rather than traded against lifting volume, is Schumann
  // et al. (Sports Med 2022) — 43 studies, the current best evidence on concurrent training.
  // Against strength training alone, adding aerobic work gave SMD -0.01 for hypertrophy
  // (p = 0.919) and -0.06 for maximal strength (p = 0.446). Neither is a loss. The one real cost
  // was EXPLOSIVE strength (-0.28, p = 0.007), and even that was confined to same-session pairing
  // (p = 0.043) and vanished when the two were separated by at least 3 h (p > 0.05). Modality
  // (cycling vs running), weekly frequency, training status and age all failed to moderate
  // anything. This program trains neither explosive strength nor anything measured by a
  // countermovement jump, so the single documented cost does not apply to it.
  { key: 'intervals', name: 'Intervals', code: 'INT', subtitle: '4 hard rounds · ~45 min', weekday: 4, conditioning: true, doc: '06-Intervals.md' },
  { key: 'zone2',     name: 'Zone 2',    code: 'Z2',  subtitle: 'Easy walk or ride · 30–60 min',  weekday: 0, conditioning: true, doc: '07-Zone-2.md' },
  // A layoff block, not a session you add to the week. Pin it to any three days while an injury
  // keeps you off the main program. Renamed from "Cardio & Core": there are real cardio days in
  // the week now, and two things called cardio is one too many.
  { key: 'recover', name: 'Injury Block', code: 'INJ', subtitle: 'Shoulder-free core · easy walk', weekday: null, optional: true },
];

/**
 * The resistance-training sessions the week schedules — the days the router routes between.
 *
 * One definition, used by the router, the views and the tests, because the old idiom for this was
 * `d.weekday && !d.optional` scattered across all three. That has a bug in it: weekday 0 is
 * Sunday and is also falsy, so the moment a session landed on a Sunday it would silently drop out
 * of every one of those filters. Zone 2 is on a Sunday.
 */
export const isLiftingDay = (d) => d.weekday != null && !d.optional && !d.conditioning;

/** True for a day that trains the heart and lungs and carries no prescribed sets of anything. */
export const isConditioningDay = (d) => !!d.conditioning;

/**
 * Exercises, in session order.
 *
 * supersetGroup: exercises sharing a letter are performed back-to-back. The UI groups them and
 * the rest timer only fires after the LAST exercise in the group.
 * restSec applies after the set (or after the whole superset round).
 */
export const EXERCISES = [
  // ------------------------------------------ LEGS  (Monday)
  // Squat-dominant. The lagging priority gets the freshest day of the week.
  {
    id: 'back-squat', day: 'legs', order: 'A', name: 'Barbell Back Squat',
    muscles: { primary: ['quads'], secondary: ['glutes', 'hamstrings', 'core'] },
    sets: 4, repRange: [5, 8], rpe: [7, 8], restSec: 180,
    increment: INCREMENT.BARBELL, unit: 'barbell', startLoad: 45,
    cues: [
      'Brace like you’re about to be punched. Big breath, hold it.',
      'Sit BETWEEN the hips. Knees track over toes.',
      'At least parallel — hip crease level with the knee. Depth is non-negotiable.',
      'Drive the floor away. Hips and shoulders rise together.',
    ],
    substitutes: ['Front Squat', 'Hack Squat', 'Safety Bar Squat'],
  },
  {
    id: 'leg-press', day: 'legs', order: 'B', name: 'Leg Press',
    muscles: { primary: ['quads'], secondary: ['glutes'] },
    sets: 3, repRange: [10, 15], rpe: [8, 9], restSec: 120,
    increment: INCREMENT.LEGPRESS, unit: 'machine', startLoad: 100,
    cues: [
      'Feet shoulder-width, mid-platform.',
      'Lower to ~90° — or stop before the lower back rounds off the pad.',
      'FULL range. Quarter reps with more plates is how this exercise gets wasted.',
      'Machines vary wildly — chase the RPE, not the number.',
    ],
    substitutes: ['Hack Squat', 'Pendulum Squat', 'Walking Lunges', 'Bulgarian Split Squat'],
  },
  {
    id: 'leg-extension', day: 'legs', order: 'C1', supersetGroup: 'C', name: 'Leg Extension',
    muscles: { primary: ['quads'], secondary: [] },
    sets: 3, repRange: [12, 15], rpe: [8, 9], restSec: 20,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: null,
    cues: [
      'The only exercise here that targets rectus femoris — squats leave it partly shortened.',
      'Hard 1s squeeze at full extension. Controlled negative, no slamming.',
      'Knees complaining? Lighter and slower, don’t drop it.',
    ],
    substitutes: ['Hack Squat', 'Sissy Squat'],
  },
  {
    id: 'seated-leg-curl', day: 'legs', order: 'C2', supersetGroup: 'C', name: 'Seated Leg Curl',
    muscles: { primary: ['hamstrings'], secondary: [] },
    sets: 3, repRange: [10, 15], rpe: [8, 9], restSec: 90,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: null,
    cues: [
      'Seated (hip flexed) = more hamstring stretch than lying. Evidence favours it.',
      'Squeeze hard, SLOW 2–3s release. Hips stay down.',
    ],
    substitutes: ['Lying Leg Curl', 'Nordic Curl'],
  },
  {
    id: 'standing-calf-raise', day: 'legs', order: 'D1', supersetGroup: 'D', name: 'Standing Calf Raise',
    muscles: { primary: ['calves'], secondary: [] },
    sets: 3, repRange: [10, 15], rpe: [8, 9], restSec: 20,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: null,
    cues: [
      'Tempo IS the exercise: 2s stretch at the bottom, 1s pause at the top.',
      'Straight knee = gastrocnemius. Full range. No bouncing.',
    ],
    substitutes: ['Smith Machine Calf Raise', 'Leg Press Calf Raise'],
  },
  {
    id: 'arms-cable-crunch', day: 'legs', order: 'D2', supersetGroup: 'D', name: 'Cable Crunch',
    muscles: { primary: ['core'], secondary: [] },
    sets: 3, repRange: [10, 15], rpe: [8, 9], restSec: 75,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 25,
    cues: [
      'The ONLY ab exercise here that loads progressively — a stack means double progression works',
      'on abs exactly as it does on a bench press. This is the one that actually builds them.',
      'Round the spine down toward the knees. Hips do not move; this is not a bow.',
    ],
    substitutes: ['Machine Crunch', 'Decline Sit-up', 'Weighted Crunch'],
  },
  // ------------------------------------------ PUSH  (Tuesday)
  {
    id: 'bench-press', day: 'push', order: 'A', name: 'Barbell Bench Press',
    muscles: { primary: ['chest'], secondary: ['triceps', 'frontDelts'] },
    sets: 4, repRange: [5, 8], rpe: [7, 8], restSec: 165,
    increment: INCREMENT.BARBELL, unit: 'barbell', startLoad: 50,
    cues: [
      'Shoulder blades back and DOWN, pinned to the bench.',
      'Bar to lower chest/sternum, elbows ~45–60° from the torso.',
      '2s down, drive up. Feet planted, slight upper-back arch.',
      'Use safety pins or a spotter. Always.',
    ],
    substitutes: ['Dumbbell Bench Press', 'Machine Chest Press'],
  },
  {
    id: 'incline-db-press', day: 'push', order: 'B', name: 'Incline DB Press (30°)',
    muscles: { primary: ['chest'], secondary: ['frontDelts', 'triceps'] },
    sets: 3, repRange: [8, 12], rpe: [7, 8], restSec: 120,
    increment: INCREMENT.DUMBBELL, unit: 'dumbbell', startLoad: 25,
    cues: [
      '30° incline — steeper turns it into a shoulder press.',
      'Control down to a real chest stretch. Don’t clang at the top.',
    ],
    substitutes: ['Incline Barbell Press', 'Incline Machine Press', 'Weighted Dip'],
  },
  {
    id: 'db-shoulder-press', day: 'push', order: 'C', name: 'Seated DB Shoulder Press',
    muscles: { primary: ['frontDelts', 'sideDelts'], secondary: ['triceps'] },
    sets: 3, repRange: [8, 12], rpe: [7, 8], restSec: 120,
    increment: INCREMENT.DUMBBELL, unit: 'dumbbell', startLoad: 15,
    cues: [
      'Press slightly in front of the head, never behind.',
      'Lower to ~shoulder height. Ribs down — don’t arch to finish.',
    ],
    substitutes: ['Machine Shoulder Press', 'Standing Barbell OHP'],
  },
  {
    id: 'db-lateral-raise', day: 'push', order: 'D1', supersetGroup: 'D', name: 'DB Lateral Raise',
    muscles: { primary: ['sideDelts'], secondary: [] },
    sets: 3, repRange: [12, 20], rpe: [8, 9], restSec: 15,
    increment: INCREMENT.DUMBBELL, unit: 'dumbbell', startLoad: 9,
    cues: [
      'Lead with the elbow, stop at shoulder height. Slow negative.',
      'Go lighter than your ego wants — most over-loaded exercise in any gym.',
    ],
    substitutes: ['Cable Lateral Raise', 'Machine Lateral Raise'],
  },
  {
    id: 'cable-overhead-ext', day: 'push', order: 'D2', supersetGroup: 'D', name: 'Cable Overhead Triceps Ext',
    muscles: { primary: ['triceps'], secondary: [] },
    // THREE sets, and the pushdown below dropped to two to pay for them. Maeo et al. (Eur J Sport
    // Sci 2022) trained one arm overhead and one with the arm by the side, same cable, same reps:
    // the long head grew 28.5% overhead against 19.6% neutral, on LOWER absolute loads. The long
    // head crosses the shoulder, so only the overhead position puts it under stretch, and it is
    // the largest of the three heads. The pushdown cannot reach it in that position at all.
    sets: 3, repRange: [10, 15], rpe: [8, 9], restSec: 75,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 17.5,
    cues: [
      'The load will feel light next to a pushdown. That is the point — it is lighter BECAUSE the',
      'long head is stretched, and that is the position it grows in. Do not chase the number.',
      'Elbows forward and fixed, upper arms beside the ears. Deep stretch, full lockout.',
      'If the shoulder complains overhead, use a lower cable and lean away instead of going',
      'straight overhead — same stretch on the long head, less shoulder flexion.',
    ],
    substitutes: ['EZ-Bar Skullcrusher', 'DB Overhead Extension', 'Cross-body Cable Extension'],
  },
  {
    // TWO sets. It lost one to the overhead extension above, which reaches the long head in a
    // stretched position that this movement cannot. The pushdown stays because the lateral and
    // medial heads do not need a stretch to grow and this is the safest way to take them to
    // failure — but it is no longer the bigger of the two.
    id: 'triceps-pushdown', day: 'push', order: 'E', name: 'Cable Triceps Pushdown',
    muscles: { primary: ['triceps'], secondary: [] },
    sets: 2, repRange: [10, 15], rpe: [8, 9], restSec: 60,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 25,
    cues: [
      'Upper arms pinned to your sides. Full lockout.',
      'Zero risk here — take the last set to true failure.',
    ],
    substitutes: ['Bench Dips', 'Single-arm Pushdown', 'Overhead Rope Triceps Ext'],
  },
  // ----------------------------------------- PULL  (Wednesday)
  {
    id: 'pull-up', day: 'pull', order: 'A', name: 'Weighted Pull-up',
    muscles: { primary: ['back'], secondary: ['biceps'] },
    sets: 3, repRange: [5, 8], rpe: [8, 8], restSec: 150,
    increment: INCREMENT.BODYWEIGHT, unit: 'bodyweight', startLoad: 0,
    cues: [
      'Full dead hang each rep. Drive elbows down toward the ribs.',
      'No kipping. 2s descent.',
      'Under 6 clean reps? Swap to Lat Pulldown 4×8–12.',
    ],
    substitutes: ['Lat Pulldown', 'Assisted Pull-up'],
  },
  {
    id: 'barbell-row', day: 'pull', order: 'B', name: 'Barbell Row',
    muscles: { primary: ['back'], secondary: ['rearDelts', 'biceps'] },
    sets: 3, repRange: [8, 12], rpe: [8, 8], restSec: 120,
    increment: INCREMENT.BARBELL, unit: 'barbell', startLoad: 45,
    cues: [
      'Hinge ~45°, back FLAT, brace hard.',
      'Bar to lower ribs. Elbows back, squeeze the blades.',
      'If your torso angle changes mid-set, it’s too heavy.',
    ],
    substitutes: ['Chest-Supported Row', 'Pendlay Row', 'Single-arm DB Row'],
  },
  {
    id: 'seated-cable-row', day: 'pull', order: 'C', name: 'Seated Cable Row (neutral)',
    muscles: { primary: ['back'], secondary: ['rearDelts', 'biceps'] },
    sets: 3, repRange: [10, 15], rpe: [8, 8], restSec: 120,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 50,
    cues: [
      'Let the shoulder blades protract fully at the front — real stretch.',
      'Don’t lean back past vertical to finish the rep.',
    ],
    substitutes: ['Chest-Supported Machine Row', 'Single-arm Cable Row', 'Barbell Row'],
  },
  {
    id: 'reverse-pec-deck', day: 'pull', order: 'D1', supersetGroup: 'D', name: 'Reverse Pec Deck',
    muscles: { primary: ['rearDelts'], secondary: [] },
    sets: 3, repRange: [15, 20], rpe: [8, 9], restSec: 20,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 20,
    cues: [
      'Pull with the ELBOWS, not the hands. Slight fixed arm bend.',
      'Feel it in your traps? Go lighter.',
      'Best shoulder insurance against all the pressing.',
    ],
    substitutes: ['Face Pull', 'Bent-over DB Reverse Fly'],
  },
  {
    id: 'incline-db-curl', day: 'pull', order: 'D2', supersetGroup: 'D', name: 'Incline DB Curl',
    muscles: { primary: ['biceps'], secondary: [] },
    sets: 3, repRange: [8, 12], rpe: [8, 9], restSec: 85,
    increment: INCREMENT.DUMBBELL, unit: 'dumbbell', startLoad: 12,
    cues: [
      'Incline puts the upper arm behind the torso = biceps under stretch.',
      'Elbows stay back. Full extension at the bottom — that’s the point.',
    ],
    substitutes: ['DB Curl', 'Cable Curl', 'Cable Rope Hammer Curl'],
  },
  {
    id: 'arms-hammer-curl', day: 'pull', order: 'E', name: 'Cable Rope Hammer Curl',
    muscles: { primary: ['biceps'], secondary: [] },
    sets: 2, repRange: [10, 15], rpe: [8, 9], restSec: 90,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 22.5,
    cues: [
      'Neutral grip hits the brachialis, which sits under the biceps and pushes it up.',
      'Elbows fixed at your sides.',
    ],
    substitutes: ['DB Hammer Curl'],
  },
  // ----------------------------------------- LOWER  (Friday)
  // Hinge-dominant, and deliberately not a second Legs day: different movements, so the
  // second lower exposure is fresh stimulus rather than a repeat of Monday at 70%.
  {
    id: 'rdl', day: 'lower', order: 'A', name: 'Romanian Deadlift',
    muscles: { primary: ['hamstrings', 'glutes'], secondary: ['back'] },
    sets: 4, repRange: [6, 10], rpe: [7, 8], restSec: 150,
    increment: INCREMENT.BARBELL, unit: 'barbell', startLoad: 50,
    cues: [
      'SOFT knees, not bent. This is a hinge, not a squat.',
      'Push the HIPS back — the bar lowering is a consequence.',
      'Bar stays close to the legs. Back flat — NEVER rounded.',
      'Lower to a strong hamstring stretch. Don’t chase depth by rounding.',
    ],
    substitutes: ['Conventional Deadlift', 'Trap-Bar Deadlift', 'Dumbbell RDL', 'Good Morning', '45° Back Extension'],
  },
  {
    id: 'hack-squat', day: 'lower', order: 'B', name: 'Hack Squat',
    muscles: { primary: ['quads'], secondary: ['glutes'] },
    sets: 3, repRange: [10, 15], rpe: [8, 9], restSec: 120,
    increment: INCREMENT.LEGPRESS, unit: 'machine', startLoad: null,
    cues: [
      'The quad exposure on the hinge day — a squat pattern with the spine supported, so it costs',
      'far less than a second barbell squat four days after the first one.',
      'Feet low and close on the platform: that is what makes it a quad lift rather than a leg press.',
      'Full depth, heels flat. Control down, drive up. Do not bounce out of the hole.',
      'No hack machine: pendulum squat, a close-stance leg press, or a Smith machine squat.',
    ],
    substitutes: ['Pendulum Squat', 'Smith Machine Squat', 'Leg Press (close stance)', 'Goblet Squat', 'Walking Lunges'],
  },
  {
    id: 'lying-leg-curl', day: 'lower', order: 'C1', supersetGroup: 'C', name: 'Lying Leg Curl',
    muscles: { primary: ['hamstrings'], secondary: [] },
    sets: 3, repRange: [8, 12], rpe: [8, 9], restSec: 20,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: null,
    cues: [
      'Lying (hip extended) emphasizes a different part than Wednesday’s seated curl.',
      'Hips stay DOWN on the pad. Slow 2–3s negative — that’s the injury-proofing part.',
    ],
    substitutes: ['Seated Leg Curl', 'Nordic Curl'],
  },
  {
    id: 'seated-calf-raise', day: 'lower', order: 'C2', supersetGroup: 'C', name: 'Seated Calf Raise',
    muscles: { primary: ['calves'], secondary: [] },
    sets: 3, repRange: [12, 20], rpe: [8, 9], restSec: 90,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: null,
    cues: [
      'Bent knee = SOLEUS, the muscle under the gastroc. Only way to load it.',
      'Overwhelmingly slow-twitch — needs the higher reps. Full stretch, no bouncing.',
    ],
    substitutes: ['Leg Press Calf Raise (bent knee)'],
  },
  {
    id: 'arms-leg-raise', day: 'lower', order: 'D', name: 'Hanging Leg Raise',
    muscles: { primary: ['core'], secondary: [] },
    sets: 3, repRange: [8, 15], rpe: [8, 9], restSec: 60,
    increment: INCREMENT.BODYWEIGHT, unit: 'bodyweight', startLoad: 0,
    cues: [
      'CURL THE PELVIS toward the ribs. If you only lift the legs, that is hip flexors, not abs.',
      'Swinging means it is too hard — do knee raises until you can control it.',
      'Once you clear 15 clean reps, hold a dumbbell between your feet.',
    ],
    substitutes: ['Hanging Knee Raise', 'Captain’s Chair Knee Raise', 'Lying Leg Raise'],
  },
  // ----------------------------------------- UPPER  (Saturday)
  // The machine-and-cable day. Lowest joint stress of the five, placed after four days of
  // training for exactly that reason.
  {
    id: 'machine-chest-press', day: 'upper', order: 'A', name: 'Machine Chest Press',
    muscles: { primary: ['chest'], secondary: ['triceps', 'frontDelts'] },
    sets: 3, repRange: [10, 15], rpe: [8, 9], restSec: 120,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 45,
    cues: [
      'Stabilized = all the effort goes to the chest, and RPE 9 is safe with no spotter.',
      'Full range, squeeze at peak. Don’t shrug the shoulders forward.',
    ],
    substitutes: ['Pec Deck Fly', 'Cable Fly'],
  },
  // The chest addition, and the reason is arithmetic before it is anything else. Chest was the
  // lowest-volume muscle in the program at 10 weekly sets — the exact floor of its band — while
  // back sat at 17 and biceps at 15.5. Schoenfeld, Ogborn & Krieger (J Sports Sci 2017, 34
  // treatment groups across 15 studies) meta-regressed weekly sets against muscle size and found
  // a graded dose-response: each additional weekly set was worth +0.37% (p = 0.002), and the gap
  // between a study's higher- and lower-volume arms came to 3.9%. Parking a muscle on the floor
  // of its band is leaving that on the table, and it is also what the athlete reported feeling —
  // one chest movement on this day, and it did not land.
  //
  // A FLY, not a second press, for two reasons. The week already carries three pressing patterns
  // (bench, incline DB, machine chest press) and the shoulder injured in September does not need
  // a fourth; a fly loads the chest through adduction and asks almost nothing of the front delt.
  // And it is SUPERSET with the pulldown rather than run straight: the 2025 Sports Medicine meta
  // of 19 superset studies found agonist-antagonist pairs allow MORE reps (SMD 0.68, p = 0.01)
  // while pairs sharing biomechanics lose volume load (SMD -1.08, p < 0.01). Chest against back
  // is the textbook case of the first, so these three sets cost ~3 min, not ~10.
  {
    id: 'machine-chest-fly', day: 'upper', order: 'B1', supersetGroup: 'B', name: 'Pec Deck Fly',
    muscles: { primary: ['chest'], secondary: ['frontDelts'] },
    sets: 3, repRange: [10, 15], rpe: [8, 9], restSec: 20,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: null,
    cues: [
      'Seat height so the handles sit at CHEST height, not up by the shoulders.',
      'Elbows slightly bent, and that bend NEVER changes. If it opens and closes you are pressing.',
      'Squeeze the handles together and hold a beat at the middle. The squeeze is the rep.',
      'SHOULDER RULE: open the arms only to where the chest stretches, NOT to where the front of',
      'the joint pulls. A short painless range beats a big one that costs you a week.',
      'Then straight into the pulldown — 20 s here, the real rest comes after that.',
    ],
    substitutes: ['Cable Fly', 'Machine Chest Fly', 'Incline Cable Fly', 'DB Fly'],
  },
  {
    id: 'lat-pulldown', day: 'upper', order: 'B2', supersetGroup: 'B', name: 'Lat Pulldown (medium pronated)',
    muscles: { primary: ['back'], secondary: ['biceps'] },
    sets: 3, repRange: [8, 12], rpe: [8, 8], restSec: 120,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 30,
    cues: [
      'MEDIUM grip, about 1.5x shoulder width — not the far end of the bar. Andersen et al. (JSCR',
      '2014) measured 6RM at narrow, medium and wide: narrow and medium both moved more load than',
      'wide (80 vs 77 kg, p = 0.02) with identical lat activation. Wide grip costs you load and',
      'returns nothing. Anything between 1x and 2x shoulder width trains the lat the same.',
      'PRONATED, not underhand — a pronated grip shows higher lat activity than supinated.',
      'Slight backward lean ~15°, held CONSTANT — don’t row it.',
      'Drive the elbows down. Full stretch at the top.',
      'This one carries the round rest: fly, 20 s, pulldown, then the full 2 min before going again.',
    ],
    substitutes: ['Neutral-grip Pulldown', 'Wide-grip Pulldown', 'Pull-up'],
  },
  {
    id: 'chest-supported-row', day: 'upper', order: 'C1', supersetGroup: 'C', name: 'Chest-Supported Row',
    muscles: { primary: ['back'], secondary: ['rearDelts', 'biceps'] },
    sets: 3, repRange: [10, 15], rpe: [8, 9], restSec: 20,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 36,
    cues: [
      'Chest pad removes the lower back entirely — no spinal fatigue two days before Lower.',
      'Peeling off the pad? Too heavy.',
    ],
    substitutes: ['Single-arm High Row', 'Chest-Supported High Row', 'T-Bar Row', 'Seal Row', 'Machine Row', 'Single-arm Cable Row'],
  },
  {
    id: 'machine-lateral-raise', day: 'upper', order: 'C2', supersetGroup: 'C', name: 'Machine Lateral Raise',
    muscles: { primary: ['sideDelts'], secondary: [] },
    sets: 2, repRange: [12, 20], rpe: [8, 9], restSec: 90,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: null,
    cues: [
      'TWO sets, not three, and that is the shoulder cap talking — see VOLUME_TARGETS.sideDelts.',
      'Machine over dumbbells here on purpose: the path is fixed, so a tired delt on day five',
      'cannot cheat the rep with a shrug or a swing.',
      'Pad against the arm, not the wrist. Lead with the elbow. Stop at shoulder height.',
      'Any pain in the front of the joint, stop the set. This lift is not worth a flare-up.',
    ],
    substitutes: ['DB Lateral Raise', 'Cable Lateral Raise', 'Leaning DB Lateral Raise'],
  },
  {
    id: 'ez-bar-curl', day: 'upper', order: 'D1', supersetGroup: 'D', name: 'EZ-Bar Curl',
    muscles: { primary: ['biceps'], secondary: [] },
    // 2 sets, not 3: the biceps already take ~10 sets/week between Pull's direct work and the
    // spillover from every row and pulldown. Arms don't need a third set here more than legs
    // need the recovery.
    sets: 3, repRange: [10, 15], rpe: [8, 9], restSec: 15,
    increment: INCREMENT.BARBELL, unit: 'barbell', startLoad: 27.5,
    cues: [
      'Angled grip spares the wrists and lets you load heavier than DB curls.',
      'Elbows pinned. No leaning back. Full extension.',
    ],
    substitutes: ['Barbell Curl', 'Cable Curl', 'Cable Rope Hammer Curl'],
  },
  {
    id: 'arms-pushdown', day: 'upper', order: 'D2', supersetGroup: 'D', name: 'Triceps Pushdown (rope)',
    muscles: { primary: ['triceps'], secondary: [] },
    sets: 2, repRange: [10, 15], rpe: [8, 9], restSec: 75,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 25,
    cues: [
      'Third triceps movement, and the one that trains the SHORT head — the overhead extension',
      'trains the long head, close-grip trains both. That is the full set of angles.',
      'Spread the rope at the bottom. Elbows pinned to your ribs.',
    ],
    substitutes: ['Single-arm Pushdown', 'Straight-bar Pushdown', 'Bench Dips'],
  },
  // ---------------------------------------- CARDIO & CORE (injury block / optional)
  {
    id: 'rec-leg-raise', day: 'recover', order: 'A', name: 'Lying Leg Raise',
    muscles: { primary: ['core'], secondary: [] },
    sets: 3, repRange: [10, 15], rpe: [8, 9], restSec: 60,
    increment: INCREMENT.BODYWEIGHT, unit: 'bodyweight', startLoad: 0,
    cues: [
      'FIRST, because it is the one that falls apart when you are tired — control is the whole lift.',
      'Lying on your back, hands flat beside you. No hanging, so the shoulder carries nothing.',
      'Press the lower back INTO the floor and keep it there. If it arches, the set is over.',
      'Lower slowly to just above the floor. That half is the work; dropping the legs is not.',
      'TOO HARD? Bend the knees to 90°. TOO EASY? Take four seconds on the way down.',
    ],
    substitutes: ['Reverse Crunch', 'Dead Bug', 'Captain’s Chair Knee Raise'],
  },
  {
    id: 'rec-machine-crunch', day: 'recover', order: 'B', name: 'Machine Crunch',
    muscles: { primary: ['core'], secondary: [] },
    // startLoad is deliberately null, not a number: the card then says "find a load that lands at
    // the target RPE" instead of asserting a weight for a machine whose stack may not be usable.
    sets: 3, repRange: [12, 20], rpe: [9, 9], restSec: 75,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: null,
    cues: [
      'THE MACHINE: the seated one where pads rest on your chest or shoulders and you curl forward.',
      'Sit tall, hook your feet under the roller, pads on the collarbones — the shoulder does nothing.',
      'Round the spine and drive the ribs DOWN toward the hips. It is a curl, not a bend at the waist.',
      'LOADING IT: pin in the stack on the side. Pick the lightest plate you cannot do 20 reps with.',
      'CANNOT LOAD IT? Do it at bodyweight and log 0 — the app tracks reps, so more reps IS progress.',
      'Once you clear 20 on all three sets, add one plate and drop back to 12.',
    ],
    substitutes: ['Cable Crunch', 'Floor Crunch', 'Weighted Decline Sit-up', 'Decline Sit-up'],
  },
  {
    id: 'rec-reverse-crunch', day: 'recover', order: 'C', name: 'Reverse Crunch',
    muscles: { primary: ['core'], secondary: [] },
    sets: 3, repRange: [10, 15], rpe: [8, 9], restSec: 60,
    increment: INCREMENT.BODYWEIGHT, unit: 'bodyweight', startLoad: 0,
    cues: [
      'Not the same as the leg raise, which is why it is here: the HIPS come off the floor.',
      'On your back, knees bent at 90°, thighs vertical. Curl the knees toward your chest.',
      'The rep is the pelvis tilting and the hips lifting an inch or two — not the knees travelling.',
      'If you are swinging your legs to get there, the set is done. Two inches under control beats six.',
      'TOO EASY? Pause one second at the top with the hips up.',
    ],
    substitutes: ['Lying Leg Raise', 'Dead Bug', 'Captain’s Chair Knee Raise'],
  },
  {
    id: 'rec-dead-bug', day: 'recover', order: 'D', name: 'Dead Bug',
    muscles: { primary: ['core'], secondary: [] },
    sets: 2, repRange: [8, 12], rpe: [7, 8], restSec: 45,
    increment: INCREMENT.BODYWEIGHT, unit: 'bodyweight', startLoad: 0,
    cues: [
      'IT IS MEANT TO FEEL HARD — but hard in the abs, not the back. If the back arches, it is too hard.',
      'The fix is always the same: make the lever shorter. Do not push through an arched back.',
      'EASIEST: heels only. Knees stay bent, tap one heel to the floor, bring it back. Arms stay up.',
      'THEN: one leg straightens at a time, arms still. THEN: opposite arm and leg together.',
      'Count 8-12 PER SIDE. Breathe out as the limb goes away from you — that is what holds the ribs down.',
      'Slow. Five seconds a rep is normal here. Speed is how this one stops working.',
    ],
    substitutes: ['Dead Bug (legs only)', 'Bird Dog', 'Hollow Body Hold'],
  },
  {
    id: 'rec-plank', day: 'recover', order: 'E', name: 'Plank',
    metric: 'time',
    muscles: { primary: ['core'], secondary: [] },
    sets: 2, repRange: [30, 60], rpe: [8, 8], restSec: 60,
    increment: INCREMENT.BODYWEIGHT, unit: 'bodyweight', startLoad: 0,
    cues: [
      'LAST, on purpose. It is an isometric — there is no technique left to ruin once you are tired.',
      'On your FOREARMS, not your hands. Elbows under shoulders, ribs down, glutes squeezed hard.',
      'A straight line head to heels. A sagging hip ends the set, whatever the clock says.',
      'SHOULDER: if it pulls at all, stop and do a dead bug instead. Nothing here is worth a setback.',
      'Past 60 seconds, do not add time — it stops training much. Elevate your feet instead.',
    ],
    substitutes: ['Dead Bug', 'Hollow Body Hold', 'Bird Dog'],
  },
  {
    id: 'int-main', day: 'intervals', order: 'A', name: 'Hard Rounds',
    metric: 'min',
    // Drives the guided coach in views/guide.js: which SHAPE of session it runs, and therefore
    // what it puts on the screen. 'intervals' = warm-up, then alternating hard and easy rounds.
    guideShape: 'intervals',
    // No muscles, deliberately. This trains the heart, and crediting it as leg sets would let it
    // pay off squat debt in the router — which is exactly the kind of accounting that ends with
    // the app telling you your quads are covered because you rode a bike.
    muscles: { primary: [], secondary: [] },
    sets: 4, repRange: [2, 4], rpe: [9, 9], restSec: 180,
    increment: 0, unit: 'none', startLoad: null,
    /*
     * The instructions, in the order you do them, in words that need no decoding.
     *
     * These render ON the card, not behind the info button. A conditioning session has no
     * familiar shape to fall back on: you can hand someone a card that says "Bench Press 3 x 8"
     * and they know what to do, but "Intervals 4 x 2-4 min" on its own is a riddle. The cues
     * below carry the evidence and the reasoning; this carries the next thirty seconds.
     */
    howTo: [
      'Pick your machine above: treadmill, rower or elliptical.',
      'Tap Start guided session \u2014 it runs the whole clock for you.',
      'Warm up 10 min easy, then 4 hard rounds with 3 min easy between.',
      'HARD = you can get out three or four words, not a sentence.',
      'EASY = keep moving, slowly. Do not stop and stand there.',
      'Log the minutes you held in each hard round when it ends.',
    ],
    cues: [
      'THE PROTOCOL: 4 min hard, 3 min easy, four times. Helgerud et al. (Med Sci Sports Exerc',
      '2007) ran exactly this against long slow distance and lactate-threshold work, MATCHED for',
      'total work, 3x a week for 8 weeks in 40 moderately trained men. The 4x4 group put on 7.2%',
      'VO2max (55.5 to 60.4) and 10% stroke volume; the slower groups did significantly less',
      '(P < 0.01) for the same total effort. Harder intervals, not longer sessions, is the lever.',
      'HOW HARD: 171-181 bpm in the work bout, which is 90-95% of an estimated max of 190 (Tanaka',
      'et al., J Am Coll Cardiol 2001: 208 - 0.7 x age, from 351 studies). No monitor? You can say',
      'three or four words, not a sentence. The last minute should be genuinely unpleasant.',
      'THE EASY 3 MIN IS NOT A STOP. Keep turning the legs over at about 133 bpm (70%).',
      'BUILD INTO IT: the app starts you at 2 min bouts and adds time as you clear them. Do not',
      'jump to 4 min in week one — you will hit the wall in bout two and learn nothing.',
      'NON-IMPACT BY DEFAULT: bike, or the treadmill at an incline. Flat running is the one',
      'modality the older meta (Wilson 2012) tied to strength and size decrements, and Friday is',
      'a hinge day. Once the running itself is a goal, move this session to Wednesday evening.',
      'FINISH with the 10 min easy spin below. Stopping dead after bout four feels awful.',
    ],
    substitutes: ['Bike Intervals', 'Incline Treadmill', 'Rowing Intervals', '15/15 Intervals', 'Stair Climber Intervals', 'Outdoor Hill Repeats'],
  },
  {
    id: 'int-cooldown', day: 'intervals', order: 'B', name: 'Cool-down Spin',
    metric: 'min',
    muscles: { primary: [], secondary: [] },
    sets: 1, repRange: [8, 12], rpe: [3, 4], restSec: 0,
    increment: 0, unit: 'none', startLoad: null,
    howTo: [
      'Keep going 8–10 more minutes, easy enough to hold a conversation.',
      'Tap the cool-down row when you stop. That logs it.',
    ],
    cues: [
      'Easy. Conversational. Under 120 bpm. This is not training, it is the landing.',
      'It also counts toward the week: WHO 2020 asks for 150-300 min of moderate activity a week',
      '(Bull et al., Br J Sports Med 2020), and every easy minute here is one of them.',
    ],
    substitutes: ['Stationary Bike (zone 2)', 'Outdoor Brisk Walk', 'Elliptical'],
  },
  // ------------------------------------------ ZONE 2  (Sunday)
  {
    id: 'z2-main', day: 'zone2', order: 'A', name: 'Easy Walk or Ride',
    metric: 'min',
    // One continuous easy effort, so the coach never shows the word HARD. See buildGuide.
    guideShape: 'steady',
    // Progress this in 5 min steps, not 1. See the ADD_REPS branch in progression.js: a 30-60 min
    // range stepped one minute at a time takes half a year and prints "get 31 min" on the way.
    metricStep: 5,
    // 60 min is a ceiling, not a milestone to beat. The value of this session is that it adds
    // aerobic minutes at an intensity low enough to cost Monday's squat nothing, and "make it
    // harder" would spend exactly that. More volume comes from another day, not a harder hour.
    holdNote: '60 min is the ceiling for this session. Past that, add another easy day rather '
      + 'than more minutes — and keep it easy. Going harder here is what costs you Monday.',
    muscles: { primary: [], secondary: [] },
    sets: 1, repRange: [30, 60], rpe: [4, 5], restSec: 0,
    increment: 0, unit: 'none', startLoad: null,
    howTo: [
      'Walk briskly, walk uphill, ride, or row. Whatever you like.',
      'Tap each of the three rows below as you finish it.',
      'One continuous go. Start at 30 min and build toward 60.',
      'Stay EASY. Full sentences, slightly bored. Harder is not better.',
      'Ticking the steady row logs it. Nothing else to fill in.',
    ],
    cues: [
      'ONE continuous effort. 114-133 bpm — 60-70% of an estimated max of 190. If a heart rate',
      'monitor is not in the picture: full sentences, nose breathing, slightly bored.',
      'GOING HARDER MAKES THIS WORSE, not better. Monday is the squat. The whole value of this',
      'day is that it adds aerobic minutes at an intensity low enough to cost Monday nothing.',
      'MODALITY: brisk walk, incline walk, bike, or an easy jog once the legs tolerate it. Not a',
      'hard run the day before squats.',
      'PROGRESSION: the app starts at 30 min and adds time as you clear it. 60 min is the ceiling;',
      'past that, add a day rather than more minutes.',
      'WHAT IT IS FOR: this is the volume that makes up the weekly minutes, and aerobic base is',
      'what lets you play a sport for an hour rather than four hard minutes.',
    ],
    substitutes: ['Outdoor Brisk Walk', 'Stationary Bike (zone 2)', 'Elliptical', 'Easy Jog', 'Incline Treadmill'],
  },
  // ------------------------------------------ INJURY BLOCK  (optional, unscheduled)
  {
    id: 'rec-incline-walk', day: 'recover', order: 'F', name: 'Incline Treadmill Walk',
    metric: 'min',
    muscles: { primary: [], secondary: ['calves', 'glutes'] },
    sets: 1, repRange: [20, 30], rpe: [5, 6], restSec: 0,
    increment: 0, unit: 'none', startLoad: null,
    cues: [
      'Start 10% incline at 4.5-5 km/h. You should be able to hold a conversation — that is zone 2,',
      'and going harder does not make it better, it just makes it harder to recover from.',
      'DO NOT hold the handrails. It removes most of the work and wrecks your walking mechanics.',
      'Roughly 3,000-4,000 steps in 25 minutes, so the night walk only has to cover the rest.',
      'PROGRESSION: build to 30 min at the same incline, then add 1% and drop back to 20.',
    ],
    substitutes: ['Outdoor Brisk Walk', 'Stationary Bike (zone 2)', 'Elliptical'],
  },
];

/**
 * Exercises no longer in the program, kept so their logged history stays readable.
 *
 * `getExercise` resolves these, so the History and Stats screens can still render a set
 * logged against them; `exercisesForDay` never returns them, so they cannot be programmed.
 * Deleting them outright would have orphaned real sets — Barbell Row, Weighted Dip, Cable
 * Lateral Raise and the two rope extensions between them hold 30 logged sessions.
 *
 * The movements themselves are not lost: each one is a substitute on a surviving slot.
 */
const RETIRED_EXERCISES = [
  {
    id: 'arms-incline-curl', day: null, order: '-', retired: true, name: 'Incline DB Curl',
    muscles: { primary: ['biceps'], secondary: [] },
    sets: 3, repRange: [10, 12], rpe: [9, 9], restSec: 90,
    increment: INCREMENT.DUMBBELL, unit: 'dumbbell', startLoad: 12,
    cues: ['Incline puts the upper arm behind the torso = biceps under stretch.'],
    substitutes: ['DB Curl', 'Cable Curl'],
  },
  {
    id: 'arms-lateral-raise', day: null, order: '-', retired: true, name: 'Cable Lateral Raise',
    muscles: { primary: ['sideDelts'], secondary: [] },
    sets: 3, repRange: [12, 20], rpe: [9, 9], restSec: 60,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 7.5,
    cues: ['Lead with the elbow, not the hand. Stop at shoulder height.'],
    substitutes: ['DB Lateral Raise', 'Machine Lateral Raise'],
  },
  {
    id: 'hang-power-clean', day: null, order: '-', retired: true, name: 'Hang Power Clean',
    // Counted as SECONDARY only, and deliberately. Five sets of three at RPE 6–7 is fifteen
    // submaximal explosive reps — real posterior-chain stimulus, but nowhere near what five hard
    // sets of RDLs do. Counting it as primary would inflate the hamstring and glute totals into
    // the top of their bands on paper while changing almost nothing in the gym, which is exactly
    // the kind of self-deception the volume chart exists to prevent.
    muscles: { primary: [], secondary: ['hamstrings', 'glutes', 'quads'] },
    sets: 5, repRange: [3, 3], rpe: [6, 7], restSec: 150,
    increment: INCREMENT.BARBELL, unit: 'barbell', startLoad: 40,
    cues: [
      'A POWER lift, not a strength lift. It is never taken near failure — the moment bar speed',
      'drops, the set is over, because slow reps train the opposite of what this is for.',
      'From the HANG: bar at mid-thigh, chest over the bar, shoulders back.',
      'Violently extend hips, knees and ankles. The arms do not pull — they only guide.',
      'Catch in a QUARTER squat with the elbows whipped through and high. Not a full front squat.',
      'Three reps a set, five sets. Light enough that every rep looks identical.',
      'Stop the day you cannot keep the bar path vertical — that is the real progression signal.',
    ],
    substitutes: ['Hang Power Snatch', 'Kettlebell Swing', 'Dumbbell Hang Clean', 'Trap-Bar Deadlift'],
  },
  {
    id: 'legs-finisher', day: null, order: '-', retired: true, name: 'Finisher: Sled / Bike', isFinisher: true,
    muscles: { primary: [], secondary: [] },
    sets: 1, repRange: [1, 1], rpe: [6, 7], restSec: 0,
    increment: 0, unit: 'none', startLoad: null,
    cues: [
      'Sled: 6 lengths, push down / drag back, walk back as rest.',
      'No sled: bike 6 × 20s hard / 40s easy.',
      'Concentric-only = near-zero recovery cost. 5 minutes, not more.',
    ],
    substitutes: ['Bike Intervals', 'Incline Treadmill'],
  },
  {
    id: 'lower-finisher', day: null, order: '-', retired: true, name: 'Finisher: Sled / Bike', isFinisher: true,
    muscles: { primary: [], secondary: [] },
    sets: 1, repRange: [1, 1], rpe: [6, 7], restSec: 0,
    increment: 0, unit: 'none', startLoad: null,
    cues: [
      'Backward sled drag biases quads and is easy on the knees.',
      'No sled: bike 6 × 20s hard / 40s easy.',
      '5 minutes. The lifting is the priority.',
    ],
    substitutes: ['Bike Intervals', 'Incline Treadmill'],
  },
  {
    id: 'hip-thrust', day: null, order: '-', retired: true, name: 'Barbell Hip Thrust',
    muscles: { primary: ['glutes'], secondary: ['hamstrings'] },
    sets: 4, repRange: [8, 12], rpe: [8, 8], restSec: 120,
    increment: INCREMENT.BARBELL * 2, unit: 'barbell', startLoad: 60,
    cues: [
      'Bench at the bottom of the shoulder blades. Use a bar pad.',
      'Chin tucked, RIBS DOWN — do not arch the lower back to finish.',
      'Drive through the heels, squeeze hard at lockout for a beat.',
      'Chosen over deadlift: near-max glute load, almost no spinal cost.',
    ],
    substitutes: ['Trap-Bar Deadlift', 'Glute Bridge Machine', 'Single-leg Hip Thrust'],
  },
  {
    id: 'bulgarian-split-squat', day: null, order: '-', retired: true, name: 'Bulgarian Split Squat',
    muscles: { primary: ['quads', 'glutes'], secondary: ['core'] },
    sets: 3, repRange: [8, 12], rpe: [8, 8], restSec: 90,
    increment: INCREMENT.DUMBBELL, unit: 'dumbbell', startLoad: 10,
    perSide: true,
    cues: [
      'Front shin roughly VERTICAL at the bottom — set your foot far enough forward.',
      'Rear leg is a kickstand, not a contributor. Torso leaned slightly forward.',
      'Control the wobble rather than avoiding it — that’s the stabilizer training.',
      'Log L and R. If one side fails 2+ reps earlier, do it first and match the strong side.',
    ],
    substitutes: ['Walking Lunges', 'Step-ups', 'Reverse Lunges'],
  },
  {
    id: 'hanging-leg-raise', day: null, order: '-', retired: true, name: 'Hanging Leg Raise',
    muscles: { primary: ['core'], secondary: [] },
    sets: 3, repRange: [8, 15], rpe: [8, 9], restSec: 75,
    increment: INCREMENT.BODYWEIGHT, unit: 'bodyweight', startLoad: 0,
    cues: [
      'CURL THE PELVIS toward the ribs — hip flexors lift legs, abs tilt the pelvis.',
      'Swinging? Do knee raises until you’re stronger.',
      'Compounds train the core isometrically; this is the only spinal flexion in the program.',
    ],
    substitutes: ['Cable Crunch', 'Hanging Knee Raise'],
  },
  {
    id: 'weighted-dip', day: null, order: '-', retired: true, name: 'Weighted Dip',
    muscles: { primary: ['chest', 'triceps'], secondary: ['frontDelts'] },
    sets: 3, repRange: [6, 10], rpe: [8, 8], restSec: 120,
    increment: INCREMENT.BODYWEIGHT, unit: 'bodyweight', startLoad: 0,
    cues: [
      'Lean forward 15–30° to bias the chest.',
      'Elbows track back, not flared. Stop at upper-arm-parallel.',
      'Shoulders unhappy? Swap to Incline Barbell Press 3×6–10.',
    ],
    substitutes: ['Incline Barbell Press', 'Incline DB Press', 'Assisted Dip'],
  },
  {
    id: 'cable-lateral-raise', day: null, order: '-', retired: true, name: 'Cable Lateral Raise',
    muscles: { primary: ['sideDelts'], secondary: [] },
    sets: 3, repRange: [12, 20], rpe: [9, 9], restSec: 20,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 7.5,
    cues: [
      'Lead with the elbow. Raise to shoulder height, no higher.',
      'Cable keeps tension at the bottom where dumbbells have none.',
      'If you’re swinging, go lighter.',
    ],
    substitutes: ['DB Lateral Raise', 'Machine Lateral Raise'],
  },
  {
    id: 'overhead-triceps-ext', day: null, order: '-', retired: true, name: 'Overhead Rope Triceps Ext',
    muscles: { primary: ['triceps'], secondary: [] },
    sets: 3, repRange: [10, 15], rpe: [9, 9], restSec: 85,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 17.5,
    cues: [
      'Overhead = the only position that stretches the long head.',
      'Elbows forward and fixed. Deep stretch, full lockout.',
    ],
    substitutes: ['EZ-Bar Skullcrusher', 'DB Overhead Extension'],
  },
  {
    id: 'hammer-curl', day: null, order: '-', retired: true, name: 'Cable Rope Hammer Curl',
    muscles: { primary: ['biceps'], secondary: [] },
    sets: 2, repRange: [12, 15], rpe: [9, 9], restSec: 60,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 22.5,
    cues: [
      'Neutral grip hits the brachialis — sits under the biceps and pushes it up.',
      'Elbows fixed at your sides. No swinging.',
    ],
    substitutes: ['DB Hammer Curl'],
  },
  {
    id: 'arms-ab-wheel', day: null, order: '-', retired: true, name: 'Ab Wheel Rollout',
    muscles: { primary: ['core'], secondary: ['back'] },
    sets: 2, repRange: [8, 12], rpe: [8, 8], restSec: 60,
    increment: INCREMENT.BODYWEIGHT, unit: 'bodyweight', startLoad: 0,
    cues: [
      'Anti-extension: the abs work to STOP your back arching. That transfers straight to squats',
      'and deadlifts, which is the opposite of what a crunch gives you.',
      'Ribs down, glutes squeezed. Roll only as far as you can go without the lower back sagging.',
      'From the knees. Never let the hips lead.',
    ],
    substitutes: ['Barbell Rollout', 'Plank', 'Long-lever Plank', 'Side Plank', 'Hollow Body Hold'],
  },
  {
    id: 'arms-close-grip-bench', day: null, order: '-', retired: true, name: 'Close-Grip Bench Press',
    muscles: { primary: ['triceps'], secondary: ['chest', 'frontDelts'] },
    sets: 3, repRange: [6, 10], rpe: [7, 8], restSec: 150,
    increment: INCREMENT.BARBELL, unit: 'barbell', startLoad: 40,
    cues: [
      'Hands roughly shoulder-width — NOT narrower, that just hurts the wrists.',
      'Elbows tucked close to the body. Bar to the lower chest.',
      'The one heavy compound of the day — it goes first while you\u2019re fresh.',
    ],
    substitutes: ['Weighted Dip', 'Machine Chest Press', 'Bench Dips'],
  },
  {
    id: 'arms-ez-curl', day: null, order: '-', retired: true, name: 'EZ-Bar Curl',
    muscles: { primary: ['biceps'], secondary: [] },
    sets: 3, repRange: [8, 12], rpe: [8, 9], restSec: 120,
    increment: INCREMENT.BARBELL, unit: 'barbell', startLoad: 27.5,
    cues: [
      'Elbows pinned to your sides. No swinging, no leaning back.',
      'Full extension at the bottom — that\u2019s where the growth is.',
    ],
    substitutes: ['Barbell Curl', 'Cable Curl', 'DB Curl'],
  },
  {
    id: 'arms-overhead-ext', day: null, order: '-', retired: true, name: 'Overhead Rope Triceps Ext',
    muscles: { primary: ['triceps'], secondary: [] },
    sets: 2, repRange: [10, 15], rpe: [8, 9], restSec: 20,
    increment: INCREMENT.MACHINE, unit: 'machine', startLoad: 17.5,
    cues: [
      'Overhead is the only position that fully stretches the long head.',
      'Elbows forward and fixed. Deep stretch, full lockout.',
    ],
    substitutes: ['EZ-Bar Skullcrusher', 'DB Overhead Extension'],
  },
  {
    id: 'arms-preacher-curl', day: null, order: '-', retired: true, name: 'Preacher Curl',
    muscles: { primary: ['biceps'], secondary: [] },
    sets: 2, repRange: [8, 12], rpe: [8, 9], restSec: 90,
    increment: INCREMENT.BARBELL, unit: 'barbell', startLoad: 20,
    cues: [
      'The pad kills the swing, so the biceps get the whole set — nothing else can help.',
      'Shortened-position work: the incline curl you were doing trains the stretch, this trains the peak.',
      'Do NOT let the elbows fully lock at the bottom under load.',
    ],
    substitutes: ['EZ-Bar Preacher Curl', 'Machine Preacher Curl', 'DB Curl', 'Cable Curl'],
  },
];

/**
 * Equipment metadata for substitute exercises whose gear differs from the exercise they replace.
 *
 * Swapping used to change only the NAME, so replacing Weighted Dip with Incline Barbell Press
 * left the slot marked `bodyweight` — it kept showing "BW" and offered no starting weight.
 * A substitute is a different piece of equipment, so it needs its own unit and starting load.
 *
 * Anything not listed here inherits the parent exercise's equipment, which is correct for
 * like-for-like swaps (Seated Leg Curl → Lying Leg Curl).
 */
const SUBSTITUTE_META = {
  // Movements retired from the program in December but kept reachable by swap, so a slot can
  // still be filled with the machine that happens to be free. Their own startLoads, taken from
  // the logs they already hold.
  'Barbell Row': { unit: 'barbell', startLoad: 50 },
  'Weighted Dip': { unit: 'bodyweight', startLoad: 0 },
  'Bulgarian Split Squat': { unit: 'dumbbell', startLoad: 12 },
  'Barbell Hip Thrust': { unit: 'barbell', startLoad: 60 },
  // → barbell
  'Incline Barbell Press': { unit: 'barbell', startLoad: 35 },
  'Incline DB Press': { unit: 'dumbbell', startLoad: 29.5 },
  'Standing Barbell OHP': { unit: 'barbell', startLoad: 25 },
  'EZ-Bar Skullcrusher': { unit: 'barbell', startLoad: 15 },
  'Front Squat': { unit: 'barbell', startLoad: 35 },
  'Safety Bar Squat': { unit: 'barbell', startLoad: 45 },
  'Good Morning': { unit: 'barbell', startLoad: 30 },
  'Pendlay Row': { unit: 'barbell', startLoad: 40 },
  'T-Bar Row': { unit: 'barbell', startLoad: 30 },
  'Seal Row': { unit: 'barbell', startLoad: 30 },
  'Barbell Curl': { unit: 'barbell', startLoad: 20 },
  'EZ-Bar Preacher Curl': { unit: 'barbell', startLoad: 15 },
  'Trap-Bar Deadlift': { unit: 'barbell', startLoad: 60 },
  'Conventional Deadlift': { unit: 'barbell', startLoad: 70 },
  'Hang Power Snatch': { unit: 'barbell', startLoad: 25 },
  'Dumbbell Hang Clean': { unit: 'dumbbell', startLoad: 12 },
  'Kettlebell Swing': { unit: 'dumbbell', startLoad: 16 },

  // → dumbbell
  'Dumbbell Bench Press': { unit: 'dumbbell', startLoad: 18 },
  'DB Overhead Extension': { unit: 'dumbbell', startLoad: 8 },
  'DB Lateral Raise': { unit: 'dumbbell', startLoad: 6 },
  'DB Curl': { unit: 'dumbbell', startLoad: 10 },
  'DB Hammer Curl': { unit: 'dumbbell', startLoad: 10 },
  'Single-arm DB Row': { unit: 'dumbbell', startLoad: 20 },
  'Bent-over DB Reverse Fly': { unit: 'dumbbell', startLoad: 5 },
  'Dumbbell RDL': { unit: 'dumbbell', startLoad: 20 },
  'Walking Lunges': { unit: 'dumbbell', startLoad: 10 },
  'Step-ups': { unit: 'dumbbell', startLoad: 10 },
  'Reverse Lunges': { unit: 'dumbbell', startLoad: 10 },

  // → machine / cable
  'Machine Chest Press': { unit: 'machine', startLoad: 35 },
  'Incline Machine Press': { unit: 'machine', startLoad: 30 },
  'Machine Shoulder Press': { unit: 'machine', startLoad: 25 },
  'Machine Lateral Raise': { unit: 'machine', startLoad: 15 },
  'Cable Curl': { unit: 'machine', startLoad: 15 },
  'Lat Pulldown': { unit: 'machine', startLoad: 45 },
  // INVERTED: the stack is COUNTERWEIGHT, so a bigger number is an EASIER set. Everything that
  // compares two sets — progression, e1RM, personal bests — reads backwards without this flag,
  // and will happily congratulate you for adding assistance.
  'Assisted Pull-up': { unit: 'machine', startLoad: 30, inverted: true },
  'Assisted Dip': { unit: 'machine', startLoad: 30, inverted: true },
  'Neutral-grip Pulldown': { unit: 'machine', startLoad: 45 },
  'Chest-Supported Row': { unit: 'machine', startLoad: 35 },
  'Chest-Supported Machine Row': { unit: 'machine', startLoad: 35 },
  // Pulled from ABOVE, down and back, chest against the pad — a high row, not a horizontal one.
  // Same muscles, steeper angle, and most of these machines are worked one arm at a time.
  'Chest-Supported High Row': { unit: 'machine', startLoad: 35 },
  'Single-arm High Row': { unit: 'machine', startLoad: 20 },
  'Machine Row': { unit: 'machine', startLoad: 35 },
  'Pec Deck Fly': { unit: 'machine', startLoad: 57.5 },
  'Cable Fly': { unit: 'machine', startLoad: 12 },
  'Machine Chest Fly': { unit: 'machine', startLoad: null },
  'Incline Cable Fly': { unit: 'machine', startLoad: 10 },
  'DB Fly': { unit: 'dumbbell', startLoad: 8 },
  'Face Pull': { unit: 'machine', startLoad: 15 },
  'Hack Squat': { unit: 'machine', startLoad: 60 },
  'Pendulum Squat': { unit: 'machine', startLoad: 40 },
  'Glute Bridge Machine': { unit: 'machine', startLoad: 40 },
  'Cable Crunch': { unit: 'machine', startLoad: 25 },
  'Machine Crunch': { unit: 'machine', startLoad: 30 },
  'Weighted Crunch': { unit: 'dumbbell', startLoad: 10 },
  'Straight-bar Pushdown': { unit: 'machine', startLoad: 25 },
  'Machine Preacher Curl': { unit: 'machine', startLoad: 20 },
  'Smith Machine Calf Raise': { unit: 'machine', startLoad: 40 },
  'Leg Press Calf Raise': { unit: 'machine', startLoad: 60 },
  'Leg Press Calf Raise (bent knee)': { unit: 'machine', startLoad: 60 },
  'Cable Lateral Raise': { unit: 'machine', startLoad: 8 },
  'Single-arm Pushdown': { unit: 'machine', startLoad: 10 },
  'Single-arm Cable Row': { unit: 'machine', startLoad: 20 },

  // → bodyweight
  'Bench Dips': { unit: 'bodyweight', startLoad: 0 },
  'Pull-up': { unit: 'bodyweight', startLoad: 0 },
  'Nordic Curl': { unit: 'bodyweight', startLoad: 0 },
  'Sissy Squat': { unit: 'bodyweight', startLoad: 0 },
  '45° Back Extension': { unit: 'bodyweight', startLoad: 0 },
  'Single-leg Hip Thrust': { unit: 'bodyweight', startLoad: 0 },
  'Hanging Knee Raise': { unit: 'bodyweight', startLoad: 0 },
  'Lying Leg Raise': { unit: 'bodyweight', startLoad: 0 },
  'Captain\u2019s Chair Knee Raise': { unit: 'bodyweight', startLoad: 0 },
  'Barbell Rollout': { unit: 'bodyweight', startLoad: 0 },
  'Plank': { unit: 'bodyweight', startLoad: 0, metric: 'time', repRange: [30, 60] },
  'Long-lever Plank': { unit: 'bodyweight', startLoad: 0, metric: 'time', repRange: [20, 45] },
  'Side Plank': { unit: 'bodyweight', startLoad: 0, metric: 'time', repRange: [30, 60] },
  'Hollow Body Hold': { unit: 'bodyweight', startLoad: 0, metric: 'time', repRange: [20, 45] },
  'Dead Hang': { unit: 'bodyweight', startLoad: 0, metric: 'time', repRange: [30, 60] },
  'Decline Sit-up': { unit: 'bodyweight', startLoad: 0 },
  'Dead Bug (legs only)': { unit: 'bodyweight', startLoad: 0 },
  'Dead Bug': { unit: 'bodyweight', startLoad: 0 },
  'Reverse Crunch': { unit: 'bodyweight', startLoad: 0 },
  'Floor Crunch': { unit: 'bodyweight', startLoad: 0 },
  'Weighted Decline Sit-up': { unit: 'dumbbell', startLoad: 5 },
  'Bird Dog': { unit: 'bodyweight', startLoad: 0 },
  'Heel Taps': { unit: 'bodyweight', startLoad: 0 },
  'Side-lying Hip Raise': { unit: 'bodyweight', startLoad: 0 },
  'Russian Twist (plate at chest)': { unit: 'dumbbell', startLoad: 5 },
  'Outdoor Brisk Walk': { unit: 'none', startLoad: null, metric: 'min' },
  'Stationary Bike (zone 2)': { unit: 'none', startLoad: null, metric: 'min' },
  'Elliptical': { unit: 'none', startLoad: null, metric: 'min' },
  'Bike Intervals': { unit: 'none', startLoad: null, metric: 'min' },
  'Rowing Intervals': { unit: 'none', startLoad: null, metric: 'min' },
  '15/15 Intervals': { unit: 'none', startLoad: null, metric: 'min', repRange: [6, 12] },
  'Stair Climber Intervals': { unit: 'none', startLoad: null, metric: 'min' },
  'Outdoor Hill Repeats': { unit: 'none', startLoad: null, metric: 'min' },
  'Easy Jog': { unit: 'none', startLoad: null, metric: 'min' },
  'Incline Treadmill': { unit: 'none', startLoad: null },
};

const INCREMENT_BY_UNIT = {
  barbell: INCREMENT.BARBELL,
  dumbbell: INCREMENT.DUMBBELL,
  machine: INCREMENT.MACHINE,
  bodyweight: INCREMENT.BODYWEIGHT,
  none: 0,
};

/**
 * Apply a substitution, returning an exercise with the substitute's own equipment.
 *
 * Keeps the original `id` so logged history stays attached to the slot — you can swap back and
 * forth without losing anything.
 */
export function resolveExercise(ex, subName) {
  if (!ex || !subName || subName === ex.name) return ex;
  const meta = SUBSTITUTE_META[subName] || {};
  const unit = meta.unit ?? ex.unit;
  return {
    ...ex,
    name: subName,
    unit,
    startLoad: 'startLoad' in meta ? meta.startLoad : ex.startLoad,
    increment: meta.increment ?? INCREMENT_BY_UNIT[unit] ?? ex.increment,
    inverted: meta.inverted ?? ex.inverted ?? false,
    // A substitute can change the UNIT OF WORK, not just the equipment. Swapping an ab wheel for
    // a plank turns 8–12 reps into 30–60 seconds; without these two overrides the plank inherits
    // the wheel's rep range and the app asks for "8–12 reps" of an isometric hold.
    metric: meta.metric ?? ex.metric ?? 'reps',
    repRange: meta.repRange ?? ex.repRange,
    _substituted: true,
  };
}

// ---------------------------------------------------------------- lookups

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));
const RETIRED_BY_ID = new Map(RETIRED_EXERCISES.map((e) => [e.id, e]));

/**
 * An exercise by id, retired ones included.
 *
 * Retired exercises resolve here on purpose: History and Stats read sets by id, and a set logged
 * against Barbell Row in August must still render in December. `exercisesForDay` filters on the
 * active list, so nothing retired can be programmed into a session.
 */
export function getExercise(id) {
  return BY_ID.get(id) || RETIRED_BY_ID.get(id) || null;
}

/** True for an exercise that is kept only so its history renders. */
export function isRetired(id) {
  return RETIRED_BY_ID.has(id);
}

export function exercisesForDay(dayKey) {
  return EXERCISES.filter((e) => e.day === dayKey);
}

/**
 * The five days of the old PPLUL split, kept for the same reason the retired exercises are.
 *
 * 32 sessions are filed under these keys. `getDay` resolves them so History and Stats can still
 * name them; `DAYS` does not contain them, so they cannot be scheduled or started.
 */
const RETIRED_DAYS = [
  // The three full-body days of the December rebuild. Their keys are gone from DAYS so they can
  // no longer be scheduled, but 3 logged sessions hang off them and History has to name them.
  // (push/pull/legs/upper/lower are NOT here: those keys are live again, and the sessions filed
  // under them in August and September now resolve to the real days they were.)
  { key: 'fb-a', name: 'Legs & Push', code: 'A', subtitle: 'Squat · Bench · Quads · Delts', weekday: null, retired: true },
  { key: 'fb-b', name: 'Legs & Pull', code: 'B', subtitle: 'Hinge · Pull-up · Hams · Back', weekday: null, retired: true },
  { key: 'fb-c', name: 'Upper',       code: 'C', subtitle: 'Chest · Back · Delts · Arms',   weekday: null, retired: true },
  { key: 'arms', name: 'Arms & Core', code: 'ARMS', subtitle: 'Biceps · Triceps · Abs',     weekday: null, retired: true },
];

export function getDay(dayKey) {
  return DAYS.find((d) => d.key === dayKey)
    || RETIRED_DAYS.find((d) => d.key === dayKey)
    || null;
}

/** Maps a JS weekday (0=Sun..6=Sat) to the scheduled session, or null on a rest day. */
export function dayForWeekday(weekday) {
  return DAYS.find((d) => d.weekday === weekday) || null;
}

/** Formats the prescription line, e.g. "4 × 5–8 @ RPE 7–8". */
export function prescription(ex) {
  if (ex.isFinisher) return '~5 min · easy';
  const [lo, hi] = ex.repRange;
  const [rlo, rhi] = ex.rpe;
  const reps = lo === hi ? `${lo}` : `${lo}–${hi}`;
  const rpe = rlo === rhi ? `${rlo}` : `${rlo}–${rhi}`;
  const LEGS = ['quads', 'hamstrings', 'glutes', 'calves'];
  const side = ex.perSide
    ? (ex.muscles.primary.some((m) => LEGS.includes(m)) ? '/leg' : '/side')
    : '';
  return `${ex.sets} × ${reps}${metricSuffix(ex)}${side} @ RPE ${rpe}`;
}

/** Is this exercise measured in seconds held rather than reps performed? */
export function isTimed(ex) {
  return ex?.metric === 'time' || ex?.metric === 'min';
}

/** The column heading for the middle input: what you are counting. */
export function metricLabel(ex) {
  return ex?.metric === 'time' ? 'sec' : ex?.metric === 'min' ? 'min' : 'reps';
}

/** The suffix that follows a number of this metric. '' for reps, so "12" stays "12". */
export function metricSuffix(ex) {
  return ex?.metric === 'time' ? ' s' : ex?.metric === 'min' ? ' min' : '';
}

/** "45 s" · "25 min" · "12 reps". */
export function formatReps(n, ex) {
  const suffix = metricSuffix(ex);
  return suffix ? `${n}${suffix}` : `${n} rep${n === 1 ? '' : 's'}`;
}

/** Nutrition targets from program/08-Nutrition.md — shown on the Nutrition view. */
export const NUTRITION = {
  calories: 2900,
  protein: 165,
  fat: 75,
  carbs: 390,
  waterL: 3.25,
  gainRatePerWeek: [0.2, 0.4], // kg/week target corridor
  creatineG: 5,
};

/** Mesocycle shape — 5 accumulation weeks then a deload, from 00-Program-Overview.md. */
export const BLOCK_WEEKS = 6;
export const DELOAD_WEEK = 6;

// ---------------------------------------------------------------- demonstration videos

/**
 * Demonstration videos, keyed by exercise NAME — deliberately not by id.
 *
 * A swap changes the name and nothing else, so keying on the id would happily play a leg-raise
 * clip for a plank. Keying on the name means all 109 substitutes are covered by the same table
 * with no second mechanism, and a swap picks up the right clip for free.
 *
 * Anything with no entry falls back to a YouTube search for its own name, so every exercise in
 * the app — including ones added later — has something to tap. Each URL below was checked against
 * YouTube's oEmbed endpoint on 28 Sep 2026; the channel names are the ones it returned.
 */
const VIDEOS = {
  'Lying Leg Raise': [
    { label: 'Form and the mistakes to avoid', channel: 'FIT.nl', url: 'https://www.youtube.com/watch?v=sY2ZgV2Sj_s' },
    { label: 'Why the lower abs need this', channel: 'ATHLEAN-X', url: 'https://www.youtube.com/watch?v=sVR4mbOC82w' },
  ],
  'Machine Crunch': [
    { label: 'How to set up and use it', channel: 'Hammer Fitness', url: 'https://www.youtube.com/watch?v=0kLWho-pEdQ' },
    { label: 'Proper form, close up', channel: 'FIT.nl', url: 'https://www.youtube.com/watch?v=G8937xqkxDo' },
  ],
  'Reverse Crunch': [
    { label: 'Three steps to proper form', channel: 'Born Fitness', url: 'https://www.youtube.com/watch?v=nYcE7-Dhpzk' },
    { label: 'Which ab exercises are worth doing', channel: 'ATHLEAN-X', url: 'https://www.youtube.com/watch?v=TqXwI1MWZks' },
  ],
  'Dead Bug': [
    { label: 'Start here — physio walkthrough', channel: 'Hinge Health', url: 'https://www.youtube.com/watch?v=GbSC02oU3To' },
    { label: 'If it feels too hard: 5 easier versions', channel: 'Dr. Carl Baird', url: 'https://www.youtube.com/watch?v=wZ9iVzcwgGM' },
    { label: 'Positioning and common mistakes', channel: 'Dr. Carl Baird', url: 'https://www.youtube.com/watch?v=JrcoGEZn6L4' },
  ],
  'Dead Bug (legs only)': [
    { label: 'The easier versions, in order', channel: 'Dr. Carl Baird', url: 'https://www.youtube.com/watch?v=wZ9iVzcwgGM' },
  ],
  'Plank': [
    { label: 'What a correct plank looks like', channel: 'Airrosti Rehab Centers', url: 'https://www.youtube.com/watch?v=H5nue1SRGOU' },
    { label: 'How core training actually works', channel: 'Jeff Nippard', url: 'https://www.youtube.com/watch?v=1G0y8D5rFDc' },
  ],
};

/**
 * Videos for an exercise by name, never empty.
 *
 * The fallback is a search rather than a guessed video id: a search URL cannot 404, it stays
 * current as better videos are published, and it is honest about the fact that nobody vetted it.
 */
export function videosFor(name) {
  const found = VIDEOS[name];
  if (found) return found.map((v) => ({ ...v, vetted: true }));
  return [{
    label: `Search "${name}"`,
    channel: 'YouTube',
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`how to ${name} proper form`)}`,
    vetted: false,
  }];
}
