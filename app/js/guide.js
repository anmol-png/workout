/**
 * guide.js — turns a conditioning session into a list of timed phases.
 *
 * WHY THIS FILE EXISTS
 *
 * A lifting set is self-pacing. You unrack the bar, you do eight reps, you rack it; the exercise
 * tells you when it is over. An interval session has none of that. It is four minutes of work
 * defined purely by a clock you are not looking at, at an effort you cannot judge while you are
 * inside it, with a three-minute recovery that is easy to let run to five. Handed a card that
 * says "4 × 2–4 min @ RPE 9" you have to be your own stopwatch, your own pace judge and your own
 * lap counter, at the exact moment you are least able to be any of them.
 *
 * So the app becomes the clock. This module is the half of that with no DOM in it: given an
 * exercise, the target the progression engine picked, and which machine is being used, it returns
 * the session as an ordered list of phases with a duration and a sentence each. views/guide.js
 * runs that list against a wall clock. Keeping the plan pure is what makes it testable — every
 * claim about the shape of the session ("the bouts are the target length", "the easy phase is the
 * prescribed rest", "the hard minutes total what the prescription promises") is an assertion in
 * tests/run.mjs rather than something you discover is wrong at minute 22.
 *
 * WHAT IS NOT IN HERE
 *
 * Heart rate as a live instruction. The athlete this was built for can read heart rate only
 * after the session, off a watch, so every in-session cue is breathing and effort — things you
 * can check without a strap — and the bpm numbers appear in the debrief instead, as a way to
 * find out afterwards whether the pacing was right. A cue you cannot act on is noise.
 */

/**
 * Per-machine settings, for the three machines actually in use.
 *
 * These are starting points with a method attached, not prescriptions. Nobody can tell you from
 * the outside what incline puts YOU at 90% of max — it depends on your weight, your economy and
 * your fitness, none of which this app knows on day one. What can be given honestly is a sane
 * opening setting plus the test you run in round one to correct it, which is why every entry has
 * a `dialIn`. Round one is calibration; rounds two to four are the session.
 *
 * Flat running is deliberately absent. It is the one modality an older meta-analysis (Wilson
 * 2012) tied to strength and size decrements, Friday is a hinge day, and every machine here
 * reaches the same heart rate without the impact.
 */
export const MACHINE_SETUP = {
  /*
   * Treadmill numbers are set against a 1–15 incline and, more importantly, against the fact that
   * incline 10 is where this athlete already walks most of the time.
   *
   * That single fact moves everything. A hard round has to be harder than your normal, and 10 is
   * their normal — prescribing 10 for the work bout would have prescribed a brisk walk and called
   * it 90% of max. So the hard round opens at 12, the warm-up sits at 5 (below the habitual
   * setting, because a warm-up that is already your working effort is not a warm-up), and the
   * easy phase drops to 3 so it is unmistakably recovery rather than "slightly less than usual".
   */
  'Incline Treadmill': {
    label: 'Treadmill',
    warmup: 'Incline 5. Speed 5 km/h, building to 6 near the end.',
    hard: 'Incline 12. Speed 5.5 km/h. WALK — hands off the rails.',
    easy: 'Incline 3. Speed 4.5 km/h. Keep walking.',
    cooldown: 'Incline 2. Speed 4.5 km/h, then slower.',
    dialIn: 'Round 1 decides it: still talking in full sentences at the 1 min mark, go to 14. '
      + 'Grabbing the rails, drop to 10. Rounds 2–4 stay where round 1 landed.',
    // The one piece of machine-specific friction worth warning about: incline motors are slow.
    lead: 'Start raising the incline about 20 s BEFORE the round — the deck takes that long to '
      + 'get there, and a round spent waiting for it to tilt is not a round.',
  },
  'Rowing Intervals': {
    label: 'Rower',
    warmup: '18–20 strokes/min, light. Legs–body–arms, in that order.',
    hard: '26–30 strokes/min. Drive with the LEGS. Watch the 500 m split.',
    easy: '18 strokes/min, arms loose. Keep the handle moving.',
    cooldown: '16–18 strokes/min, as light as you like.',
    dialIn: 'Your split is the dial. Note what round 1 settles at, then hold that exact split '
      + 'for rounds 2–4. Fading means round 1 was too fast.',
    lead: 'Damper 4–6, not 10. A high damper rows like a heavy weight and turns this into a '
      + 'leg workout the day before a leg day.',
  },
  'Elliptical': {
    label: 'Elliptical',
    warmup: 'Resistance 4–6, around 50 strides/min.',
    hard: 'Resistance 10–14, 60+ strides/min. Push and pull the handles.',
    easy: 'Resistance 4, 50 strides/min.',
    cooldown: 'Resistance 3–4, slowing down.',
    dialIn: 'Raise resistance before stride rate. Spinning a light resistance fast gets your '
      + 'legs tired without getting your heart rate up.',
    lead: '',
  },
  'Bike Intervals': {
    label: 'Bike',
    warmup: 'Easy gear, 80–90 rpm.',
    hard: 'Heavy enough that you cannot spin past 90 rpm. Stay seated.',
    easy: 'Easy gear, 80 rpm, no resistance to speak of.',
    cooldown: 'Easiest gear, spinning.',
    dialIn: 'If you can hold 100+ rpm, the resistance is too low to reach the heart rate.',
    lead: '',
  },
};

