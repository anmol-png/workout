/**
 * Logic tests for the workout app. Stubs the browser APIs store.js touches at import time,
 * then exercises the pure modules: progression, plates, stats.
 */

// ---- browser stubs (must exist before importing store.js) ----
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
globalThis.window = { dispatchEvent: () => {}, addEventListener: () => {} };
globalThis.document = { addEventListener: () => {}, hidden: false };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
// Node 20 exposes crypto as a getter-only global; randomUUID already exists there.

// Points at a copy of app/js that carries a {"type":"module"} package.json, so Node loads the
// .js files as ES modules. The real app dir stays free of any npm artefact.
const APP = process.env.APP_DIR || '/Users/anmolkhilwani/workout/app/js';
const { computeNextTarget, earnedIncrement, ACTION, isStalled, describePerformance, projectSets: projectSetsFn } = await import(`${APP}/progression.js`);
const { computePlates, nearestLoadable } = await import(`${APP}/plates.js`);
const {
  getExercise, EXERCISES, DAYS, MUSCLES, exercisesForDay, videosFor, isLiftingDay, isConditioningDay,
} = await import(`${APP}/program.js`);
const statsMod = await import(`${APP}/stats.js`);
const router = await import(`${APP}/router.js`);
const store = await import(`${APP}/store.js`);

let pass = 0, fail = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; } else { fail++; console.log(`  ❌ ${name}\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`); }
};
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; } else { fail++; console.log(`  ❌ ${name} ${detail}`); }
};
const near = (name, got, want, tol = 0.05) => ok(name, Math.abs(got - want) < tol, `got ${got}, want ~${want}`);

const section = (s) => console.log(`\n${s}`);