/** The machine used when nothing has been chosen — the default the program prescribes. */
export const DEFAULT_MACHINE = 'Incline Treadmill';

/** The machine setup for a performed name, falling back to the default rather than to nothing. */
export function setupFor(name) {
  return MACHINE_SETUP[name] || MACHINE_SETUP[DEFAULT_MACHINE];
}

/** Minutes → seconds, guarding the one case that would produce a zero-length phase. */
const mins = (n) => Math.max(1, Math.round(n)) * 60;

/**
 * The session as an ordered list of phases.
 *
 * `boutMin` is the length of a hard round and comes from the progression engine, not from this
 * file — that is the whole mechanism by which the session gets harder. Week one it is 2, and as
 * rounds get completed at the prescribed effort it walks up to 4. Hard-coding 4 here would have
 * undone the on-ramp, and hard-coding 2 would have frozen the session forever.
 *
 * The final easy phase is the cool-down rather than a recovery followed by a cool-down. Four
 * rounds then three easy minutes then eight more easy minutes is eleven consecutive minutes of
 * the same thing split by a label that means nothing to the person doing it.
 */
export function buildGuide({
  shape = 'intervals', boutMin, rounds = 4, restSec = 180,
  warmupMin = 10, cooldownMin = 8, machine = DEFAULT_MACHINE,
}) {
  const set = setupFor(machine);
  const steps = [];

  /*
   * The easy day is a different SHAPE, not a gentler version of the same one.
   *
   * Running Sunday through the interval builder would label thirty continuous easy minutes as a
   * "HARD" round, because structurally that is the slot they occupy. It would be one word, and it
   * would be the only word on a full-screen display, and it would be the opposite of the
   * instruction. The whole value of the Sunday session is that it is easy enough to cost Monday's
   * squat nothing, so the coach must never once tell you to push.
   */
  if (shape === 'steady') {
    return {
      machine,
      label: set.label,
      shape,
      summary: `${boutMin} min of easy, continuous effort \u00b7 ${5 + boutMin + 5} min in total`,
      // Nothing from `dialIn` or `lead` here. Both exist to help you find a HARD setting, and the
      // entire point of this session is that there isn't one — telling someone to add incline
      // until they cannot speak is the opposite of Sunday's instruction.
      tips: ['There is no target to hit here beyond staying easy. If in doubt, go slower — this '
        + 'session only works if it costs Monday\u2019s squat nothing.'],
      steps: [
        {
          phase: 'warmup',
          seconds: mins(5),
          title: 'Ease in',
          say: set.warmup,
          note: 'Start slower than feels necessary. You have the best part of an hour.',
        },
        {
          phase: 'steady',
          seconds: mins(boutMin),
          title: 'STEADY',
          say: set.easy,
          note: 'Full sentences. Slightly bored. If you are breathing hard you are doing '
            + 'Thursday’s session on the wrong day — ease off.',
        },
        {
          phase: 'cooldown',
          seconds: mins(5),
          title: 'Wind down',
          say: set.cooldown,
          note: 'Done. These minutes count toward your week the same as any other.',
        },
      ],
      totalSec: mins(5) + mins(boutMin) + mins(5),
    };
  }

  steps.push({
    phase: 'warmup',
    seconds: mins(warmupMin),
    title: 'Warm up',
    say: set.warmup,
    note: 'Easy. You are not training yet. Do not skip this — the first hard round with cold '
      + 'legs is the one that goes badly.',
  });

  for (let r = 1; r <= rounds; r++) {
    steps.push({
      phase: 'hard',
      seconds: mins(boutMin),
      round: r,
      rounds,
      title: 'HARD',
      say: set.hard,
      note: r === 1
        ? `Round 1 sets the pace for all four. ${set.dialIn}`
        : 'Three or four words, not a sentence. The last 30 s should be unpleasant.',
    });

    const last = r === rounds;
    steps.push(last
      ? {
        phase: 'cooldown',
        seconds: mins(cooldownMin),
        title: 'Cool down',
        say: set.cooldown,
        note: 'Done. Keep moving — stopping dead after the last round feels awful, and these '
          + 'minutes still count toward your week.',
      }
      : {
        phase: 'easy',
        seconds: restSec,
        round: r,
        rounds,
        title: 'EASY',
        say: set.easy,
        note: 'This is recovery, not a stop. Keep the legs turning over or the next round '
          + 'starts from cold.',
      });
  }

  const totalSec = steps.reduce((n, s) => n + s.seconds, 0);
  return {
    steps,
    machine,
    label: set.label,
    shape,
    summary: `${rounds} hard rounds of ${boutMin} min \u00b7 ${Math.round(totalSec / 60)} min in total`,
    tips: [set.dialIn, set.lead].filter(Boolean),
    totalSec,
  };
}