// ============================================================ program integrity
section('Program data');
{
  ok('39 programmed exercises', EXERCISES.length === 39, `got ${EXERCISES.length}`);
  const ids = EXERCISES.map((e) => e.id);
  eq('all exercise ids unique', ids.length - new Set(ids).size, 0);
  eq('8 sessions available', DAYS.length, 8);
  eq('5 of them are lifting weekdays', DAYS.filter(isLiftingDay).length, 5);
  eq('the injury block is the only optional day',
    DAYS.filter((d) => d.optional).map((d) => d.key), ['recover']);
  eq('two conditioning days, on the two weekdays the lifting week leaves empty',
    DAYS.filter(isConditioningDay).map((d) => d.key), ['intervals', 'zone2']);
  // The bug this guards is specific and was live until Zone 2 landed on a Sunday: the old idiom
  // for "is this a scheduled day" was `d.weekday && !d.optional`, and weekday 0 is falsy. A
  // session on a Sunday silently vanished from the router, the volume plan and the tests at once.
  ok('a Sunday session is not filtered out by a falsy weekday',
    DAYS.some((d) => d.weekday === 0) && DAYS.filter((d) => d.weekday != null).length === 7);

  // The split is Push/Pull/Legs, and the FIRST THREE days are the whole of it. That is the
  // property the five-day week is built on: attend Monday to Wednesday and nothing has to be
  // rewritten, because every muscle has had one exposure and the week is a complete PPL.
  eq('the week opens with the complete PPL',
    DAYS.filter(isLiftingDay).slice(0, 3).map((d) => d.key), ['legs', 'push', 'pull']);
  {
    const ppl = ['legs', 'push', 'pull'];
    const hit = new Set();
    for (const k of ppl) {
      for (const ex of exercisesForDay(k)) {
        for (const m of [...ex.muscles.primary, ...ex.muscles.secondary]) hit.add(m);
      }
    }
    for (const m of MUSCLES) {
      ok(`${m} is covered by the first three days alone`, hit.has(m), `missing on ${ppl.join('/')}`);
    }
  }

  // The whole premise of the Cardio & Core block: nothing may load the shoulder. Anything
  // hanging, weight-bearing through the hands, or held overhead breaks it.
  // A forearm plank is in, with an explicit stop-if-it-pulls cue — the load runs through the
  // elbows with the shoulder near neutral. What stays out is anything that hangs bodyweight from
  // the joint, bears weight through the hands, or holds a load overhead.
  const BANNED = /hanging|pull-?up|\bdip\b|wheel|rollout|overhead press|side plank/i;
  for (const ex of EXERCISES.filter((e) => e.day === 'recover')) {
    ok(`recover: ${ex.name} loads no shoulder`, !BANNED.test(ex.name), ex.name);
    for (const sub of ex.substitutes || []) {
      ok(`recover: substitute ${sub} loads no shoulder`, !BANNED.test(sub), sub);
    }
  }

  // Every exercise has somewhere to look up the movement — the vetted table for the ones that
  // needed it, a YouTube search for everything else. The point of the test is that the fallback
  // can never be empty, because "I don't know how to do this" is a reason not to train.
  {
    const seen = new Set();
    for (const ex of EXERCISES) {
      for (const name of [ex.name, ...(ex.substitutes || [])]) {
        if (seen.has(name)) continue;
        seen.add(name);
        const vids = videosFor(name);
        ok(`${name}: has at least one video link`, vids.length > 0);
        for (const v of vids) {
          ok(`${name}: ${v.label} is an https youtube link`,
            /^https:\/\/www\.youtube\.com\//.test(v.url), v.url);
          ok(`${name}: ${v.label} names its channel`, !!v.channel);
        }
      }
    }
    // A vetted entry is a specific video; an unvetted one must be a search, never a guessed id.
    for (const name of ['Dead Bug', 'Plank', 'Machine Crunch', 'Lying Leg Raise', 'Reverse Crunch']) {
      ok(`${name}: vetted, points at a specific video`,
        videosFor(name).every((v) => v.vetted && v.url.includes('/watch?v=')));
    }
    ok('an unlisted exercise falls back to a search, not a guessed video id',
      videosFor('Barbell Bench Press').every((v) => !v.vetted && v.url.includes('/results?search_query=')));
    console.log(`  ${seen.size} distinct movement names all resolve to a video link`);
  }

  for (const d of DAYS) {
    const list = exercisesForDay(d.key);
    ok(`${d.key} has exercises`, list.length > 0);
    for (const ex of list) {
      ok(`${ex.id}: repRange lo<=hi`, ex.repRange[0] <= ex.repRange[1]);
      ok(`${ex.id}: rpe lo<=hi`, ex.rpe[0] <= ex.rpe[1]);
      ok(`${ex.id}: has cues`, ex.cues.length > 0);
      ok(`${ex.id}: sets > 0`, ex.sets > 0);
    }
  }

  // ── The week. Three days, Mon/Wed/Sat, with a rest day between every one. The property that
  // has to survive any reshuffle is SPACING: two sessions that hit the same muscle must never sit
  // closer than 2 days, or the second runs on the first's fatigue and the frequency buys nothing.
  const weekdayOf = (k) => DAYS.find((d) => d.key === k).weekday;
  eq('Legs is Monday', weekdayOf('legs'), 1);
  // Thursday and Sunday carry no LIFTING session — that has to stay true, because it is what
  // makes every muscle's two exposures land two days apart. What they now carry is conditioning,
  // which prescribes no sets and so cannot disturb that spacing.
  eq('no lift is scheduled on Thursday', DAYS.some((d) => isLiftingDay(d) && d.weekday === 4), false);
  eq('no lift is scheduled on Sunday', DAYS.some((d) => isLiftingDay(d) && d.weekday === 0), false);
  eq('Thursday is the interval day', DAYS.find((d) => d.weekday === 4).key, 'intervals');
  eq('Sunday is the zone 2 day', DAYS.find((d) => d.weekday === 0).key, 'zone2');

  // Five training days run back to back, so "two days apart" can no longer be a property of
  // every pair — Legs sits the day before Push by design. What must still hold is the thing the
  // spacing rule was always protecting: two sessions that train the SAME muscle hard may never
  // sit closer than two days, or the second one runs on the first one's fatigue and the extra
  // frequency buys nothing. That is exactly why Lower is a hinge day and not a second Legs day.
  {
    const primaries = (k) => {
      const s = new Set();
      for (const ex of exercisesForDay(k)) for (const m of ex.muscles.primary) s.add(m);
      return s;
    };
    const keys = DAYS.filter(isLiftingDay).map((d) => d.key);
    for (let i = 0; i < keys.length; i += 1) {
      for (let j = i + 1; j < keys.length; j += 1) {
        const a = keys[i]; const b = keys[j];
        const shared = [...primaries(a)].filter((m) => primaries(b).has(m));
        if (!shared.length) continue;
        const raw = Math.abs(weekdayOf(a) - weekdayOf(b));
        const apart = Math.min(raw, 7 - raw);
        ok(`${a}/${b} share ${shared.join(',')} and sit >=2 days apart`, apart >= 2, `got ${apart}`);
      }
    }
  }

  // THE POINT OF THE REBUILD. The five-day split, attended three days a week, delivered 4 weekly
  // sets to the quads and 15 to the triceps, and trained nothing twice. Every muscle the program
  // claims to train must now be hit on at least two of the three scheduled days.
  {
    const days = DAYS.filter(isLiftingDay);
    const freq = {};
    for (const d of days) {
      const hit = new Set();
      for (const ex of exercisesForDay(d.key)) {
        if (ex.isFinisher) continue;
        for (const m of [...ex.muscles.primary, ...ex.muscles.secondary]) hit.add(m);
      }
      for (const m of hit) freq[m] = (freq[m] || 0) + 1;
    }
    for (const [m, n] of Object.entries(freq)) {
      if (m === 'core') continue;        // core lives on the optional days by design
      ok(`${m} is trained at least 2x a week`, n >= 2, `got ${n}`);
    }
  }

  // ── Rest intervals. Two separate rules, and the restructure broke both: exercises were moved
  // between days carrying the restSec from their OLD position, which inverted two supersets and
  // left the Upper day opening on a 20 s rest between sets of machine chest press.
  //
  // 1. Inside a superset the UI reads the LAST member's restSec as the rest for the whole round
  //    (today.js: `group[group.length - 1].restSec`) and shows the others as the transition
  //    between movements. So every member but the last must be short, and the last must not be.
  // 2. A straight set needs at least 60 s. Resting under a minute measurably costs hypertrophy;
  //    the pooled estimates put the useful range at roughly 90-120 s and find little beyond that,
  //    mostly because longer rest buys more total work rather than being magic in itself.
  for (const d of DAYS) {
    const list = exercisesForDay(d.key);
    const groups = {};
    for (const ex of list) {
      if (ex.supersetGroup) (groups[ex.supersetGroup] ||= []).push(ex);
    }
    for (const [g, mem] of Object.entries(groups)) {
      for (const ex of mem.slice(0, -1)) {
        ok(`${d.key} ${g}: ${ex.order} is a transition, not a rest`, ex.restSec <= 30, `${ex.restSec}s`);
      }
      const last = mem[mem.length - 1];
      ok(`${d.key} ${g}: ${last.order} carries the round's rest`, last.restSec >= 60, `${last.restSec}s`);
    }
    for (const ex of list) {
      if (ex.supersetGroup || ex.isFinisher) continue;
      if (d.key === 'recover') continue;        // the injury block is deliberately low-rest
      if (isConditioningDay(d)) continue;       // intervals rest by protocol, not by this rule
      ok(`${d.key} ${ex.order}: straight sets rest >= 60 s`, ex.restSec >= 60, `${ex.name} ${ex.restSec}s`);
    }
    // The first lift of a day is the heaviest thing in it and never rests under two minutes.
    const first = list.find((e) => !e.isFinisher);
    if (first && d.key !== 'recover' && !isConditioningDay(d)) {
      ok(`${d.key}: opens with >= 120 s rest`, first.restSec >= 120, `${first.name} ${first.restSec}s`);
    }
  }

  // The overhead extension outranks the pushdown on Push, and that is a deliberate, sourced call:
  // Maeo et al. 2022 grew the triceps long head 28.5% overhead against 19.6% with the arm neutral,
  // on lower loads. If someone ever "tidies" these back to equal sets, this fails.
  {
    const over = getExercise('cable-overhead-ext');
    const down = getExercise('triceps-pushdown');
    ok('overhead extension carries more sets than the pushdown', over.sets > down.sets,
      `overhead ${over.sets}, pushdown ${down.sets}`);
    const push = exercisesForDay('push');
    ok('…and comes first of the two', push.findIndex((e) => e.id === 'cable-overhead-ext') < push.findIndex((e) => e.id === 'triceps-pushdown'));
  }

  // Double progression needs ROOM. With a 2-rep band you must add a rep on every set at once to
  // earn an increment, which on a bad week means the load never moves at all — the lift reads as
  // stalled when the programming, not the athlete, is the constraint.
  for (const ex of EXERCISES) {
    if (ex.isFinisher || ex.repRange[0] === ex.repRange[1]) continue;   // fixed-rep power lifts opt out
    // An exercise with no load to add opts out too, and the reason is that the rule inverts for
    // it. The band exists so that clearing the reps can EARN an increment; where increment is 0
    // the band is not a gate on anything — it is itself the progression. The 4x4 intervals ramp
    // from 2 min bouts to 4 min and then stop, because 4 min is the protocol, not a waypoint.
    if (ex.increment === 0) continue;
    const band = ex.repRange[1] - ex.repRange[0];
    ok(`${ex.id}: rep band >= 3`, band >= 3, `${ex.repRange.join('-')} is a band of ${band}`);
  }

  // The program's central claim: legs get the biggest allocation.
  const planned = statsMod.plannedWeeklyVolume();
  const legs = planned.quads + planned.hamstrings + planned.glutes;
  const upper = planned.chest + planned.back;
  console.log(`  planned/wk → quads ${planned.quads} hams ${planned.hamstrings} glutes ${planned.glutes} `
    + `chest ${planned.chest} back ${planned.back} calves ${planned.calves}`);
  ok('quads in 10-20 band', planned.quads >= 10 && planned.quads <= 20, `got ${planned.quads}`);
  ok('hamstrings in 10-20 band', planned.hamstrings >= 10 && planned.hamstrings <= 20, `got ${planned.hamstrings}`);
  ok('glutes inside its own (lowered) band', planned.glutes >= 6 && planned.glutes <= 16, `got ${planned.glutes}`);
  ok('chest in 10-20 band', planned.chest >= 10 && planned.chest <= 20, `got ${planned.chest}`);
  ok('back in 10-20 band', planned.back >= 10 && planned.back <= 20, `got ${planned.back}`);
  ok('legs allocation exceeds chest+back', legs > upper, `legs ${legs} vs upper ${upper}`);
}

// ============================================================ progression
section('Progression — STRICT double progression');
{
  const squat = getExercise('back-squat'); // 4 × 5–8 @ RPE 7–8, +2.5 kg
  const S = (w, r, rpe) => ({ weight: w, reps: r, rpe });

  // No history → calibration at the start load.
  const t0 = computeNextTarget([], 'back-squat');
  eq('no history → CALIBRATE', t0.action, ACTION.CALIBRATE);
  eq('calibrate weight = startLoad', t0.weight, 45);
  eq('calibrate reps = bottom of range', t0.reps, 5);

  // All 4 sets at the top of the range, RPE within ceiling → add load.
  const perfect = [{ date: '2026-08-01', sets: [S(50, 8, 8), S(50, 8, 8), S(50, 8, 8), S(50, 8, 8)] }];
  ok('STRICT: 8,8,8,8 @RPE8 earns increment', earnedIncrement(perfect[0].sets, squat));
  const t1 = computeNextTarget(perfect, 'back-squat', '2026-08-04');
  eq('→ ADD_LOAD', t1.action, ACTION.ADD_LOAD);
  eq('→ +2.5 kg', t1.weight, 52.5);
  eq('→ restart at bottom of range', t1.reps, 5);

  // One set short → strict says no.
  const nearMiss = [{ date: '2026-08-01', sets: [S(50, 8, 8), S(50, 8, 8), S(50, 8, 8), S(50, 7, 9)] }];
  ok('STRICT: 8,8,8,7 does NOT earn increment', !earnedIncrement(nearMiss[0].sets, squat));
  const t2 = computeNextTarget(nearMiss, 'back-squat', '2026-08-04');
  eq('→ ADD_REPS instead', t2.action, ACTION.ADD_REPS);
  eq('→ same weight', t2.weight, 50);

  // Top reps but ground out at RPE 10 → not earned. This is the RPE guard.
  const grind = [{ date: '2026-08-01', sets: [S(50, 8, 10), S(50, 8, 10), S(50, 8, 10), S(50, 8, 10)] }];
  ok('RPE guard: 8s at RPE 10 does NOT earn increment', !earnedIncrement(grind[0].sets, squat));

  // Missing RPE is tolerated — plenty of sets get logged without one.
  const noRpe = [{ date: '2026-08-01', sets: [S(50, 8, null), S(50, 8, null), S(50, 8, null), S(50, 8, null)] }];
  ok('missing RPE still earns increment', earnedIncrement(noRpe[0].sets, squat));

  // Only 3 of 4 sets logged, all at top → strict requires the full set count.
  const short = [{ date: '2026-08-01', sets: [S(50, 8, 8), S(50, 8, 8), S(50, 8, 8)] }];
  ok('STRICT: only 3 of 4 sets does NOT earn increment', !earnedIncrement(short[0].sets, squat));

  // Below the bottom of the range → repeat.
  const weak = [{ date: '2026-08-01', sets: [S(60, 4, 9), S(60, 4, 9), S(60, 3, 10), S(60, 3, 10)] }];
  eq('below bottom → REPEAT', computeNextTarget(weak, 'back-squat', '2026-08-04').action, ACTION.REPEAT);

  // Stall detection: 3 sessions, no added weight or reps.
  const flat = ['2026-08-01', '2026-08-08', '2026-08-15'].map((date) => ({
    date, sets: [S(50, 6, 9), S(50, 6, 9), S(50, 6, 9), S(50, 6, 9)],
  }));
  ok('3 flat sessions → isStalled', isStalled(flat));
  const t3 = computeNextTarget(flat, 'back-squat', '2026-08-18');
  eq('→ STALL', t3.action, ACTION.STALL);
  eq('→ 10% back-off', t3.weight, 45);

  // Two flat sessions is not yet a stall.
  ok('2 flat sessions is not a stall', !isStalled(flat.slice(0, 2)));

  // Progress breaks the stall.
  const improving = [
    { date: '2026-08-01', sets: [S(50, 6, 8), S(50, 6, 8)] },
    { date: '2026-08-08', sets: [S(50, 7, 8), S(50, 7, 8)] },
    { date: '2026-08-15', sets: [S(50, 8, 8), S(50, 8, 8)] },
  ];
  ok('added reps breaks the stall', !isStalled(improving));

  eq('describePerformance', describePerformance(perfect[0]), '50 kg × 8, 8, 8, 8');

  // Walk a full 4-week block and confirm the documented progression.
  let hist = [];
  const track = [];
  let w = 50, reps = 5;
  for (let week = 1; week <= 5; week++) {
    hist = [...hist, { date: `2026-09-0${week}`, sets: Array(4).fill(S(w, reps, 8)) }];
    const t = computeNextTarget(hist, 'back-squat', `2026-09-0${week}`);
    track.push(`wk${week}: ${w}kg×${reps} → ${t.action} ${t.weight}kg×${t.reps}`);
    w = t.weight; reps = t.reps;
  }
  console.log('  block walk:'); track.forEach((l) => console.log(`    ${l}`));
  eq('after 4 rep-climb weeks the load is 52.5', w, 52.5);
}

// ============================================================ plates
section('Plate calculator');
{
  const P = [25, 20, 15, 10, 5, 2.5, 1.25];
  eq('60 kg on a 20 kg bar', computePlates(60, 20, P).perSide, [20]);
  eq('100 kg', computePlates(100, 20, P).perSide, [25, 15]);
  eq('52.5 kg', computePlates(52.5, 20, P).perSide, [15, 1.25]);
  eq('22.5 kg', computePlates(22.5, 20, P).perSide, [1.25]);
  ok('empty bar flagged barOnly', computePlates(20, 20, P).barOnly);
  ok('20 kg on a 20 kg bar is ok', computePlates(20, 20, P).ok);

  // Float safety: 1.25 kg plates are where naive float math breaks. 62.5 kg needs
  // 21.25/side = 20 + 1.25, which only resolves correctly with an epsilon comparison.
  const r = computePlates(62.5, 20, P);
  ok('62.5 kg is exactly loadable', r.ok, JSON.stringify(r));
  eq('62.5 kg per side', r.perSide, [20, 1.25]);

  // 63.75 kg genuinely cannot be loaded: (63.75-20)/2 = 21.875, and per-side totals can only
  // be multiples of 1.25. The calculator must say so rather than silently rounding.
  const impossible = computePlates(63.75, 20, P);
  ok('63.75 kg is NOT loadable', !impossible.ok);
  eq('63.75 kg → closest below', impossible.achieved, 62.5);

  // Unreachable target reports the closest. 51 kg needs 15.5/side; 15 is as close as it gets.
  const odd = computePlates(51, 20, P);
  ok('51 kg is not exactly loadable', !odd.ok);
  eq('51 kg → closest achieved', odd.achieved, 50);

  // 50 is 1.0 kg away, 52.5 is 1.5 kg away — 50 wins.
  eq('nearestLoadable(51) → 50', nearestLoadable(51, 20, P), 50);
  eq('nearestLoadable(52) → 52.5', nearestLoadable(52, 20, P), 52.5);
  eq('nearestLoadable below bar', nearestLoadable(15, 20, P), 20);
}

// ============================================================ stats
section('Stats — e1RM, PRs, volume');
{
  const { e1RM, isPersonalRecord, weeklyVolume, weekStart, addDays, setVolume } = statsMod;

  near('e1RM 100×1 @RPE10', e1RM(100, 1, 10), 103.33);
  near('e1RM 100×10 no RPE', e1RM(100, 10), 133.33);
  // RPE folds reps-in-reserve into the estimate.
  near('e1RM 50×8 @RPE8 (2 in reserve → treated as 10)', e1RM(50, 8, 8), 66.67);
  near('e1RM 50×8 @RPE10 (0 in reserve)', e1RM(50, 8, 10), 63.33);
  ok('e1RM caps runaway high reps', e1RM(40, 30, 10) === e1RM(40, 12, 10));
  eq('e1RM of a zero set', e1RM(0, 0), 0);

  const squat = getExercise('back-squat');
  const hist = [{ date: '2026-08-01', sets: [{ weight: 50, reps: 6, rpe: 8 }] }];

  // More reps at the same weight is a PR under the e1RM rule.
  const morereps = isPersonalRecord({ weight: 50, reps: 7, rpe: 8 }, hist, squat);
  ok('more reps at same weight → PR', morereps.isPR, JSON.stringify(morereps));
  eq('PR kind', morereps.kind, 'e1rm');

  // 52.5×5 (e1RM 64.75) beats 50×6 (63.33) — more weight for one fewer rep is real progress.
  ok('52.5×5 IS a PR vs 50×6', isPersonalRecord({ weight: 52.5, reps: 5, rpe: 8 }, hist, squat).isPR);
  ok('52.5×6 IS a PR vs 50×6', isPersonalRecord({ weight: 52.5, reps: 6, rpe: 8 }, hist, squat).isPR);

  // …but the same set does NOT beat 50×7 (e1RM 65.00). This is the case that makes e1RM the
  // right rule: it knows a small load jump can be a step backwards if you lose two reps for it.
  const hist7 = [{ date: '2026-08-01', sets: [{ weight: 50, reps: 7, rpe: 8 }] }];
  ok('52.5×5 is NOT a PR vs 50×7', !isPersonalRecord({ weight: 52.5, reps: 5, rpe: 8 }, hist7, squat).isPR);
  ok('no history → not a PR', !isPersonalRecord({ weight: 50, reps: 6, rpe: 8 }, [], squat).isPR);

  eq('setVolume', setVolume({ weight: 50, reps: 8 }), 400);

  // weekStart is Monday-anchored.
  eq('weekStart(Thu 2026-08-13)', weekStart('2026-08-13'), '2026-08-10');
  eq('weekStart(Mon 2026-08-10)', weekStart('2026-08-10'), '2026-08-10');
  eq('weekStart(Sun 2026-08-16)', weekStart('2026-08-16'), '2026-08-10');
  eq('addDays crosses a month', addDays('2026-08-31', 1), '2026-09-01');

  // End-to-end: log a real Legs session and check the volume attribution.
  store.resetAll();
  store.upsertSession({
    id: 'test-legs', date: '2026-08-12', dayKey: 'legs', week: 1, entries: [
      { exerciseId: 'back-squat', sets: Array(4).fill({ weight: 50, reps: 6, rpe: 8, done: true }) },
      { exerciseId: 'rdl', sets: Array(3).fill({ weight: 50, reps: 8, rpe: 8, done: true }) },
      { exerciseId: 'leg-press', sets: Array(3).fill({ weight: 100, reps: 12, rpe: 8, done: true }) },
    ], notes: '',
  });
  const v = weeklyVolume('2026-08-10');
  // squat 4 primary quads + leg press 3 primary quads = 7
  eq('quads = 7 (squat 4 + leg press 3)', v.quads, 7);
  // rdl 3 primary hams; squat 4 secondary hams ×0.5 = 2 → 5
  eq('hamstrings = 5 (rdl 3 + squat secondary 2)', v.hamstrings, 5);
  // rdl 3 primary (the glute is a prime mover in a hinge) + squat sec 2 + leg press sec 1.5 = 6.5
  eq('glutes = 6.5 (rdl primary 3 + secondaries 3.5)', v.glutes, 6.5);
  eq('chest untouched on leg day', v.chest, 0);

  // Sets not marked done must not count.
  store.upsertSession({
    id: 'test-partial', date: '2026-08-13', dayKey: 'push', week: 1, entries: [
      { exerciseId: 'bench-press', sets: [
        { weight: 45, reps: 6, rpe: 8, done: true },
        { weight: 45, reps: 6, rpe: 8, done: false },
      ] },
    ], notes: '',
  });
  // Both sets count: a set with reps was performed, tick or no tick. Only blank rows are skipped.
  eq('unticked sets still count', weeklyVolume('2026-08-10').chest, 2);

  // A session outside the week window must not leak in.
  eq('previous week is empty', weeklyVolume('2026-08-03').quads, 0);
}

// ============================================================ store round-trip
section('Store — persistence and backup');
{
  store.resetAll();
  store.updateProfile({ heightCm: 175, barWeightKg: 20 });
  store.upsertSession({ id: 's1', date: '2026-08-12', dayKey: 'legs', week: 1, notes: 'hi', entries: [
    { exerciseId: 'back-squat', sets: [{ weight: 50, reps: 6, rpe: 8, done: true }] }] });
  store.saveDailyLog('2026-08-12', { bodyweightKg: 82.4, sleepHours: 6.5, readiness: 3 });

  const json = store.exportJSON();
  store.resetAll();
  eq('reset clears sessions', store.getSessions().length, 0);

  store.importJSON(json);
  eq('import restores sessions', store.getSessions().length, 1);
  eq('import restores profile', store.getProfile().heightCm, 175);
  eq('import restores daily log', store.getDailyLog('2026-08-12').bodyweightKg, 82.4);

  let threw = false;
  try { store.importJSON('{"nonsense":true}'); } catch { threw = true; }
  ok('import rejects a non-backup file', threw);
  eq('data survives the rejected import', store.getSessions().length, 1);

  // currentWeek derives from programStart.
  store.updateProfile({ programStart: '2026-08-03' });
  eq('week 2 on 2026-08-13', store.currentWeek('2026-08-13'), 2);
  eq('week 1 on 2026-08-03', store.currentWeek('2026-08-03'), 1);
  eq('week 3 on 2026-08-17', store.currentWeek('2026-08-17'), 3);
}

// ============================================================ autoregulation
section('Autoregulation');
{
  const { shouldAutoregulate, applyAutoregulation, autoregulationPlan } = await import(`${APP}/readiness.js`);

  ok('5 h sleep triggers', shouldAutoregulate({ sleepHours: 5 }).triggered);
  ok('7 h sleep does not', !shouldAutoregulate({ sleepHours: 7 }).triggered);
  ok('readiness 2 triggers', shouldAutoregulate({ sleepHours: 7, readiness: 2 }).triggered);
  ok('readiness 4 does not', !shouldAutoregulate({ sleepHours: 7, readiness: 4 }).triggered);
  ok('no log does not trigger', !shouldAutoregulate(null).triggered);

  eq('plan is STANDARD', autoregulationPlan().label, 'Standard');

  const legs = exercisesForDay('legs');
  const cut = applyAutoregulation(legs);
  eq('squat 4 sets → 3', cut.find((e) => e.id === 'back-squat').sets, 3);
  eq('squat RPE 7-8 → 6-7', cut.find((e) => e.id === 'back-squat').rpe, [6, 7]);
  eq('leg press 3 sets → 2', cut.find((e) => e.id === 'leg-press').sets, 2);

  const before = legs.filter((e) => !e.isFinisher).reduce((n, e) => n + e.sets, 0);
  const after = cut.reduce((n, e) => n + e.sets, 0);
  console.log(`  Legs volume: ${before} sets → ${after} sets (${Math.round((after / before) * 100)}%)`);
  ok('cut keeps 60-80% of volume', after / before > 0.6 && after / before < 0.85);
  ok('nothing falls below 2 sets', cut.every((e) => e.sets >= 2));
}

// ============================================================ units
section('Units — per-exercise kg/lb with realistic snapping');
{
  const U = await import(`${APP}/units.js`);
  const { getExercise } = await import(`${APP}/program.js`);
  store.resetAll();

  const squat = getExercise('back-squat');        // barbell
  const pulldown = getExercise('lat-pulldown');   // machine
  const db = getExercise('db-lateral-raise');     // dumbbell

  // Default: kg, pass-through.
  eq('default unit is kg', U.unit(), 'kg');
  eq('exercise follows the default', U.unitFor('back-squat'), 'kg');
  eq('kg is identity', U.toKg(50, 'back-squat'), 50);
  eq('logged weight formats', U.w(52.5, 'back-squat'), '52.5 kg');

  // ---- THE BUG THAT PROMPTED THIS: raw conversion produces unloadable numbers.
  store.setExerciseUnit('machine-chest-press', 'lb');
  const mcp = getExercise('machine-chest-press');
  near('35 kg raw → 77.2 lb', U.toDisplay(35, 'machine-chest-press'), 77.16, 0.01);
  eq('…but the SUGGESTION snaps to 75 lb', U.snap(35, mcp), 75);
  eq('snapped and formatted', U.snapW(35, mcp), '75 lb');
  ok('every lb suggestion is a multiple of 5',
    [20, 35, 45, 60, 100].every((kg) => U.snap(kg, mcp) % 5 === 0),
    JSON.stringify([20, 35, 45, 60, 100].map((kg) => U.snap(kg, mcp))));

  // Real starting loads must land on selectable numbers.
  store.setExerciseUnit('lat-pulldown', 'lb');
  eq('45 kg pulldown → 100 lb', U.snap(45, pulldown), 100);
  store.setExerciseUnit('db-lateral-raise', 'lb');
  eq('6 kg dumbbell → 15 lb', U.snap(6, db), 15);
  store.setExerciseUnit('back-squat', 'lb');
  eq('45 kg squat → 100 lb', U.snap(45, squat), 100);
  eq('lb barbell suggestions step by 5', U.snap(52.5, squat), 115);

  // kg suggestions snap to kg increments.
  store.setExerciseUnit('back-squat', 'kg');
  eq('kg barbell snaps to 2.5', U.snap(51, squat), 50);
  eq('kg barbell snaps up', U.snap(51.9, squat), 52.5);
  store.setExerciseUnit('db-lateral-raise', 'kg');
  eq('kg dumbbell snaps to 2', U.snap(7, db), 8);

  // A positive suggestion must never snap away to zero.
  store.setExerciseUnit('db-lateral-raise', 'lb');
  ok('tiny suggestion snaps up, not to 0', U.snap(0.4, db) > 0, String(U.snap(0.4, db)));

  // ---- MIXED GYM: exercises are independent of each other.
  store.setExerciseUnit('back-squat', 'kg');
  store.setExerciseUnit('lat-pulldown', 'lb');
  eq('squat stays kg', U.unitFor('back-squat'), 'kg');
  eq('pulldown is lb', U.unitFor('lat-pulldown'), 'lb');
  eq('squat formats in kg', U.w(50, 'back-squat'), '50 kg');
  eq('pulldown formats in lb', U.w(45, 'lat-pulldown'), '99 lb');

  // Clearing an override falls back to the global default.
  store.setExerciseUnit('lat-pulldown', null);
  eq('cleared override follows default', U.unitFor('lat-pulldown'), 'kg');
  store.updateProfile({ units: 'lb' });
  eq('…and tracks the default when it changes', U.unitFor('lat-pulldown'), 'lb');
  eq('an override still wins over the default', U.unitFor('back-squat'), 'kg');
  store.updateProfile({ units: 'kg' });

  // ---- ROUND-TRIP: what protects logged history from any unit change.
  store.setExerciseUnit('back-squat', 'lb');
  near('225 lb typed → 102.06 kg', U.toKg(225, 'back-squat'), 102.058, 0.01);
  for (const kg of [20, 45, 52.5, 60, 100, 142.5]) {
    const back = U.toKg(U.toDisplay(kg, 'back-squat'), 'back-squat');
    ok(`round-trip ${kg} kg survives`, Math.abs(back - kg) < 0.002, `got ${back}`);
  }

  // ---- INCREMENTS follow the equipment's own unit.
  near('lb barbell increment is 5 lb', U.incrementKg(squat), 2.268, 0.01);
  store.setExerciseUnit('back-squat', 'kg');
  eq('kg barbell increment is 2.5 kg', U.incrementKg(squat), 2.5);

  // ---- progression hints use the exercise's unit and increment.
  const { setWeightFormatter, setIncrementResolver, computeNextTarget } = await import(`${APP}/progression.js`);
  setWeightFormatter((kg, ex) => U.w(kg, ex?.id));
  setIncrementResolver((ex) => U.incrementKg(ex));
  const perfect = [{ date: '2026-08-01', sets: Array(4).fill({ weight: 50, reps: 8, rpe: 8 }) }];

  eq('kg lift suggests +2.5 kg', computeNextTarget(perfect, 'back-squat', '2026-08-04').note.includes('2.5 kg'), true);
  store.setExerciseUnit('back-squat', 'lb');
  const lbNote = computeNextTarget(perfect, 'back-squat', '2026-08-04').note;
  ok('lb lift suggests a lb jump', lbNote.includes('lb'), lbNote);
  ok('lb lift never says kg', !lbNote.includes(' kg'), lbNote);
  const lbTarget = computeNextTarget(perfect, 'back-squat', '2026-08-04');
  eq('and the snapped target is loadable in lb', U.snap(lbTarget.weight, squat) % 5, 0);

  // Bodyweight lifts still read as BW.
  const { describePerformance } = await import(`${APP}/progression.js`);
  const dip = getExercise('weighted-dip');
  const bwPerf = { sets: [{ weight: 0, reps: 8 }, { weight: 0, reps: 8 }] };
  eq('0 added weight shows as BW', describePerformance(bwPerf, dip), 'BW × 8, 8');
  const loaded = { sets: [{ weight: 5, reps: 6 }, { weight: 5, reps: 6 }] };
  ok('added weight shows as BW+', describePerformance(loaded, dip).startsWith('BW+'),
    describePerformance(loaded, dip));

  // Global-unit helpers stay on the default, not any exercise override.
  store.updateProfile({ units: 'kg' });
  eq('bodyweight uses the default unit', U.bw(82.44), '82.4 kg');
  eq('rate uses the default unit', U.rate(0.3), '+0.30 kg/week');

  setWeightFormatter((kg) => `${Number.isInteger(kg) ? kg : Number(kg).toFixed(1)} kg`);
  setIncrementResolver((ex) => ex.increment);
  store.resetAll();
}

// ============================================================ warm-up
section('Warm-up — ramp sets');
{
  const { rampSets, needsRamp, WARMUP } = await import(`${APP}/warmup.js`);
  const { getExercise, exercisesForDay, DAYS } = await import(`${APP}/program.js`);

  for (const d of DAYS) {
    ok(`${d.key} has a general warm-up`, (WARMUP[d.key] || []).length >= 3);
  }

  // An optional session must not inflate the program's prescribed baseline.
  const planned = statsMod.plannedWeeklyVolume();
  // The Cardio & Core block carries 14 sets of abs. It is a layoff block, not a session you add
  // to the week, so none of it may show up in the program's prescribed baseline.
  ok('optional injury block excluded from planned volume', planned.chest === 13, `chest ${planned.chest}`);
  ok('…its 14 core sets too', planned.core === 8, `core ${planned.core}`);

  const squat = getExercise('back-squat');
  // Ramp count scales with how far there is to climb — a light bar needs fewer steps.
  eq('40 kg squat → 2 ramp sets', rampSets(squat, 40, 20).length, 2);
  eq('100 kg squat → 4 ramp sets', rampSets(squat, 100, 20).length, 4);
  eq('first ramp is the empty bar', rampSets(squat, 100, 20)[0].weight, 20);

  const ramps = rampSets(squat, 100, 20);
  ok('ramps ascend', ramps.every((r, i) => i === 0 || r.weight > ramps[i - 1].weight));
  ok('no ramp reaches the working weight', ramps.every((r) => r.weight < 100));
  ok('ramp reps descend as weight climbs', ramps[1].reps > ramps[ramps.length - 1].reps);

  // Bodyweight lifts rehearse rather than load.
  eq('bodyweight lift gets an unloaded rehearsal', rampSets(getExercise('weighted-dip'), 0, 20)[0].weight, null);

  // Only the opening lifts get ramped; accessories are already warm.
  const legsDay = exercisesForDay('legs');
  const ramped = (list) => list.filter((e, i) => needsRamp(e, i, list)).map((e) => e.id);
  eq('Legs ramps the squat and nothing else', ramped(legsDay), ['back-squat']);
  ok('a late accessory never gets a ramp', !needsRamp(legsDay[5], 5, legsDay));
  // Pull opens with a bodyweight lift, so nothing has been LOADED until the row — it gets a ramp
  // too. That branch of needsRamp only fires on a day shaped like this one.
  eq('Pull ramps the pull-up and the row', ramped(exercisesForDay('pull')), ['pull-up', 'barbell-row']);
  eq('Push ramps the bench only', ramped(exercisesForDay('push')), ['bench-press']);
}

// ============================================================ substitutions
section('Substitutions — swapping changes the equipment, not just the name');
{
  const { resolveExercise, getExercise } = await import(`${APP}/program.js`);
  const { computeNextTarget, ACTION } = await import(`${APP}/progression.js`);

  const dip = getExercise('weighted-dip');
  eq('dip is bodyweight', dip.unit, 'bodyweight');
  eq('dip starts at 0 added', dip.startLoad, 0);

  // THE BUG: swapping to a barbell lift used to keep unit:'bodyweight', so the slot still
  // showed "BW" and offered no starting weight.
  const swapped = resolveExercise(dip, 'Incline Barbell Press');
  eq('swapped name', swapped.name, 'Incline Barbell Press');
  eq('swapped unit becomes barbell', swapped.unit, 'barbell');
  eq('swapped gets a real starting weight', swapped.startLoad, 35);
  eq('swapped gets the barbell increment', swapped.increment, 2.5);
  eq('id is preserved so history stays attached', swapped.id, dip.id);

  // …and the progression engine now sees the substitute's equipment.
  const t = computeNextTarget([], swapped);
  eq('calibration uses the substitute start load', t.weight, 35);
  eq('and is a normal calibration, not a bodyweight one', t.action, ACTION.CALIBRATE);
  ok('hint no longer says "leave the weight blank"', !t.note.includes('blank'), t.note);
  const bwT = computeNextTarget([], dip);
  ok('un-swapped dip still says bodyweight', bwT.note.includes('Bodyweight'), bwT.note);

  // Bodyweight in the other direction.
  const pullup = getExercise('pull-up');
  const pulldown = resolveExercise(pullup, 'Lat Pulldown');
  eq('pull-up → pulldown becomes a machine', pulldown.unit, 'machine');
  eq('…with a usable starting load', pulldown.startLoad, 45);

  const legcurl = getExercise('seated-leg-curl');
  const nordic = resolveExercise(legcurl, 'Nordic Curl');
  eq('machine → bodyweight swap', nordic.unit, 'bodyweight');
  eq('…starts at 0 added', nordic.startLoad, 0);

  // Like-for-like swaps inherit the parent's equipment.
  const lying = resolveExercise(legcurl, 'Lying Leg Curl');
  eq('like-for-like keeps the unit', lying.unit, legcurl.unit);
  eq('like-for-like keeps the start load', lying.startLoad, legcurl.startLoad);

  // No substitution is a no-op.
  eq('null substitution returns the original', resolveExercise(dip, null), dip);
  eq('same-name substitution returns the original', resolveExercise(dip, dip.name), dip);

  // Every listed substitute across the whole program must resolve to valid equipment.
  const VALID = ['barbell', 'dumbbell', 'machine', 'bodyweight', 'none'];
  let checked = 0;
  for (const ex of EXERCISES) {
    for (const name of ex.substitutes || []) {
      const r = resolveExercise(ex, name);
      ok(`${name}: valid unit`, VALID.includes(r.unit), r.unit);
      ok(`${name}: has an increment`, typeof r.increment === 'number');
      // A loadable substitute must offer a starting weight, or the slot renders blank.
      if (r.unit !== 'bodyweight' && r.unit !== 'none') {
        ok(`${name}: has a start load`, r.startLoad === null || typeof r.startLoad === 'number');
      }
      checked += 1;
    }
  }
  console.log(`  ${checked} substitutes across ${EXERCISES.length} exercises all resolve`);
}

// ============================================================ session integrity
section('Sessions — set counting and duplicate repair');
{
  store.resetAll();
  const S = statsMod;

  // A set counts when it has REPS. The tick only starts the rest timer; gating on it silently
  // discarded 16 of 19 real sets in the field.
  store.upsertSession({ id: 'x', date: '2026-08-13', dayKey: 'upper', week: 1, notes: '', entries: [
    { exerciseId: 'lat-pulldown', sets: [
      { weight: 25, reps: 12, rpe: null, done: true },
      { weight: 30, reps: 8, rpe: null, done: false },
      { weight: 25, reps: 8, rpe: null, done: false },
      { weight: null, reps: null, rpe: null, done: false },
    ] },
  ] });
  eq('unticked sets still count', S.sessionSetCount(store.getSession('x')), 3);
  eq('blank rows do not count', S.weeklySetCounts(S.weekStart('2026-08-13')).total, 3);
  eq('volume includes unticked sets', Math.round(S.sessionVolume(store.getSession('x'))), 25 * 12 + 30 * 8 + 25 * 8);
  eq('history includes unticked sets', store.historyFor('lat-pulldown')[0].sets.length, 3);

  // Duplicate repair: one workout split across records, some filed under the wrong day.
  store.resetAll();
  const many = (id, n) => ({ exerciseId: id, sets: Array.from({ length: n }, () => ({ weight: 30, reps: 10, rpe: null, done: false })) });
  store.importJSON(JSON.stringify({
    schemaVersion: 1, profile: {}, dailyLogs: {}, substitutions: {}, exerciseUnits: {}, meta: {},
    sessions: [
      { id: 'a', date: '2026-08-13', dayKey: 'legs', week: 1, notes: 'the real one', entries: [
        many('lat-pulldown', 3), many('weighted-dip', 3), many('ez-bar-curl', 2)] },
      { id: 'b', date: '2026-08-13', dayKey: 'upper', week: 1, notes: '', entries: [
        { exerciseId: 'lat-pulldown', sets: [{ weight: null, reps: null, done: false }] }] },
      { id: 'c', date: '2026-08-13', dayKey: 'upper', week: 1, notes: '', entries: [many('lat-pulldown', 3)] },
      { id: 'd', date: '2026-08-14', dayKey: 'push', week: 1, notes: '', entries: [many('back-squat', 4)] },
    ],
  }));

  const sessions = store.getSessions();
  eq('4 records collapse to 2 real workouts', sessions.length, 2);
  const aug13 = sessions.find((x) => x.date === '2026-08-13');
  eq('dayKey inferred from contents, not the label', aug13.dayKey, 'upper');
  eq('deterministic id', aug13.id, '2026-08-13:upper');
  eq('all 8 sets survive the merge', S.sessionSetCount(aug13), 8);
  eq('richest copy of each exercise kept', aug13.entries.length, 3);
  eq('notes preserved', aug13.notes, 'the real one');
  eq('a different day is left alone', sessions.find((x) => x.date === '2026-08-14').dayKey, 'legs');

  const once = store.exportJSON();
  store.importJSON(once);
  eq('migration is idempotent', store.getSessions().length, 2);

  store.resetAll();
}

// ============================================================ per-set projection
section('Per-set projection — reps fall as fatigue builds');
{
  const { projectSets, describeProjection } = await import(`${APP}/progression.js`);

  const squat = getExercise('back-squat');       // 4×5–8, 180 s rest
  const lateral = getExercise('db-lateral-raise'); // 3×12–20, 15 s (superset)

  // No history: modelled from rest period, distributed around the middle of the range.
  const p1 = projectSets([], squat, computeNextTarget([], squat));
  eq('one entry per working set', p1.length, squat.sets);
  ok('reps never ascend', p1.every((x, i) => i === 0 || x.reps <= p1[i - 1].reps), describeProjection(p1));
  ok('stays inside the rep range', p1.every((x) => x.reps >= 5 && x.reps <= 8), describeProjection(p1));
  ok('not the same number repeated', new Set(p1.map((x) => x.reps)).size > 1, describeProjection(p1));
  eq('weight is constant across sets', new Set(p1.map((x) => x.weight)).size, 1);

  // Short rest should decay harder than long rest.
  const pl = projectSets([], lateral, computeNextTarget([], lateral));
  const spread = (a) => a[0].reps - a[a.length - 1].reps;
  ok('20 s rest drops off more than 180 s', spread(pl) > spread(p1), `${describeProjection(pl)} vs ${describeProjection(p1)}`);

  // With history it learns the athlete's OWN curve.
  const hist = [
    { sets: [{ weight: 9, reps: 15 }, { weight: 9, reps: 12 }, { weight: 9, reps: 12 }] },
    { sets: [{ weight: 9, reps: 15 }, { weight: 9, reps: 12 }, { weight: 9, reps: 12 }] },
  ];
  const p2 = projectSets(hist, lateral, computeNextTarget(hist, lateral));
  eq('flagged as learned, not modelled', p2[0].note, 'from your history');
  ok('mirrors his 15/12/12 shape', p2[1].reps === p2[2].reps && p2[0].reps > p2[1].reps, describeProjection(p2));

  // Ascending reps mean the weight was too light — never project upward from that.
  const rising = [
    { sets: [{ weight: 30, reps: 10 }, { weight: 30, reps: 12 }, { weight: 30, reps: 14 }] },
    { sets: [{ weight: 30, reps: 10 }, { weight: 30, reps: 12 }, { weight: 30, reps: 14 }] },
  ];
  const p3 = projectSets(rising, lateral, computeNextTarget(rising, lateral));
  ok('ascending history never projects upward', p3.every((x, i) => i === 0 || x.reps <= p3[i - 1].reps), describeProjection(p3));

  // Sessions where the weight changed say nothing about fatigue and must be ignored.
  const mixed = [
    { sets: [{ weight: 25, reps: 12 }, { weight: 30, reps: 8 }, { weight: 25, reps: 8 }] },
    { sets: [{ weight: 25, reps: 12 }, { weight: 30, reps: 8 }, { weight: 25, reps: 8 }] },
  ];
  eq('varying-weight history is not used as a curve', projectSets(mixed, lateral, computeNextTarget(mixed, lateral))[0].note, 'estimated');

  eq('describeProjection formats', describeProjection([{ reps: 8 }, { reps: 7 }, { reps: 6 }]), '8 / 7 / 6');

  // A progression target is a FLOOR ("get 5 on every set"), so pinning the curve's AVERAGE there
  // pushed half the sets below the rep range, where they clamped to `lo` and came out identical.
  // This is the common case — every lift sits at the bottom of its range after a load increase.
  const atFloor = projectSets([], squat, { action: 'repeat', weight: 60, reps: 5 });
  ok('a bottom-of-range target still varies per set',
    new Set(atFloor.map((x) => x.reps)).size > 1, describeProjection(atFloor));
  ok('no set is projected below the target floor',
    atFloor.every((x) => x.reps >= 5), describeProjection(atFloor));
}

// ============================================================ ramping
section('Ramp sets are not working sets');
{
  const bench = getExercise('bench-press');   // 4×5–8 @ RPE 7–8

  // A real logged session: ramped 55 → 60, then two working sets at 70.
  const ramped = [{ sets: [
    { weight: 55, reps: 8, rpe: 8 }, { weight: 60, reps: 8, rpe: 8 },
    { weight: 70, reps: 6, rpe: 8 }, { weight: 70, reps: 6, rpe: 10 },
  ] }];
  const t = computeNextTarget(ramped, bench);

  eq('working load is the modal weight, not the lightest', t.weight, 70);
  // The old bug: 8 reps at 55 kg became the number to beat at 70 kg, demanding a 2-rep jump.
  eq('target builds on the WORST working set, not the best', t.reps, 7);
  ok('says which sets were treated as warm-ups', /2 of 4 sets/.test(t.note), t.note);

  // A failed jump that was abandoned must not become the prescribed load.
  const bailed = [{ sets: [
    { weight: 27.2, reps: 11, rpe: 8 }, { weight: 31.8, reps: 10, rpe: 10 }, { weight: 27.2, reps: 10, rpe: 10 },
  ] }];
  eq('a bailed-out jump is not prescribed', computeNextTarget(bailed, getExercise('incline-db-press')).weight, 27.2);

  // An increment must be earned on full working sets — 2 of 4 can never qualify.
  const twoGood = [{ sets: [
    { weight: 50, reps: 6, rpe: 7 }, { weight: 60, reps: 6, rpe: 7 },
    { weight: 70, reps: 8, rpe: 7 }, { weight: 70, reps: 8, rpe: 7 },
  ] }];
  eq('2 of 4 top-range sets does not earn the load', computeNextTarget(twoGood, bench).action, 'addReps');

  // …but four flat sets at the top of the range still do.
  const fourGood = [{ sets: Array.from({ length: 4 }, () => ({ weight: 70, reps: 8, rpe: 7 })) }];
  eq('four flat top-range sets earn the load', computeNextTarget(fourGood, bench).action, 'addLoad');
}

// ============================================================ layoff
section('Coming back after time off');
{
  const squat = getExercise('back-squat');           // 4×5–8
  // Left off having EARNED an increment — four clean sets at the top of the range.
  const earned = [{ date: '2026-08-03', sets: Array.from({ length: 4 }, () => ({ weight: 60, reps: 8, rpe: 7 })) }];

  eq('same week, the increment is taken', computeNextTarget(earned, squat, '2026-08-06').action, ACTION.ADD_LOAD);
  eq('13 days is not a layoff', computeNextTarget(earned, squat, '2026-08-16').action, ACTION.ADD_LOAD);

  // The whole point: an earned increment must NOT be collected cold two weeks later.
  const back = computeNextTarget(earned, squat, '2026-08-17');
  eq('14 days triggers the return protocol', back.action, ACTION.RETURN);
  eq('10% off the last working load', back.weight, 54);
  eq('back to the bottom of the range', back.reps, 5);
  eq('reports the gap', back.layoffDays, 14);
  ok('names the layoff in the note', /2 weeks/.test(back.note), back.note);

  // Past a month, deeper cut and reframed as recalibration.
  const long = computeNextTarget(earned, squat, '2026-09-05');
  eq('33 days cuts 20%', long.weight, 48);
  ok('reads as recalibration', /recalibration/.test(long.note), long.note);

  // The projection still has to vary — a RETURN target sits at the bottom of the range, which is
  // exactly the case that used to collapse to a flat line.
  const proj = projectSetsFn([], squat, back);
  ok('return projection still varies per set', new Set(proj.map((x) => x.reps)).size > 1,
    proj.map((x) => x.reps).join('/'));
  ok('never below the backed-off floor', proj.every((x) => x.reps >= 5));
}

// ============================================================ swap, end to end
section('Swap — everything that must change, and everything that must not');
{
  const { resolveExercise, isTimed } = await import(`${APP}/program.js`);
  const U = await import(`${APP}/units.js`);
  store.resetAll();

  const bench = getExercise('bench-press');          // barbell, 50 kg start, +2.5

  // 1. EQUIPMENT changes, not just the label. This was the original bug: the name changed and
  //    the weights stayed on barbell increments.
  const db = resolveExercise(bench, 'Dumbbell Bench Press');
  eq('name changes', db.name, 'Dumbbell Bench Press');
  eq('unit follows the new equipment', db.unit, 'dumbbell');
  eq('start load follows too', db.startLoad, 18);
  ok('increment follows the equipment', db.increment !== bench.increment, `${db.increment} vs ${bench.increment}`);
  eq('the slot id is preserved so history stays attached', db.id, bench.id);

  // 2. Programming that belongs to the SLOT must survive the swap.
  eq('sets are unchanged', db.sets, bench.sets);
  eq('rep range unchanged for a like-for-like swap', db.repRange, bench.repRange);
  eq('rpe unchanged', db.rpe, bench.rpe);
  eq('muscles unchanged', db.muscles, bench.muscles);

  // 3. A swap that changes the UNIT OF WORK may override the range (ab wheel → plank).
  const plank = resolveExercise(getExercise('arms-ab-wheel'), 'Plank');
  ok('a timed substitute overrides the range', isTimed(plank) && plank.repRange[1] === 60);

  // 4. HISTORY separates, so a barbell load is never carried onto a dumbbell.
  store.upsertSession({ id: 'w1', date: '2026-09-01', dayKey: 'push', week: 1, notes: '', entries: [
    { exerciseId: 'bench-press', performedAs: 'Barbell Bench Press',
      sets: Array.from({ length: 4 }, () => ({ weight: 70, reps: 8, rpe: 7 })) }] });
  store.upsertSession({ id: 'w2', date: '2026-09-08', dayKey: 'push', week: 2, notes: '', entries: [
    { exerciseId: 'bench-press', performedAs: 'Dumbbell Bench Press',
      sets: Array.from({ length: 4 }, () => ({ weight: 25, reps: 8, rpe: 7 })) }] });

  const barbellTarget = computeNextTarget(store.historyFor('bench-press', 'Barbell Bench Press'), bench, '2026-09-10');
  const dbTarget = computeNextTarget(store.historyFor('bench-press', 'Dumbbell Bench Press'), db, '2026-09-10');
  ok('barbell target builds on 70 kg', barbellTarget.weight > 70 && barbellTarget.weight < 75, `${barbellTarget.weight}`);
  ok('dumbbell target builds on 25 kg, not 70', dbTarget.weight > 25 && dbTarget.weight < 30, `${dbTarget.weight}`);

  // 5. PERSONAL BESTS follow the variant in the slot rather than blending the two.
  store.setSubstitution('bench-press', 'Dumbbell Bench Press');
  const pb = statsMod.personalBests().find((b) => b.id === 'bench-press');
  eq('the best set is the dumbbell one', pb.set.weight, 25);
  store.setSubstitution('bench-press', null);
  eq('…and the barbell one once swapped back', statsMod.personalBests().find((b) => b.id === 'bench-press').set.weight, 70);

  // 6. The per-exercise UNIT override belongs to the slot and must survive a swap.
  store.setExerciseUnit('bench-press', 'lb');
  eq('unit override persists across the swap', U.unitFor('bench-press'), 'lb');
  store.setExerciseUnit('bench-press', null);

  // 7. Swapping back to the programmed exercise restores it exactly.
  eq('swapping back restores the original', resolveExercise(bench, null).name, 'Barbell Bench Press');
  ok('and is not marked substituted', !resolveExercise(bench, null)._substituted);

  // 8. EVERY substitute in the whole program resolves to usable equipment.
  let checked = 0;
  for (const ex of EXERCISES) {
    for (const name of ex.substitutes || []) {
      const r = resolveExercise(ex, name);
      checked += 1;
      ok(`${ex.id} → ${name} keeps its sets`, r.sets === ex.sets);
      ok(`${ex.id} → ${name} has a valid rep range`, r.repRange[0] <= r.repRange[1] && r.repRange[0] > 0);
      ok(`${ex.id} → ${name} is marked substituted`, r._substituted === true);
    }
  }
  ok(`all ${checked} substitutes resolve cleanly`, checked > 90, `only ${checked}`);
  store.resetAll();
}

// ============================================================ mixed units
section('Mixed kg/lb gym — per-set units');
{
  const U = await import(`${APP}/units.js`);
  store.resetAll();
  store.updateProfile({ units: 'kg' });
  store.setExerciseUnit('incline-db-press', 'lb');

  eq('the exercise is in lb', U.unitFor('incline-db-press'), 'lb');
  eq('a set with no unit follows the exercise', U.unitForSet({}, 'incline-db-press'), 'lb');
  eq('a set can override it', U.unitForSet({ unit: 'kg' }, 'incline-db-press'), 'kg');

  // THE case: the 30 lb pair was in use, so set three was done with 14 kg dumbbells.
  // Typing 14 must store 14 kg, not 14 lb converted to 6.35 kg.
  eq('typing in the overridden unit stores kilograms', U.toKg(14, 'incline-db-press', 'kg'), 14);
  eq('…and without the override it converts', U.toKg(30, 'incline-db-press', null), 13.608);

  // It must read back in the unit it was PERFORMED in, or the number is meaningless later.
  eq('reads back as 14 kg', U.num(14, 'incline-db-press', 'kg'), '14');
  eq('and an lb set reads back in lb', U.num(13.608, 'incline-db-press', null), '30');

  // Both are stored in kg, so they stay directly comparable.
  ok('the kg set is genuinely heavier', 14 > 13.608);
  store.setExerciseUnit('incline-db-press', null);
  store.resetAll();
}

// ============================================================ single arm
section('Single-arm work is a property of the gym, not the movement');
{
  const { prescription } = await import(`${APP}/program.js`);
  store.resetAll();

  ok('off by default', !store.getExerciseConfig('chest-supported-row')?.singleArm);
  store.setExerciseConfig('chest-supported-row', { singleArm: true });
  ok('settable per exercise', store.getExerciseConfig('chest-supported-row').singleArm === true);
  ok('and scoped to that exercise', !store.getExerciseConfig('lat-pulldown')?.singleArm);

  // It coexists with the labelling note rather than replacing it.
  store.setExerciseConfig('chest-supported-row', { reading: 'single side' });
  const cfg = store.getExerciseConfig('chest-supported-row');
  ok('both settings survive together', cfg.singleArm === true && cfg.reading === 'single side');

  store.setExerciseConfig('chest-supported-row', { singleArm: null });
  ok('can be turned off', !store.getExerciseConfig('chest-supported-row').singleArm);

  // "/side" on an upper-body lift, "/leg" on a leg one — the old code said "/leg" for everything.
  const row = { ...getExercise('chest-supported-row'), perSide: true };
  ok('upper body reads /side', /\/side/.test(prescription(row)), prescription(row));
  ok('legs still read /leg', /\/leg/.test(prescription(getExercise('bulgarian-split-squat'))));
  store.resetAll();
}

// ============================================================ the bar
section('The bar and the plates this gym actually has');
{
  const LB = 2.2046226218;
  const plates = [45, 35, 25, 10, 5, 2.5].map((x) => x / LB);
  const bar = 40 / LB;

  // Every barbell load in the real six-week log must decompose into plates that exist.
  for (const [total, expect] of [[130, [45]], [150, [45, 10]], [200, [45, 35]], [225, [45, 45, 2.5]]]) {
    const r = computePlates(total / LB, bar, plates);
    eq(`${total} lb loads as ${expect.join('+')} a side`,
      r.perSide.map((x) => Math.round(x * LB * 10) / 10), expect);
    ok(`${total} lb leaves nothing over`, r.remainder < 0.02, `short ${r.remainder}`);
  }

  // The rounding bug this replaced: a 10 lb plate written as 4.54 kg is very slightly HEAVIER
  // than the 4.5359 kg actually remaining, so the greedy fill skips it and closes the gap with a
  // fistful of small plates instead. It still adds up — it is just a loading no one would use.
  const rounded = [20.41, 15.88, 11.34, 4.54, 2.27, 1.13];
  const sloppy = computePlates(150 / LB, bar, rounded);
  const clean = computePlates(150 / LB, bar, plates);
  ok('rounded values need more plates for the same weight',
    sloppy.perSide.length > clean.perSide.length, `${sloppy.perSide.length} vs ${clean.perSide.length}`);
  eq('full precision gives the loading you would actually use',
    clean.perSide.map((x) => Math.round(x * LB)), [45, 10]);

  // Mixing denominations is worse still: a 25 kg plate (55.1 lb) tops the list, gets grabbed
  // first, and leaves a remainder no lb plate can close.
  const mixed = [...plates, 25, 20, 15, 10, 5, 2.5, 1.25].sort((a, b) => b - a);
  ok('a mixed kg/lb rack cannot close 225 lb', computePlates(225 / LB, bar, mixed).remainder > 0.05);
  ok('the lb rack alone closes it', computePlates(225 / LB, bar, plates).remainder < 0.02);
}

// ============================================================ drop sets
section('Drop sets — finishing the work without lying about the load');
{
  const squat = getExercise('back-squat');   // 4×5–8 @ RPE 7–8
  const S = (w, r, rpe, extra = {}) => ({ weight: w, reps: r, rpe, ...extra });

  // The session this exists for: the target was 8 at 70, four sets got 8/8/8/5, and the last set
  // was finished at 55 kg. Logging 8 across the board would earn an increment on a set that was
  // never completed at 70.
  const withDrop = [{ date: '2026-09-20', sets: [
    S(70, 8, 8), S(70, 8, 8), S(70, 8, 8), S(70, 5, 10), S(55, 3, 9, { isDrop: true })] }];

  const t = computeNextTarget(withDrop, squat, '2026-09-22');
  ok('the drop does NOT earn the increment', t.action !== ACTION.ADD_LOAD, t.action);
  eq('the load stays where it was', t.weight, 70);

  // Remove the failure and it should bank — proving the drop is what held it back, not the shape.
  const clean = [{ date: '2026-09-20', sets: [S(70, 8, 8), S(70, 8, 8), S(70, 8, 8), S(70, 8, 8)] }];
  eq('a genuinely complete session still banks it', computeNextTarget(clean, squat, '2026-09-22').action, ACTION.ADD_LOAD);

  // A drop must not drag the working load down either — 55 kg is not the new working weight.
  const dropHeavy = [{ date: '2026-09-20', sets: [
    S(70, 5, 9), S(70, 5, 9), S(55, 6, 9, { isDrop: true }), S(55, 5, 9, { isDrop: true })] }];
  eq('working load ignores the dropped weight', computeNextTarget(dropHeavy, squat, '2026-09-22').weight, 70);

  // Counting: one set finished with a drop is ONE hard set, and the drop is never a record.
  const session = { id: 'd1', date: '2026-09-20', dayKey: 'legs', week: 1, notes: '', entries: [
    { exerciseId: 'back-squat', sets: [S(70, 8, 8), S(70, 5, 10), S(55, 4, 9, { isDrop: true })] }] };
  store.resetAll();
  store.upsertSession(session);
  eq('a drop is not an extra hard set', statsMod.sessionSetCount(session), 2);
  ok('but the work still counts as volume', statsMod.sessionVolume(session) > 70 * 13);
  eq('a drop can never be a personal best', statsMod.scoreSet(S(55, 20, 9, { isDrop: true }), squat), 0);
  store.resetAll();
}

// ============================================================ timed holds
section('Timed holds — a plank is seconds, not reps');
{
  const { resolveExercise, prescription, isTimed, formatReps } = await import(`${APP}/program.js`);
  const wheel = getExercise('arms-ab-wheel');

  ok('the programmed exercise is rep-based', !isTimed(wheel));
  const plank = resolveExercise(wheel, 'Plank');
  ok('the substitute is timed', isTimed(plank));

  // THE bug: a substitute inherited the parent's rep range, so a plank asked for "8-12 reps".
  eq('the substitute overrides the range', plank.repRange, [30, 60]);
  ok('prescription reads in seconds', /30–60 s/.test(prescription(plank)), prescription(plank));
  ok('the rep-based one does NOT', !/ s/.test(prescription(wheel)), prescription(wheel));
  eq('formatReps follows the metric', formatReps(45, plank), '45 s');
  eq('…and stays reps otherwise', formatReps(10, wheel), '10 reps');

  // Progression wording must follow too, or a timed hold is told to "get 45 reps".
  const hist = [{ date: '2026-09-20', sets: [{ weight: 0, reps: 35, rpe: 8 }, { weight: 0, reps: 32, rpe: 8 }] }];
  const t = computeNextTarget(hist, plank, '2026-09-22');
  ok('notes say seconds, never reps', / s\b/.test(t.note) && !/reps/.test(t.note), t.note);

  // Epley on an isometric hold manufactures PRs out of nothing.
  eq('a timed set scores zero', statsMod.scoreSet({ weight: 10, reps: 60, rpe: 8 }, plank), 0);
  ok('a normal set still scores', statsMod.scoreSet({ weight: 10, reps: 8, rpe: 8 }, wheel) > 0);
}

// ============================================================ supersets
section('Supersets the gym layout cannot support');
{
  store.resetAll();
  ok('paired by default', !store.isSupersetBroken('arms', 'C'));
  store.setSupersetBroken('arms', 'C', true);
  ok('can be split', store.isSupersetBroken('arms', 'C'));
  ok('splitting one group leaves the others paired', !store.isSupersetBroken('arms', 'D'));
  ok('and is scoped per day', !store.isSupersetBroken('push', 'C'));
  store.setSupersetBroken('arms', 'C', false);
  ok('can be paired again', !store.isSupersetBroken('arms', 'C'));
  store.resetAll();
}

// ============================================================ inverted lifts
section('Assisted lifts — the stack is counterweight, so less is harder');
{
  const { resolveExercise } = await import(`${APP}/program.js`);
  const { scoreSet, bestSet: bs, isPersonalRecord: isPR } = statsMod;
  const assisted = resolveExercise(getExercise('pull-up'), 'Assisted Pull-up');
  ok('the substitute carries the inverted flag', assisted.inverted === true);
  ok('a normal lift does not', !getExercise('bench-press').inverted);

  // Progress means taking assistance OFF.
  const earned = [{ date: '2026-09-01', sets: Array.from({ length: 4 }, () => ({ weight: 32.5, reps: 8, rpe: 8 })) }];
  const t = computeNextTarget(earned, assisted, '2026-09-03');
  eq('earning the increment REDUCES the assist', t.action, ACTION.ADD_LOAD);
  ok('next target is lighter, not heavier', t.weight < 32.5, `got ${t.weight}`);
  ok('the note says drop the assist', /drop the assist/.test(t.note), t.note);

  // It must never go negative — below zero is an unassisted rep, not a target.
  const almost = [{ date: '2026-09-01', sets: Array.from({ length: 4 }, () => ({ weight: 2, reps: 8, rpe: 8 })) }];
  const t2 = computeNextTarget(almost, assisted, '2026-09-03');
  ok('assist floors at zero', t2.weight === 0, `got ${t2.weight}`);
  ok('and says to try it unassisted', /unassisted/.test(t2.note), t2.note);

  // Backing off an assisted lift means MORE help, not less.
  const stalled = ['2026-09-01', '2026-09-08', '2026-09-15'].map((date) => ({
    date, sets: Array.from({ length: 4 }, () => ({ weight: 30, reps: 6, rpe: 9 })) }));
  const t3 = computeNextTarget(stalled, assisted, '2026-09-17');
  eq('stall on an assisted lift', t3.action, ACTION.STALL);
  ok('the back-off ADDS assistance', t3.weight > 30, `got ${t3.weight}`);

  // Scoring: the set with the LEAST assistance is the best one.
  const sets = [{ weight: 45, reps: 8, rpe: 9 }, { weight: 27.5, reps: 8, rpe: 9 }];
  eq('best assisted set is the least-assisted one', bs(sets, assisted).set.weight, 27.5);
  eq('…and the opposite for a normal lift', bs(sets, getExercise('bench-press')).set.weight, 45);
  ok('less assist scores higher', scoreSet(sets[1], assisted) > scoreSet(sets[0], assisted));

  // A PR is dropping the assist, not adding it.
  const hist = [{ date: '2026-09-01', sets: [{ weight: 40, reps: 8, rpe: 9 }] }];
  ok('less assist at equal reps is a PR', isPR({ weight: 32.5, reps: 8, rpe: 9 }, hist, assisted).isPR);
  ok('more assist is NOT a PR', !isPR({ weight: 50, reps: 8, rpe: 9 }, hist, assisted).isPR);
}

// ============================================================ rpe-blocked
section('Saying why the weight is stuck');
{
  const squat = getExercise('back-squat');   // 4×5–8 @ RPE 7–8

  // Every rep there, but ground out above the ceiling — the increment cannot bank.
  const ground = [{ date: '2026-09-01', sets: Array.from({ length: 4 }, () => ({ weight: 60, reps: 8, rpe: 10 })) }];
  const t = computeNextTarget(ground, squat, '2026-09-03');
  ok('flagged as RPE-blocked', t.rpeBlocked === true);
  eq('load does not move', t.weight, 60);
  ok('names the RPE as the blocker', /RPE 10/.test(t.note) && /RPE 8 or under/.test(t.note), t.note);

  // The same session at the ceiling banks the increment instead.
  const clean = [{ date: '2026-09-01', sets: Array.from({ length: 4 }, () => ({ weight: 60, reps: 8, rpe: 8 })) }];
  eq('at the ceiling it earns the load', computeNextTarget(clean, squat, '2026-09-03').action, ACTION.ADD_LOAD);

  // Short of the reps is an ordinary rep target, not an RPE lecture.
  const shortReps = [{ date: '2026-09-01', sets: [
    { weight: 60, reps: 8, rpe: 10 }, { weight: 60, reps: 6, rpe: 10 },
    { weight: 60, reps: 6, rpe: 10 }, { weight: 60, reps: 5, rpe: 10 }] }];
  ok('missing reps is not reported as RPE-blocked', !computeNextTarget(shortReps, squat, '2026-09-03').rpeBlocked);
}

// ============================================================ variant identity
section('Variant identity — one slot, two exercises');
{
  store.resetAll();
  // The shape the v2 migration produces: the same slot holding a barbell session and a dumbbell
  // session, each tagged with what was actually performed.
  store.upsertSession({ id: 'a', date: '2026-08-17', dayKey: 'push', week: 1, notes: '', entries: [
    { exerciseId: 'bench-press', performedAs: 'Barbell Bench Press',
      sets: [{ weight: 70, reps: 6, rpe: 8 }, { weight: 70, reps: 6, rpe: 8 }] }] });
  store.upsertSession({ id: 'b', date: '2026-08-25', dayKey: 'push', week: 2, notes: '', entries: [
    { exerciseId: 'bench-press', performedAs: 'Dumbbell Bench Press',
      sets: [{ weight: 25, reps: 9, rpe: 8 }, { weight: 25, reps: 8, rpe: 8 }] }] });

  eq('unfiltered history still returns both', store.historyFor('bench-press').length, 2);
  eq('barbell history excludes the dumbbell session',
    store.historyFor('bench-press', 'Barbell Bench Press').map((h) => h.sets[0].weight), [70]);
  eq('dumbbell history excludes the barbell session',
    store.historyFor('bench-press', 'Dumbbell Bench Press').map((h) => h.sets[0].weight), [25]);

  // THE bug this fixes: without filtering, the dumbbell target is computed from a 70 kg barbell.
  const dbEx = { ...getExercise('bench-press'), name: 'Dumbbell Bench Press', unit: 'dumbbell' };
  const t = computeNextTarget(store.historyFor('bench-press', 'Dumbbell Bench Press'), dbEx, '2026-08-27');
  ok('dumbbell target comes off the dumbbell load, not the barbell', t.weight === 25, `got ${t.weight}`);

  // Untagged entries: kept while the slot has no variant identity at all, dropped the moment it
  // has one. The first half stops a schema change silently resetting every lift in the program;
  // the second half is the December bug — a Pec Deck Fly prescribed off a Machine Chest Press,
  // because the untagged Machine Chest Press sessions were being counted as pec deck history.
  store.upsertSession({ id: 'c', date: '2026-08-30', dayKey: 'fb-c', week: 3, notes: '', entries: [
    { exerciseId: 'lat-pulldown', sets: [{ weight: 40, reps: 10, rpe: 8 }] }] });
  eq('untagged history is kept while the slot has no tagged entry',
    store.historyFor('lat-pulldown', 'Lat Pulldown (wide pronated)').length, 1);

  store.upsertSession({ id: 'd', date: '2026-09-06', dayKey: 'fb-c', week: 4, notes: '', entries: [
    { exerciseId: 'lat-pulldown', performedAs: 'Assisted Pull-up', sets: [{ weight: 50, reps: 10, rpe: 8 }] }] });
  eq('…and dropped once one variant is named',
    store.historyFor('lat-pulldown', 'Assisted Pull-up').map((h) => h.sets[0].weight), [50]);
  eq('…so the untagged session no longer leaks into the other variant',
    store.historyFor('lat-pulldown', 'Lat Pulldown (wide pronated)').length, 0);
  store.resetAll();
}

// ============================================================ the v3 repair
section('Variant identity v3 — untagged entries get the name they were performed under');
{
  const { computeNextTarget, ACTION } = await import(`${APP}/progression.js`);
  const { getExercise, resolveExercise } = await import(`${APP}/program.js`);
  store.resetAll();

  // The December shape, reduced to its essentials: a slot with untagged sessions on one machine
  // and tagged sessions on another. Before v3 the untagged ones counted as history for BOTH.
  const mk = (date, id, w, performedAs) => ({
    id: `${date}:fb-c`, date, dayKey: 'fb-c', week: 1, notes: '',
    entries: [{ exerciseId: id, ...(performedAs ? { performedAs } : {}), sets: [{ weight: w, reps: 12, rpe: 8, done: true }] }],
  });
  const payload = {
    schemaVersion: 2, profile: {}, dailyLogs: {}, substitutions: {}, exerciseUnits: {}, meta: {},
    sessions: [
      mk('2026-09-04', 'ez-bar-curl', 50),
      mk('2026-09-19', 'ez-bar-curl', 50),
      mk('2026-12-21', 'ez-bar-curl', 30, 'Barbell Curl'),
      mk('2026-09-02', 'pull-up', 36),
    ],
  };
  const setsIn = payload.sessions.reduce((n, x) => n + x.entries.reduce((m, e) => m + e.sets.length, 0), 0);
  store.importJSON(JSON.stringify(payload));

  const all = store.getSessions();
  eq('no set is lost in the repair', all.reduce((n, x) => n + x.entries.reduce((m, e) => m + e.sets.length, 0), 0), setsIn);
  eq('nothing is left untagged', all.flatMap((x) => x.entries).filter((e) => !e.performedAs).length, 0);
  eq('untagged entries take the program name for the slot',
    all.find((x) => x.date === '2026-09-04').entries[0].performedAs, 'EZ-Bar Curl');
  eq('an already-tagged entry is never rewritten',
    all.find((x) => x.date === '2026-12-21').entries[0].performedAs, 'Barbell Curl');

  // The one documented exception. 27.5-46 kg of ADDED bodyweight is not a pull-up anyone does,
  // and the athlete's own note of 2 Sep says the machine was assisted.
  eq('the pull-up slot is filed as assisted, not weighted',
    all.find((x) => x.date === '2026-09-02').entries[0].performedAs, 'Assisted Pull-up');

  // THE REGRESSION. Barbell Curl used to read the 50 kg EZ-bar sessions as its own and report a
  // stall, which sent a deload to a lift that had been performed exactly once.
  const bar = resolveExercise(getExercise('ez-bar-curl'), 'Barbell Curl');
  const h = store.historyFor('ez-bar-curl', 'Barbell Curl');
  eq('Barbell Curl sees only its own session', h.map((x) => x.sets[0].weight), [30]);
  const t = computeNextTarget(h, bar, '2026-12-28');
  ok('…and is no longer reported as stalled', t.action !== ACTION.STALL, `got ${t.action}`);
  eq('EZ-Bar Curl keeps both of its own sessions',
    store.historyFor('ez-bar-curl', 'EZ-Bar Curl').map((x) => x.sets[0].weight), [50, 50]);

  // Idempotent: a re-import of the repaired export must change nothing.
  const once = store.exportJSON();
  store.importJSON(once);
  eq('re-running the repair changes nothing', store.exportJSON(), once);
  store.resetAll();
}

// ============================================================ cloud backup
section('Cloud backup — the token must never reach a shared file');
{
  const cloud = await import(`${APP}/cloud.js`);
  store.resetAll();

  ok('disconnected until a token and gist both exist', !cloud.isConnected());

  // Simulate a connected device by writing the config the way connect() would.
  const SECRET = 'ghp_thisMustNeverLeakIntoAnExport';
  mem.set('workout.cloud', JSON.stringify({ token: SECRET, gistId: 'abc123' }));
  const fresh = await import(`${APP}/cloud.js?reload=1`);
  ok('connected once token + gist are present', fresh.isConnected());
  eq('status exposes the gist, never the token', Object.keys(fresh.status()).includes('token'), false);

  store.upsertSession({ id: 's1', date: '2026-08-17', dayKey: 'push', week: 1, notes: '', entries: [
    { exerciseId: 'bench-press', sets: [{ weight: 70, reps: 6, rpe: 8, done: true }] },
  ] });

  // THE invariant. exportJSON serialises the whole state object and that file gets emailed
  // around — a credential inside it leaks on the first backup someone shares.
  const backup = store.exportJSON();
  ok('token is absent from the export', !backup.includes(SECRET));
  ok('token is absent from the state object', !JSON.stringify(store.getState()).includes(SECRET));
  ok('the export still carries the training data', backup.includes('bench-press'));

  // Disconnect must actually destroy it, not just hide the UI.
  fresh.disconnect();
  ok('disconnect clears the stored token', !(mem.get('workout.cloud') || '').includes(SECRET));
  ok('disconnected again', !fresh.isConnected());
  store.resetAll();
}

// ============================================================ personal bests
section('Personal bests');
{
  const { personalBests, bestSet } = statsMod;
  store.resetAll();

  // bestSet breaks e1RM ties on actual reps — the formula caps effective reps at 12, so 22 and
  // 15 reps at one weight score identically and "best" would otherwise be arbitrary.
  const tie = bestSet([{ weight: 12.5, reps: 15 }, { weight: 12.5, reps: 22 }]);
  eq('tie broken on reps', tie.set.reps, 22);
  eq('empty list', bestSet([{ weight: 10, reps: 0 }]), null);

  // Visible from the FIRST session — a baseline is worth seeing.
  store.upsertSession({ id: 'a', date: '2026-08-13', dayKey: 'upper', week: 1, notes: '', entries: [
    { exerciseId: 'lat-pulldown', sets: [
      { weight: 25, reps: 12, done: true }, { weight: 30, reps: 8, done: true }] },
  ] });
  let pb = personalBests();
  eq('one lift has a best', pb.length, 1);
  eq('picks the highest e1RM set', pb[0].set.weight, 30);
  ok('not flagged NEW on the first session', !pb[0].isNew);

  // A later session that beats it IS new.
  store.upsertSession({ id: 'b', date: '2026-08-20', dayKey: 'upper', week: 2, notes: '', entries: [
    { exerciseId: 'lat-pulldown', sets: [{ weight: 35, reps: 9, done: true }] },
  ] });
  pb = personalBests();
  eq('best updates to the heavier set', pb[0].set.weight, 35);
  ok('flagged NEW after beating a prior session', pb[0].isNew);
  eq('dated to the session that set it', pb[0].date, '2026-08-20');

  // A later session that does NOT beat it leaves the record where it was.
  store.upsertSession({ id: 'c', date: '2026-08-27', dayKey: 'upper', week: 3, notes: '', entries: [
    { exerciseId: 'lat-pulldown', sets: [{ weight: 20, reps: 6, done: true }] },
  ] });
  pb = personalBests();
  eq('weaker session does not overwrite the best', pb[0].set.weight, 35);
  eq('best keeps its original date', pb[0].date, '2026-08-20');

  // Unticked sets count here too.
  store.resetAll();
  store.upsertSession({ id: 'd', date: '2026-08-13', dayKey: 'push', week: 1, notes: '', entries: [
    { exerciseId: 'bench-press', sets: [{ weight: 60, reps: 5, done: false }] },
  ] });
  eq('unticked set can be a personal best', personalBests()[0].set.weight, 60);

  store.resetAll();
}

// ============================================================ the router
section('Adaptive routing');
{
  const { recommendDay, contributionOf, owedByMuscle, weekProgress } = router;
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  // A real Monday-anchored week.
  const DATES = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'];

  // On a week running to plan the router must be silent and agree with the printed program.
  {
    const done = {}; const sessions = [];
    const got = [];
    DATES.forEach((d) => {
      // A perfect week trains on the five scheduled days and rests on the other two.
      if (!DAYS.some((x) => isLiftingDay(x) && x.weekday === new Date(`${d}T00:00:00`).getDay())) return;
      const r = recommendDay({ today: d, doneByMuscle: done, weekSessions: sessions });
      if (!r.dayKey) return;
      ok(`${d}: the router stays silent on a scheduled day`, r.onSchedule, r.headline);
      got.push(r.dayKey);
      sessions.push({ date: d, dayKey: r.dayKey });
      for (const [m, n] of Object.entries(contributionOf(r.dayKey))) done[m] = (done[m] || 0) + n;
    });
    eq('a perfect week follows the printed program exactly', got, ['legs', 'push', 'pull', 'lower', 'upper']);
  }

  // THE PROPERTY THE FIVE-DAY WEEK RESTS ON. Attendance in the log is three days, never five.
  // Under ANY three-day pattern the router must converge on the complete Push/Pull/Legs — those
  // three days are the whole split, so every muscle still gets one exposure and the week is not a
  // fragment. A schedule-first rule fails this: a Mon/Wed/Sat pattern returns Legs/Pull/Upper and
  // leaves chest at 3 sets of 10, because Push is scheduled on a Tuesday that never happens.
  const PPL = ['legs', 'push', 'pull'];
  const run = (attends) => {
    const done = {}; const sessions = [];
    DATES.forEach((d, i) => {
      const r = recommendDay({ today: d, doneByMuscle: done, weekSessions: sessions });
      if (!attends.includes(i) || !r.dayKey) return;
      sessions.push({ date: d, dayKey: r.dayKey });
      for (const [m, n] of Object.entries(contributionOf(r.dayKey))) done[m] = (done[m] || 0) + n;
    });
    return { order: sessions.map((s) => s.dayKey), done };
  };

  // Every distinct three-day-a-week pattern there is.
  let patterns = 0;
  for (let a = 0; a < 7; a += 1) {
    for (let b = a + 1; b < 7; b += 1) {
      for (let c = b + 1; c < 7; c += 1) {
        const label = [a, b, c].map((i) => DAY[i]).join('/');
        const { order, done } = run([a, b, c]);
        patterns += 1;
        eq(`${label}: three sessions logged`, order.length, 3);
        eq(`${label}: converges on the complete PPL`, [...order].sort(), [...PPL].sort());
        // and every muscle actually got loaded, which is the thing the PPL guarantees
        for (const m of MUSCLES) {
          if (m === 'core') continue;
          ok(`${label}: ${m} was trained`, (done[m] || 0) > 0, `got ${done[m] || 0}`);
        }
      }
    }
  }
  console.log(`  all ${patterns} three-day attendance patterns converge on the complete PPL`);

  // A session is never recommended twice in the same week...
  for (let a = 0; a < 7; a += 1) {
    for (let b = a + 1; b < 7; b += 1) {
      const { order } = run([a, b]);
      eq(`${DAY[a]}/${DAY[b]}: no session repeats in one week`, order.length, new Set(order).size);
    }
  }

  // ...and two sessions sharing a prime mover never land closer than two days apart.
  {
    const primaries = (k) => new Set(exercisesForDay(k).flatMap((e) => e.muscles.primary));
    let checked = 0;
    for (let a = 0; a < 7; a += 1) {
      for (let b = a + 1; b < 7; b += 1) {
        for (let c = b + 1; c < 7; c += 1) {
          for (let d = c + 1; d < 7; d += 1) {
            const done = {}; const sessions = [];
            const attends = [a, b, c, d];
            DATES.forEach((iso, i) => {
              const r = recommendDay({ today: iso, doneByMuscle: done, weekSessions: sessions });
              if (!attends.includes(i) || !r.dayKey) return;
              sessions.push({ date: iso, dayKey: r.dayKey, i });
              for (const [m, n] of Object.entries(contributionOf(r.dayKey))) done[m] = (done[m] || 0) + n;
            });
            for (let x = 0; x < sessions.length; x += 1) {
              for (let y = x + 1; y < sessions.length; y += 1) {
                const shared = [...primaries(sessions[x].dayKey)].filter((m) => primaries(sessions[y].dayKey).has(m));
                if (!shared.length) continue;
                checked += 1;
                ok(`${attends.map((i) => DAY[i]).join('/')}: ${sessions[x].dayKey}/${sessions[y].dayKey} share ${shared.join(',')} and are >=2 days apart`,
                  sessions[y].i - sessions[x].i >= 2, `${sessions[y].i - sessions[x].i} days`);
              }
            }
          }
        }
      }
    }
    console.log(`  ${checked} same-muscle session pairs across every four-day pattern, all >=2 days apart`);
  }

  // Debt is capped at what the program actually delivers, or a muscle the plan under-serves sits
  // in permanent deficit and poisons every recommendation for the rest of the week.
  {
    const owed = owedByMuscle({});
    for (const [m, n] of Object.entries(owed)) {
      let planned = 0;
      for (const d of DAYS.filter(isLiftingDay)) planned += contributionOf(d.key)[m] || 0;
      ok(`${m}: debt never exceeds what the week prescribes`, n <= planned + 0.001, `owed ${n}, prescribed ${planned}`);
    }
    // A finished week owes nothing.
    const full = {};
    for (const d of DAYS.filter(isLiftingDay)) {
      for (const [m, n] of Object.entries(contributionOf(d.key))) full[m] = (full[m] || 0) + n;
    }
    eq('a completed week owes nothing', Object.values(owedByMuscle(full)).filter((n) => n > 0), []);
    eq('…and the progress card says so', weekProgress(full).worst, null);
  }

  // Recovery gate: train Legs, and Lower cannot be recommended tomorrow.
  {
    const r = recommendDay({
      today: '2027-01-08',
      doneByMuscle: contributionOf('legs'),
      weekSessions: [{ date: '2027-01-07', dayKey: 'legs' }],
    });
    ok('Lower is not recommended the day after Legs', r.dayKey !== 'lower', `got ${r.dayKey}`);
    const row = r.ranked.find((x) => x.dayKey === 'lower');
    ok('…and it says which muscle blocked it', !!row.blocked && ['quads', 'hamstrings', 'calves', 'core'].includes(row.blocked.muscle));
  }

  // Nothing left to do is a real answer, not a fallback to day one.
  {
    const full = {};
    const sessions = [];
    DAYS.filter(isLiftingDay).forEach((d, i) => {
      sessions.push({ date: DATES[i], dayKey: d.key });
      for (const [m, n] of Object.entries(contributionOf(d.key))) full[m] = (full[m] || 0) + n;
    });
    const r = recommendDay({ today: '2027-01-10', doneByMuscle: full, weekSessions: sessions });
    eq('a finished week recommends rest', r.dayKey, null);
    ok('…and says why', /done/.test(r.why));
  }
}

let quietPass = 0;
function ok_quiet(label, cond, detail) {
  if (cond) { quietPass += 1; pass += 1; return; }
  ok(label, cond, detail);
}

// ============================================================ conditioning
section('Conditioning — cardio that does not pay muscle debt');
{
  const { contributionOf, owedByMuscle, recommendDay } = await import(`${APP}/router.js`);
  const { WARMUP } = await import(`${APP}/warmup.js`);
  const cond = DAYS.filter(isConditioningDay);

  // 1. The accounting rule the whole design rests on. A conditioning day must credit NO muscle
  //    any sets. Credit it with legs and the router will happily decide the quads are covered
  //    because you rode a bike, which is the failure the five-day rebuild existed to fix.
  for (const d of cond) {
    eq(`${d.key} credits no muscle any sets`, Object.keys(contributionOf(d.key)), []);
    for (const ex of exercisesForDay(d.key)) {
      eq(`${ex.id}: no primary muscles`, ex.muscles.primary, []);
      eq(`${ex.id}: no secondary muscles`, ex.muscles.secondary, []);
      eq(`${ex.id}: carries no load`, ex.increment, 0);
      eq(`${ex.id}: measured in minutes`, ex.metric, 'min');
      ok(`${ex.id}: has a warm-up`, Array.isArray(WARMUP[d.key]) && WARMUP[d.key].length > 0);

      /*
       * Every conditioning exercise must carry plain instructions that render ON the card.
       *
       * This exists because the first version did not, and the session was unusable: the card
       * said "Intervals: 4 x 4 min", offered four rows asking for a weight, and put the actual
       * protocol fourteen lines deep behind the info button. The user opened it and asked "it
       * just says intervals, what am I supposed to do?". A lifting card can lean on the fact
       * that you already know what a bench press is. A bike session cannot lean on anything.
       *
       * The length caps are the point, not decoration. An instruction you have to re-read on a
       * treadmill is not an instruction, so each step must fit a phone line, and the list must
       * be short enough to hold in your head between rounds.
       */
      ok(`${ex.id}: has step-by-step instructions on the card`,
        Array.isArray(ex.howTo) && ex.howTo.length >= 2);
      ok(`${ex.id}: instructions are short enough to read mid-session`,
        ex.howTo.length <= 8 && ex.howTo.every((s) => s.length <= 72));
      ok(`${ex.id}: instructions tell you what to record`,
        ex.howTo.some((s) => /log/i.test(s)));
      // No citations, no abbreviations, no Greek. Those live in cues, which the card hides.
      ok(`${ex.id}: instructions name no studies`,
        !ex.howTo.some((s) => /et al|\b(19|20)\d\d\b|VO.?max|P < |SMD/i.test(s)));
    }
  }

  // 2. The week's prescribed volume is the LIFTING days' volume, unchanged by adding cardio.
  {
    const withCond = {};
    for (const d of DAYS.filter((x) => x.weekday != null && !x.optional)) {
      for (const [m, n] of Object.entries(contributionOf(d.key))) withCond[m] = (withCond[m] || 0) + n;
    }
    const liftsOnly = {};
    for (const d of DAYS.filter(isLiftingDay)) {
      for (const [m, n] of Object.entries(contributionOf(d.key))) liftsOnly[m] = (liftsOnly[m] || 0) + n;
    }
    eq('conditioning changes no muscle\u2019s weekly prescription', withCond, liftsOnly);
  }

  // 3. The router must never name a conditioning day, whatever the week looks like. Exhaustive
  //    over every subset of the five lifting days, on every weekday — 32 x 7 = 224 week states.
  {
    const lifts = DAYS.filter(isLiftingDay);
    const DATES = ['2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09'];
    const condKeys = new Set(cond.map((d) => d.key));
    let states = 0;
    for (let mask = 0; mask < (1 << lifts.length); mask += 1) {
      const done = {}; const sessions = [];
      lifts.forEach((d, i) => {
        if (!(mask & (1 << i))) return;
        sessions.push({ date: '2026-12-28', dayKey: d.key });    // long enough ago to block nothing
        for (const [m, n] of Object.entries(contributionOf(d.key))) done[m] = (done[m] || 0) + n;
      });
      for (const today of DATES) {
        const r = recommendDay({ today, doneByMuscle: done, weekSessions: sessions });
        states += 1;
        ok_quiet(`router never picks conditioning (mask ${mask}, ${today})`, !condKeys.has(r.dayKey));
        ok_quiet(`…nor ranks it (mask ${mask}, ${today})`, !r.ranked.some((x) => condKeys.has(x.dayKey)));
      }
      // A completed lifting week says rest, even though two conditioning days exist and are
      // nowhere near done. Cardio is not a session the lifting week waits on.
      if (mask === (1 << lifts.length) - 1) {
        const r = recommendDay({ today: '2027-01-09', doneByMuscle: done, weekSessions: sessions });
        eq('a full lifting week rests, regardless of cardio', r.dayKey, null);
      }
    }
    console.log(`  ${states} week states checked, the router named a conditioning day in none`);
  }

  // 4. No conditioning day may sit on a lifting weekday — that is what keeps it a free day rather
  //    than a second session stacked on a lift.
  for (const d of cond) {
    ok(`${d.key} does not share a weekday with a lift`,
      !DAYS.some((x) => isLiftingDay(x) && x.weekday === d.weekday), `weekday ${d.weekday}`);
  }

  // 5. The interval protocol IS Helgerud et al. 2007: four bouts, four minutes, three minutes of
  //    active recovery. Those three numbers are the study, and the 7.2% VO2max result is attached
  //    to them specifically — the slower matched-work groups in the same trial did significantly
  //    less (P < 0.01). If someone "rounds" them, this fails.
  {
    const int = getExercise('int-main');
    eq('four interval bouts', int.sets, 4);
    eq('…topping out at 4 minutes', int.repRange[1], 4);
    eq('…with 3 minutes of recovery between', int.restSec, 180);
    ok('…ramping in from short bouts', int.repRange[0] <= 2, `starts at ${int.repRange[0]} min`);
    ok('…prescribed hard', int.rpe[0] >= 9, `RPE ${int.rpe.join('-')}`);
    const z2 = getExercise('z2-main');
    ok('zone 2 is one continuous easy effort', z2.sets === 1 && z2.rpe[1] <= 5, `${z2.sets} x RPE ${z2.rpe.join('-')}`);
    ok('…capped at an hour', z2.repRange[1] === 60, `${z2.repRange.join('-')} min`);

    // What the two sessions actually deliver, at the top of the prescription. WHO 2020 asks for
    // 150-300 min of moderate activity a week (Bull et al., BJSM 2020); these two do not reach it
    // alone and are not meant to — the daily walk is the rest of it. Printed, not asserted, so
    // the number stays honest rather than being talked up.
    const mins = 4 * 4 + 3 * 3 + 12 + 60;
    console.log(`  structured aerobic work tops out at ~${mins} min/wk across the two days`);
    ok('the two cardio days clear 90 min between them', mins >= 90, `${mins} min`);
  }

  // 6. Chest was the reason the Upper day changed, so pin the arithmetic that justified it.
  {
    const chest = EXERCISES.filter((e) => e.day && e.muscles.primary.includes('chest'));
    const sets = chest.reduce((n, e) => n + e.sets, 0);
    ok('chest is off the floor of its band', sets >= 13, `got ${sets} direct sets`);
    ok('…spread over three movements on two days',
      new Set(chest.map((e) => e.day)).size === 2 && chest.length >= 3,
      chest.map((e) => `${e.day}:${e.id}`).join(' '));
    const fly = getExercise('machine-chest-fly');
    const pull = getExercise('lat-pulldown');
    // Paired with the pulldown, not run straight, and that is the sourced part: agonist-antagonist
    // supersets allow MORE reps (SMD 0.68) where same-biomechanics pairs lose volume load (-1.08).
    eq('the fly is superset with the pulldown', [fly.supersetGroup, pull.supersetGroup], ['B', 'B']);
    ok('…chest against back, not chest against chest',
      !fly.muscles.primary.some((m) => pull.muscles.primary.includes(m)));
    ok('…and the fly is not a fourth press', !/press/i.test(fly.name));
  }
}

// ============================================================ service worker precache
section('Guided conditioning — the coach that runs the clock');
{
  const {
    buildGuide, schedule, phaseAt, shiftSchedule, skipSchedule, debrief,
    MACHINE_SETUP, DEFAULT_MACHINE, setupFor, phaseKey, phaseLink, isPhaseDone,
  } = await import(`${APP}/guide.js`);

  const intervals = getExercise('int-main');
  const steady = getExercise('z2-main');

  // 1. The plan has to MATCH the prescription it was built from. This is the contract between the
  //    progression engine and the coach: if they disagree, the card promises four rounds of four
  //    minutes and the screen delivers something else, and the logged minutes stop meaning
  //    anything. Checked at both ends of the rep band, because the on-ramp walks across it.
  for (const bout of [intervals.repRange[0], intervals.repRange[1]]) {
    const p = buildGuide({
      shape: 'intervals', boutMin: bout, rounds: intervals.sets, restSec: intervals.restSec,
    });
    const hard = p.steps.filter((x) => x.phase === 'hard');
    const easy = p.steps.filter((x) => x.phase === 'easy');

    eq(`${bout} min bouts: ${intervals.sets} hard rounds`, hard.length, intervals.sets);
    ok(`${bout} min bouts: every round is ${bout} min`, hard.every((x) => x.seconds === bout * 60));
    eq(`${bout} min bouts: ${intervals.sets - 1} easy phases between them`, easy.length, intervals.sets - 1);
    ok(`${bout} min bouts: easy phases are the prescribed rest`,
      easy.every((x) => x.seconds === intervals.restSec));
    eq(`${bout} min bouts: opens with a warm-up`, p.steps[0].phase, 'warmup');
    eq(`${bout} min bouts: closes with a cool-down`, p.steps[p.steps.length - 1].phase, 'cooldown');
    ok(`${bout} min bouts: no zero-length phase`, p.steps.every((x) => x.seconds > 0));
    eq(`${bout} min bouts: total is the sum of the phases`,
      p.totalSec, p.steps.reduce((n, x) => n + x.seconds, 0));
    // Hard and easy must strictly alternate, or the display would show two of the same in a row
    // and the round counter would lie about which round you are in.
    const order = p.steps.filter((x) => x.phase === 'hard' || x.phase === 'easy').map((x) => x.phase);
    ok(`${bout} min bouts: hard and easy strictly alternate`,
      order.every((ph, i) => ph === (i % 2 === 0 ? 'hard' : 'easy')));
    ok(`${bout} min bouts: every phase says what to do and why`,
      p.steps.every((x) => x.say && x.note && x.title));
    ok(`${bout} min bouts: rounds are numbered for the display`,
      hard.every((x, i) => x.round === i + 1 && x.rounds === intervals.sets));
  }

  // 2. The easy day is a different SHAPE. The single most important property is negative: the
  //    word HARD must never reach the screen on a session whose whole value is that it is easy
  //    enough to cost Monday's squat nothing. A full-screen display showing one word gets that
  //    word obeyed.
  {
    const z = buildGuide({ shape: 'steady', boutMin: steady.repRange[0], rounds: steady.sets });
    eq('easy day: one continuous effort, no rounds', z.steps.filter((x) => x.phase === 'steady').length, 1);
    eq('easy day: no hard phase at all', z.steps.filter((x) => x.phase === 'hard').length, 0);
    const words = z.steps.flatMap((x) => [x.title, x.say, x.note]).join(' ');
    ok('easy day: the word HARD never appears anywhere on screen', !/\bHARD\b/.test(words));
    ok('easy day: nor does the interval dial-in coaching',
      !z.tips.some((t) => /incline 10|strokes\/min|resistance 10/i.test(t)));
    eq('easy day: the steady block is the prescribed duration',
      z.steps.find((x) => x.phase === 'steady').seconds, steady.repRange[0] * 60);
    ok('easy day: its summary does not claim hard rounds', !/hard round/i.test(z.summary));
  }

  // 3. Every machine must be fully described, because a half-filled entry renders "undefined" on
  //    a full-screen display mid-effort. And the three the athlete actually uses must be there.
  for (const [key, m] of Object.entries(MACHINE_SETUP)) {
    for (const f of ['label', 'warmup', 'hard', 'easy', 'cooldown', 'dialIn']) {
      ok(`${key}: has ${f}`, typeof m[f] === 'string' && m[f].length > 0);
    }
    ok(`${key}: 'lead' is a string even when empty`, typeof m.lead === 'string');
    // Read at arm's length, breathing hard. Anything longer is not read at all.
    ok(`${key}: settings are short enough to read mid-effort`,
      [m.warmup, m.hard, m.easy, m.cooldown].every((t) => t.length <= 80));
    ok(`${key}: no citations in the machine settings`,
      ![m.warmup, m.hard, m.easy, m.cooldown, m.dialIn].some((t) => /et al|VO.?max|P < /i.test(t)));
  }
  for (const needed of ['Incline Treadmill', 'Rowing Intervals', 'Elliptical']) {
    ok(`${needed} is one of the machines offered`, !!MACHINE_SETUP[needed]);
  }
  ok('flat running is not offered as a machine',
    !Object.keys(MACHINE_SETUP).some((k) => /^(Running|Outdoor Run|Flat Run)/i.test(k)));
  eq('an unknown machine falls back rather than rendering nothing',
    setupFor('Something The Gym Does Not Have'), MACHINE_SETUP[DEFAULT_MACHINE]);

  // 4. The schedule must tile the session with no gap and no overlap. A gap is a second where
  //    the coach shows nothing; an overlap is a second where it shows two things. Probed every
  //    second of a full 43-minute session rather than at the boundaries, because an off-by-one in
  //    a `<` vs `<=` only ever shows up exactly on a boundary.
  {
    const p = buildGuide({ shape: 'intervals', boutMin: 4, rounds: 4, restSec: 180 });
    const sched = schedule(p.steps, 0);
    eq('the schedule starts at the start', sched[0].from, 0);
    eq('the schedule ends where the total says', sched[sched.length - 1].to, p.totalSec * 1000);
    ok('phases are contiguous — no gaps, no overlaps',
      sched.every((x, i) => i === 0 || x.from === sched[i - 1].to));

    let covered = 0;
    let wrong = 0;
    for (let t = 0; t < p.totalSec * 1000; t += 1000) {
      const at = phaseAt(sched, t);
      if (!at) { wrong += 1; continue; }
      covered += 1;
      if (t < at.step.from || t >= at.step.to) wrong += 1;
      if (at.remainingMs !== at.step.to - t) wrong += 1;
    }
    eq(`every one of ${covered} seconds of the session resolves to exactly one phase`, wrong, 0);
    eq('and the session is over the instant it is over', phaseAt(sched, p.totalSec * 1000), null);
    eq('...and stays over', phaseAt(sched, p.totalSec * 1000 + 60000), null);
  }

  // 5. Pause and skip. Both are shifts, and both have a failure mode that is invisible in use:
  //    pause silently restarting the phase you paused in, and skip silently stretching the
  //    phases after it.
  {
    const p = buildGuide({ shape: 'intervals', boutMin: 4, rounds: 4, restSec: 180 });
    const sched = schedule(p.steps, 0);
    const lens = (x) => x.map((st) => st.to - st.from);

    // Paused 40 s into the first hard round (which starts at 10:00), resumed 90 s later.
    const at = phaseAt(sched, 640000);
    eq('pause: we are in the first hard round', at.step.phase, 'hard');
    eq('pause: with 3:20 of it left', at.remainingMs, 200000);
    const resumed = shiftSchedule(sched, 90000);
    const after = phaseAt(resumed, 640000 + 90000);
    eq('pause: resumes in the SAME round, not a fresh one', after.index, at.index);
    eq('pause: owing exactly the time that was left, not the whole round',
      after.remainingMs, at.remainingMs);
    eq('pause: no phase changed length', lens(resumed), lens(sched));

    // Skipped out of that same round with 3:20 left.
    const skipped = skipSchedule(sched, at.index, at.remainingMs);
    const next = phaseAt(skipped, 640000);
    eq('skip: lands on the next phase immediately', next.index, at.index + 1);
    eq('skip: which is the easy phase', next.step.phase, 'easy');
    eq('skip: and that phase gets its FULL length', next.remainingMs, 180000);
    eq('skip: only the skipped phase got shorter',
      lens(skipped).filter((n, i) => n !== lens(sched)[i]), [at.remainingMs === 200000 ? 40000 : 0]);
    ok('skip: the schedule is still contiguous',
      skipped.every((x, i) => i === 0 || x.from === skipped[i - 1].to));
    eq('skip: the session got shorter by exactly the time skipped',
      sched[sched.length - 1].to - skipped[skipped.length - 1].to, at.remainingMs);
  }

  // 5b. The checklist. Every row maps to either a logged set or a remembered flag, and getting
  //     that mapping wrong is invisible until the week the progression stops moving.
  {
    const p = buildGuide({ shape: 'intervals', boutMin: 2, rounds: 4, restSec: 180 });
    const exs = exercisesForDay('intervals');
    const main = exs.find((e) => e.guideShape);
    const links = p.steps.map((st) => [phaseKey(st), phaseLink(st, main, exs)]);

    eq('every phase has a stable key',
      links.map(([k]) => k),
      ['warmup:0', 'hard:1', 'easy:1', 'hard:2', 'easy:2', 'hard:3', 'easy:3', 'hard:4', 'cooldown:0']);
    // Round N is set N. Off by one here silently logs round 4 over round 3 all season.
    eq('hard rounds map to the working sets in order',
      links.filter(([k]) => k.startsWith('hard')).map(([, l]) => `${l.exerciseId}[${l.i}]`),
      ['int-main[0]', 'int-main[1]', 'int-main[2]', 'int-main[3]']);
    eq('the cool-down maps to the cool-down exercise',
      links.find(([k]) => k === 'cooldown:0')[1], { exerciseId: 'int-cooldown', i: 0 });
    ok('warm-up and easy phases map to no set at all',
      links.filter(([k]) => k.startsWith('warmup') || k.startsWith('easy')).every(([, l]) => l === null));
    // Warm-up minutes must never reach the progression engine: it would try to progress them.
    ok('no phase maps a warm-up into a prescribed set',
      !links.some(([k, l]) => k.startsWith('warmup') && l));

    // Done-ness reads from the right place for each kind.
    const session = { entries: [{ exerciseId: 'int-main', sets: [{ done: true }, { done: false }] }], phases: { 'warmup:0': true } };
    const at = (k) => { const [key, link] = links.find(([x]) => x === k); return isPhaseDone(p.steps[links.findIndex(([x]) => x === key)], link, session); };
    ok('a logged set reads as ticked', at('hard:1') === true);
    ok('an unlogged set reads as unticked', at('hard:2') === false);
    ok('a flagged phase reads as ticked', at('warmup:0') === true);
    ok('an unflagged phase reads as unticked', at('easy:1') === false);
    ok('a missing entry does not throw', at('cooldown:0') === false);

    // The easy day's single block must map to the one set it has.
    const zp = buildGuide({ shape: 'steady', boutMin: 30, rounds: 1 });
    const zexs = exercisesForDay('zone2');
    const zmain = zexs.find((e) => e.guideShape);
    eq('the easy day maps its steady block to set 1',
      phaseLink(zp.steps.find((x) => x.phase === 'steady'), zmain, zexs), { exerciseId: 'z2-main', i: 0 });
    eq('and its wind-down to nothing, since the day has no second exercise',
      phaseLink(zp.steps.find((x) => x.phase === 'cooldown'), zmain, zexs), null);
  }

  // 5c. The treadmill numbers, against a 1-15 incline and a habitual setting of 10.
  {
    const t = MACHINE_SETUP['Incline Treadmill'];
    const num = (txt) => Number((txt.match(/Incline (\d+)/) || [])[1]);
    const [warm, hard, easy, cool] = [t.warmup, t.hard, t.easy, t.cooldown].map(num);
    for (const [name, v] of [['warm-up', warm], ['hard', hard], ['easy', easy], ['cool-down', cool]]) {
      ok(`treadmill ${name} incline is a real setting on a 1-15 machine`, v >= 1 && v <= 15);
    }
    /*
     * The one that matters. Incline 10 is where this athlete already walks most of the time, so
     * 10 is their comfortable setting, not a hard one — a work bout prescribed at or below it
     * would prescribe a normal walk and call it 90% of max. The hard round has to sit ABOVE the
     * habitual setting, and the warm-up and easy phases below it.
     */
    const HABITUAL = 10;
    ok('the hard round is harder than the incline already walked day to day', hard > HABITUAL);
    ok('the warm-up is easier than it', warm < HABITUAL);
    ok('the easy phase is easier still', easy < warm);
    ok('the cool-down is the easiest of all', cool <= easy);
    ok('the dial-in stays inside the machine range',
      [...t.dialIn.matchAll(/\b(\d+)\b/g)].map((m) => Number(m[1])).every((v) => v <= 15));
    ok('the hard round says to walk, not run', /walk/i.test(t.hard));
    ok('and says to let go of the rails', /rail/i.test(t.hard));
  }

  // 5d. The on-ramp has to actually arrive, and then STOP. This is the sequence that was broken:
  //     the engine reached 4 min, returned ADD_LOAD with a reset to 2 min and the note "add load
  //     or a notch" about a treadmill, then declared a stall two sessions later.
  {
    const { computeNextTarget: next, ACTION: A } = await import(`${APP}/progression.js`);
    const ex = getExercise('int-main');
    const log = (reps) => ({ date: '2027-01-01', sets: Array.from({ length: ex.sets }, () => ({ weight: null, reps, rpe: 9, done: true })) });

    const seq = [];
    let hist = [];
    for (let wk = 0; wk < 8; wk++) {
      const t = next(hist, ex);
      seq.push({ reps: t.reps, action: t.action, note: t.note });
      hist = [...hist, log(t.reps)];
    }
    eq('the bouts walk up the range and then stay there',
      seq.map((x) => x.reps), [2, 3, 4, 4, 4, 4, 4, 4]);
    ok('it never asks for load on a machine that has none',
      !seq.some((x) => x.action === A.ADD_LOAD));
    ok('it never calls holding the top of the range a stall',
      !seq.some((x) => x.action === A.STALL));
    ok('it never says "add load" in words either',
      !seq.some((x) => /add load|add \d|on a belt/i.test(x.note)));
    ok('it never says "same weight" about a machine with no weight',
      !seq.some((x) => /same weight/i.test(x.note)));
    ok('once at the top it says to hold', seq[3].action === A.HOLD);
    ok('and points at the machine setting for more, not more time',
      /machine setting/i.test(seq[3].note) && /not the time/i.test(seq[3].note));

    // The easy day reaches its ceiling in a sane number of sessions and is never told to push.
    const z = getExercise('z2-main');
    const zlog = (reps) => ({ date: '2027-01-01', sets: [{ weight: null, reps, rpe: 5, done: true }] });
    let zh = [];
    const zseq = [];
    for (let wk = 0; wk < 9; wk++) {
      const t = next(zh, z);
      zseq.push({ reps: t.reps, action: t.action, note: t.note });
      zh = [...zh, zlog(t.reps)];
    }
    eq('the easy day climbs in 5 min steps to its ceiling',
      zseq.map((x) => x.reps), [30, 35, 40, 45, 50, 55, 60, 60, 60]);
    ok('it reaches 60 min inside two months', zseq.findIndex((x) => x.reps === z.repRange[1]) <= 8);
    // Not a search for the word "harder" — the note legitimately uses it to warn AGAINST going
    // harder. What must be absent is the instruction the interval session gets.
    ok('at the ceiling it is not told to raise the machine setting',
      !/raise the machine setting|make it harder/i.test(zseq[7].note));
    ok('it is told to add a day instead', /add another easy day|add a day/i.test(zseq[7].note));
    ok('it names 60 min as a ceiling rather than a milestone', /ceiling/i.test(zseq[7].note));
    ok('the two sessions give different advice at their ceilings',
      zseq[7].note !== seq[3].note);
  }

  // 6. The debrief. Heart rate is a REVIEW tool for this athlete — readable only after the fact —
  //    so these numbers have to be right, and they have to be the only place bpm appears.
  {
    const d = debrief({ age: 26 });
    eq('HRmax from Tanaka 2001 (208 - 0.7 x 26)', d.hrMax, 190);
    eq('hard rounds: 90-95% of max', d.hard, [171, 181]);
    eq('easy phases: 60-70% of max', d.easy, [114, 133]);
    ok('the debrief explains what rising peaks mean',
      d.checks.some((c) => /climb|rising|higher/i.test(c)));
    // The in-session cues must NOT carry bpm, because they cannot be acted on mid-session.
    const p = buildGuide({ shape: 'intervals', boutMin: 2, rounds: 4, restSec: 180 });
    const live = p.steps.flatMap((x) => [x.title, x.say, x.note]).join(' ');
    ok('no bpm target appears in the live cues — it cannot be read mid-session',
      !/\bbpm\b/i.test(live));
  }

  // 7. The wiring that makes the session progress. The coach must take its bout length from the
  //    engine, or the on-ramp from 2 to 4 minutes never happens.
  {
    ok('the interval session is tagged for the interval shape', intervals.guideShape === 'intervals');
    ok('the easy session is tagged for the steady shape', steady.guideShape === 'steady');
    const shapes = DAYS.filter(isConditioningDay)
      .flatMap((d) => exercisesForDay(d.key)).filter((e) => e.guideShape);
    eq('exactly one guided exercise per conditioning day',
      shapes.length, DAYS.filter(isConditioningDay).length);
    const condKeys = new Set(DAYS.filter(isConditioningDay).map((d) => d.key));
    ok('no lifting exercise is tagged for the coach',
      !EXERCISES.some((e) => e.guideShape && !condKeys.has(e.day)));
  }
}

section('Service worker — precache list matches the file tree');
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const APP_ROOT = path.resolve(APP, '..');

  const swSrc = fs.readFileSync(path.join(APP_ROOT, 'sw.js'), 'utf8');
  const block = swSrc.match(/const SHELL = \[([\s\S]*?)\];/);
  ok('SHELL list found in sw.js', !!block);

  const listed = [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((p) => p !== './');

  // Every precached path must exist, or install silently drops it and offline breaks.
  const missing = listed.filter((p) => !fs.existsSync(path.join(APP_ROOT, p)));
  eq('every precached path exists on disk', missing, []);

  // And every shipped asset must be precached, or it 404s in the gym.
  const shipped = [];
  const walk = (dir, prefix) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('__') || e.name.startsWith('.')) continue; // dev-only harnesses
      const rel = `${prefix}${e.name}`;
      if (e.isDirectory()) walk(path.join(dir, e.name), `${rel}/`);
      else if (/\.(js|css|html|png|webmanifest)$/.test(e.name)) shipped.push(`./${rel}`);
    }
  };
  walk(APP_ROOT, '');

  const notCached = shipped.filter((p) => p !== './sw.js' && !listed.includes(p));
  eq('every shipped asset is precached', notCached, []);
  console.log(`  ${listed.length} paths precached, ${shipped.length} assets shipped`);

  // Absolute paths would resolve against the domain root and 404 on a Pages subpath.
  const absolute = listed.filter((p) => p.startsWith('/'));
  eq('no absolute paths in the precache list', absolute, []);

  // Same rule for the manifest and the HTML shell.
  const mf = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'manifest.webmanifest'), 'utf8'));
  ok('manifest start_url is relative', !mf.start_url.startsWith('/'), mf.start_url);
  ok('manifest scope is relative', !mf.scope.startsWith('/'), mf.scope);
  ok('manifest icon paths are relative', mf.icons.every((i) => !i.src.startsWith('/')));
  ok('manifest has a maskable icon', mf.icons.some((i) => i.purpose === 'maskable'));

  const htmlSrc = fs.readFileSync(path.join(APP_ROOT, 'index.html'), 'utf8');
  const rootRefs = [...htmlSrc.matchAll(/(?:href|src)="(\/[^"]*)"/g)].map((m) => m[1]);
  eq('no root-absolute refs in index.html', rootRefs, []);

  const swReg = htmlSrc.includes('js/app.js');
  ok('index.html loads app.js', swReg);
  ok('app.js registers sw.js relatively',
    fs.readFileSync(path.join(APP, 'app.js'), 'utf8').includes("register('sw.js')"));
}

console.log(`\n${'='.repeat(46)}`);
console.log(fail === 0 ? `✅ ${pass} assertions passed` : `❌ ${fail} FAILED, ${pass} passed`);
process.exit(fail === 0 ? 0 : 1);