/**
 * The absolute boundaries of each phase, given a start time.
 *
 * Boundaries rather than durations, for the same reason timer.js stores an end timestamp instead
 * of counting ticks: a phone screen locks, a browser throttles background timers to once a
 * minute or stops them dead, and anything that counts elapsed ticks drifts into fiction. Asking
 * "what phase does this wall-clock time fall in" is immune to all of it — lock the phone for six
 * minutes mid-session and it resumes in the right place rather than six minutes behind.
 */
export function schedule(steps, startMs) {
  let t = startMs;
  return steps.map((s) => {
    const from = t;
    t += s.seconds * 1000;
    return { ...s, from, to: t };
  });
}

/** Which phase a given moment falls in, and how far through it — or null once the session ends. */
export function phaseAt(sched, nowMs) {
  for (let i = 0; i < sched.length; i++) {
    if (nowMs < sched[i].to) {
      return { index: i, step: sched[i], remainingMs: sched[i].to - nowMs, next: sched[i + 1] || null };
    }
  }
  return null;
}

/** A phase's stable identity, for remembering that it was ticked. */
export function phaseKey(st) {
  return `${st.phase}:${st.round || 0}`;
}

/**
 * The set a phase corresponds to, where one exists.
 *
 * Hard rounds are the exercise's working sets, in order — round 3 is set 3. The cool-down is the
 * single set of the day's cool-down exercise, when the day has one. Warm-ups and easy phases
 * deliberately map to nothing: they are real work but they are not prescribed sets, and inventing
 * sets for them would put minutes into the progression engine that it would then try to progress.
 */
export function phaseLink(st, main, exercises) {
  if (st.phase === 'hard') return { exerciseId: main.id, i: (st.round || 1) - 1 };
  if (st.phase === 'steady') return { exerciseId: main.id, i: 0 };
  if (st.phase === 'cooldown') {
    const cool = exercises.find((e) => e.id !== main.id && e.metric === 'min');
    return cool ? { exerciseId: cool.id, i: 0 } : null;
  }
  return null;
}

/** Ticked, either as a logged set or as a remembered flag. */
export function isPhaseDone(st, link, session) {
  if (link) {
    const entry = session.entries.find((e) => e.exerciseId === link.exerciseId);
    return !!entry?.sets?.[link.i]?.done;
  }
  return !!session.phases?.[phaseKey(st)];
}

/**
 * Push every boundary back by `deltaMs` — what resuming from a pause does.
 *
 * Pure, and exported, because this is the arithmetic that is easy to get subtly wrong and
 * impossible to notice: rebuilding the schedule from the current phase instead of shifting it
 * would silently RESTART the phase you paused in. Somebody who pauses 40 s into a hard round to
 * let someone past has done 40 s of that round; resuming owes them the remaining 80, not a fresh
 * 120. Shifting also preserves every later boundary's spacing, so a pause cannot quietly stretch
 * or compress the rest of the session.
 */
export function shiftSchedule(sched, deltaMs) {
  return sched.map((s) => ({ ...s, from: s.from + deltaMs, to: s.to + deltaMs }));
}

/**
 * Cut the current phase short and pull everything after it forward — what "skip ahead" does.
 *
 * The current phase keeps its `from` (it did start when it started) and loses its remaining time;
 * every later phase shifts back by exactly that much, so the phases after the skip keep their
 * full prescribed length. A skip shortens one phase, never the session's shape.
 */
export function skipSchedule(sched, index, remainingMs) {
  return sched.map((s, i) => {
    if (i < index) return s;
    if (i === index) return { ...s, to: s.to - remainingMs };
    return { ...s, from: s.from - remainingMs, to: s.to - remainingMs };
  });
}

/**
 * What to look for on the watch afterwards.
 *
 * This exists because heart rate here is a review tool, not a live one. The rising-peaks check is
 * the genuinely diagnostic one: in a correctly paced 4 × 4 the peak of each bout is higher than
 * the last, because you start each round less recovered than the one before. A session whose
 * highest peak is round one was a session that blew up in round one.
 */
export function debrief({ age = 26 } = {}) {
  const hrMax = Math.round(208 - 0.7 * age);      // Tanaka et al., J Am Coll Cardiol 2001
  const hi = [Math.round(hrMax * 0.9), Math.round(hrMax * 0.95)];
  const lo = [Math.round(hrMax * 0.6), Math.round(hrMax * 0.7)];
  return {
    hrMax,
    hard: hi,
    easy: lo,
    checks: [
      `Each hard round should peak around ${hi[0]}–${hi[1]} bpm.`,
      'The peaks should climb from round 1 to round 4. If round 1 was your highest, you went '
        + 'out too hard and the rest of the session was damage control.',
      `The easy phases should drop back toward ${lo[0]}–${lo[1]} — not all the way to resting.`,
      'If you never got above 80% at all, the machine setting was too light. Raise it next time, '
        + 'not the number of rounds.',
    ],
  };
}
