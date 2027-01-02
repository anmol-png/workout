/**
 * views/today.js — the logger. The screen you actually stand in front of between sets.
 *
 * Design constraints that shaped this: one hand, poor light, 90 seconds of rest, sweaty fingers.
 * Hence oversized number inputs, a 42px tick target per set, last week's numbers rendered inline
 * as the thing to beat, and zero navigation required to log a set.
 */

import {
  DAYS, exercisesForDay, getDay, dayForWeekday, prescription, getExercise, resolveExercise, isTimed, metricLabel, metricSuffix, isConditioningDay,
  videosFor, MUSCLE_LABELS,
} from '../program.js';
import * as store from '../store.js';
import {
  computeNextTarget, describePerformance, projectSets, describeProjection, ACTION,
} from '../progression.js';
import { shouldAutoregulate, applyAutoregulation, autoregulationPlan } from '../readiness.js';
import { isPersonalRecord, e1RM, weeklyVolume, weekStart } from '../stats.js';
import { recommendDay, weekProgress } from '../router.js';
import { startTimer } from '../timer.js';
import {
  buildGuide, MACHINE_SETUP, DEFAULT_MACHINE, setupFor, phaseKey, phaseLink, isPhaseDone,
} from '../guide.js';
import { openGuide } from './guide.js';
import { openSheet, toast, escapeHtml } from '../ui.js';
import { computePlates, plateClass } from '../plates.js';
import * as U from '../units.js';
import { WARMUP, rampSets, needsRamp } from '../warmup.js';

let selectedDay = null;
let autoOn = false;
let warmupOpen = false;

export function title() {
  const d = getDay(selectedDay || defaultDay());
  return d ? d.name : 'Today';
}

export function subtitle() {
  const d = getDay(selectedDay || defaultDay());
  const week = store.currentWeek();
  return d ? `${d.subtitle} · Week ${week}` : 'Rest day';
}

/**
 * The exercise as it actually is today — substitution applied, then the athlete's own logging
 * config folded in.
 *
 * `singleArm` is a setting rather than program data because it is a property of THIS GYM'S
 * equipment, not of the movement. A chest-supported row is bilateral on one machine and one arm
 * at a time on another, and 25 of the exercises here could be either. Guessing would be wrong
 * about half the time; asking once per machine is right forever.
 */
function resolved(ex) {
  const r = resolveExercise(ex, store.getSubstitution(ex.id));
  const cfg = store.getExerciseConfig(ex.id);
  return cfg?.singleArm ? { ...r, perSide: true, singleArm: true } : r;
}

/**
 * The week so far, as the router needs it: completed sets per muscle, and which sessions have
 * already been logged. Sessions with nothing logged in them don't count as trained — an empty
 * record created by opening a day must not make the router think that day is spent.
 */
function thisWeek(iso) {
  const from = weekStart(iso);
  const weekSessions = store.getSessions()
    .filter((s) => s.date >= from && s.date < stats7(from))
    .filter((s) => (s.entries || []).some((e) => (e.sets || []).some((x) => x.reps > 0)))
    .map((s) => ({ date: s.date, dayKey: s.dayKey }));
  return { doneByMuscle: weeklyVolume(from), weekSessions, from };
}

function stats7(iso) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + 7);
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * What to open on. A pin always wins — moving a session to a date is an explicit instruction and
 * the app does not get to second-guess it. Otherwise the router decides, which on a week that is
 * running to plan is the same thing the weekday schedule would have said anyway.
 */
function defaultDay() {
  const iso = store.todayISO();
  const pinned = store.getScheduledDay(iso);
  if (pinned) return pinned;
  // A conditioning day is not something the router ranks. It prescribes no sets, so it has no
  // shortfall to close and would score zero in any contest it was entered into — which is why it
  // is kept out of the contest entirely. On Thursday the answer is Intervals and on Sunday it is
  // Zone 2, and the only remaining question is whether a lift is owed too. The banner answers it.
  const conditioning = dayForWeekday(new Date().getDay());
  if (conditioning && isConditioningDay(conditioning)) return conditioning.key;
  const { doneByMuscle, weekSessions } = thisWeek(iso);
  const rec = recommendDay({ today: iso, doneByMuscle, weekSessions });
  if (rec.dayKey) return rec.dayKey;
  const scheduled = dayForWeekday(new Date().getDay());
  return scheduled ? scheduled.key : DAYS[0].key;
}

export function render(root) {
  const dayKey = selectedDay || defaultDay();
  selectedDay = dayKey;

  const iso = store.todayISO();
  const log = store.getDailyLog(iso);
  const auto = shouldAutoregulate(log);
  const scheduled = dayForWeekday(new Date().getDay());
  const session = ensureSession(dayKey, iso);

  let exercises = exercisesForDay(dayKey);
  if (autoOn) exercises = applyAutoregulation(exercises);

  const html = [];

  // Day switcher — a rest day still lets you pick a session (life moves training days around).
  html.push(`<div class="daypick">${DAYS.map((d) => `
    <button data-day="${d.key}" aria-pressed="${d.key === dayKey}">
      ${d.name}${hasSessionThisWeek(d.key) ? '<span class="dot"></span>' : ''}
    </button>`).join('')}</div>`);

  const week = thisWeek(iso);
  const rec = recommendDay({ today: iso, doneByMuscle: week.doneByMuscle, weekSessions: week.weekSessions });

  const pinned = store.getScheduledDay(iso);
  if (pinned && (!scheduled || scheduled.key !== pinned)) {
    const d = getDay(pinned);
    html.push(`<div class="banner accent">
      <b>${escapeHtml(d ? d.name : pinned)} pinned to today.</b>
      ${scheduled ? `The program says ${escapeHtml(scheduled.name)}.` : 'Today is normally a rest day.'}
      <div class="mt"><button class="btn sm" data-act="unpin">Back to the program</button></div>
    </div>`);
  } else if (scheduled && isConditioningDay(scheduled) && dayKey === scheduled.key) {
    // Conditioning days get their own banner, because the router's vocabulary does not fit them.
    // Left to itself it would pick a lifting day, find today's session missing from its ranking
    // and announce that "Intervals can wait — the anchor comes first", which is both wrong and
    // the opposite of the intent: this day is not competing with the lifting week.
    //
    // The lift is only offered when an ANCHOR session is genuinely unclaimed. On a week running
    // to plan, Legs/Push/Pull are done by Thursday and no offer appears — Lower sits on Friday
    // and is not "owed" simply because Friday has not happened yet.
    const anchorOwed = rec.ranked.find((r) => r.anchor && !r.done && !r.blocked);
    html.push(`<div class="banner accent">
      <b>${escapeHtml(scheduled.name)} — ${escapeHtml(scheduled.subtitle)}.</b>
      <div class="xs muted mt">This one is for the heart and lungs. It owes no muscle any sets and
      takes none away — 43 studies say concurrent training costs hypertrophy nothing.</div>
      ${anchorOwed ? `<div class="mt"><button class="btn sm" data-day="${anchorOwed.dayKey}">Lift instead — ${escapeHtml(getDay(anchorOwed.dayKey)?.name || anchorOwed.dayKey)} is still unclaimed</button></div>` : ''}
    </div>`);
  } else if (!rec.dayKey) {
    html.push(`<div class="banner accent">
      <b>Rest day — ${escapeHtml(rec.why)}.</b> Walk, eat, sleep. Pick a session above to train
      anyway — it stays pinned to today.
    </div>`);
  } else if (!rec.onSchedule) {
    // The router only speaks when the week has drifted. On a week running to plan this banner is
    // absent, which is the point: an app that announces itself when nothing is wrong is noise.
    const blockedRow = rec.ranked.find((r) => r.dayKey === (scheduled && scheduled.key));
    const because = blockedRow?.blocked
      ? `${getDay(blockedRow.dayKey)?.name} trains ${MUSCLE_LABELS[blockedRow.blocked.muscle]?.toLowerCase() || blockedRow.blocked.muscle}, and you trained it ${blockedRow.blocked.days === 1 ? 'yesterday' : `${blockedRow.blocked.days} days ago`}`
      : blockedRow?.done
        ? `${getDay(blockedRow.dayKey)?.name} is already done this week`
        : scheduled && isConditioningDay(scheduled)
          ? `today is ${escapeHtml(scheduled.name)}, which is conditioning — lifting is a bonus`
          : scheduled
            ? `${escapeHtml(scheduled.name)} can wait — the anchor comes first`
            : 'today is not a scheduled day';
    const isPick = rec.dayKey === dayKey;
    html.push(`<div class="banner ${isPick ? 'accent' : 'warn'}">
      <b>${escapeHtml(rec.headline)}</b>
      <div class="xs muted mt">${escapeHtml(because)}.</div>
      ${isPick ? '' : `<div class="mt"><button class="btn sm" data-day="${rec.dayKey}">Switch to ${escapeHtml(getDay(rec.dayKey)?.name || rec.dayKey)}</button></div>`}
    </div>`);
  }

  // Readiness prompt / autoregulation offer.
  if (!log || log.sleepHours == null) {
    html.push(`<div class="card tight">
      <div class="row between">
        <div><b class="small">How did you sleep?</b>
          <div class="xs muted">Under 6 h and the app cuts the session back for you.</div></div>
        <button class="btn sm" data-act="checkin">Log it</button>
      </div>
    </div>`);
  } else if (auto.triggered) {
    const plan = autoregulationPlan();
    html.push(`<div class="banner warn">
      <b>Rough night — ${auto.reason}.</b>
      ${autoOn
        ? `Session cut back (${plan.label}): last set dropped, RPE ${plan.rpeDelta}, finisher skipped.`
        : 'Recommend cutting back: drop the last set of everything, RPE −1, skip the finisher.'}
      <div class="mt"><button class="btn sm ${autoOn ? '' : 'primary'}" data-act="toggle-auto">
        ${autoOn ? 'Train the full session instead' : 'Cut the session back'}
      </button></div>
    </div>`);
  }

  html.push(layoffBanner(exercises, session, iso));
  if (isConditioningDay(getDay(dayKey) || {})) html.push(guideCard(dayKey, exercises, session));
  html.push(warmupCard(dayKey, exercises));

  // Exercises, with supersets rendered as one bracketed block. Previously the only cue was a
  // small label above the cards, which is easy to scroll straight past — and did get missed.
  let i = 0;
  while (i < exercises.length) {
    const ex = exercises[i];
    if (!ex.supersetGroup) {
      html.push(exerciseCard(ex, session));
      i += 1;
      continue;
    }
    const group = [];
    while (i < exercises.length && exercises[i].supersetGroup === ex.supersetGroup) {
      group.push(exercises[i]);
      i += 1;
    }
    html.push(supersetBlock(group, session, dayKey));
  }

  // Session footer.
  const doneSets = countDone(session);
  const totalSets = exercises.filter((e) => !e.isFinisher).reduce((n, e) => n + e.sets, 0);
  html.push(`<div class="card">
    <div class="row between mb">
      <div><b>${doneSets} / ${totalSets} sets</b><div class="xs muted">logged today</div></div>
      <span class="pill ${doneSets >= totalSets ? 'good' : ''}">${Math.round((doneSets / (totalSets || 1)) * 100)}%</span>
    </div>
    <label class="field"><span>Session notes</span>
      <textarea class="input" rows="2" data-act="notes" placeholder="How did it feel? Anything to change next time?">${escapeHtml(session.notes || '')}</textarea>
    </label>
    <button class="btn full" data-act="finish">Finish session</button>
  </div>`);

  html.push(weekCard(week, rec));

  root.innerHTML = html.join('');
  wire(root, session, exercises);
}

/**
 * A superset: exercises performed back to back, with the real rest only after the last one.
 *
 * Rendered as a single bracketed block with the round spelled out, because a label above three
 * separate cards reads as decoration and gets skipped.
 */
function supersetBlock(group, session, dayKey) {
  const letter = group[0].supersetGroup;
  const rounds = Math.max(...group.map((e) => e.sets));
  const restAfter = group[group.length - 1].restSec;

  // Broken up: render as ordinary cards, and give every exercise the FULL rest. Left as-is, each
  // member keeps the ~20 s transition rest meant for walking two steps to the next station, which
  // on separate floors is not a rest period at all.
  if (store.isSupersetBroken(dayKey, letter)) {
    return `<div class="superset broken">
      <div class="superset-head">
        <span class="superset-badge muted">${letter} · SPLIT</span>
        <span class="xs">Straight sets — full rest between each</span>
        <button class="btn sm ghost" data-rejoin="${letter}">Pair them again</button>
      </div>
      ${group.map((e) => exerciseCard({ ...e, restSec: restAfter, _unpaired: true }, session)).join('')}
    </div>`;
  }

  const steps = group
    .map((e, i) => `<b>${e.order}</b>${i < group.length - 1 ? ` <span class="dim">→ ${e.restSec}s →</span> ` : ''}`)
    .join('');

  return `<div class="superset">
    <div class="superset-head">
      <span class="superset-badge">SUPERSET ${letter}</span>
      <span class="xs">${group.length} exercises, back to back</span>
      <button class="btn sm ghost" data-break="${letter}">Can't pair these</button>
    </div>
    <div class="superset-how">
      ${steps} <span class="dim">→ rest ${formatRest(restAfter)} →</span> <b>repeat</b>
      · <b>${rounds} rounds</b> total
    </div>
    ${group.map((e) => exerciseCard(e, session)).join('')}
  </div>`;
}

/**
 * The warm-up card. Collapsed by default — you only need it open for the first two minutes,
 * and it would otherwise push the actual logging UI below the fold every session.
 *
 * Ramp weights are computed live from today's target, so they track your progression instead of
 * being a static list that goes stale the moment you add 2.5 kg.
 */
/**
 * The conditioning session as a checklist you tick off, with the machine's own clock as the clock.
 *
 * WHY IT IS A LIST AND NOT A TIMER
 *
 * It was a timer first — a full-screen coach that counted every phase down and buzzed at each
 * switch. It worked, and it was the wrong answer: you are standing in front of a treadmill that
 * already has a clock on it, lit up at eye level, running whether the app likes it or not. A
 * second clock on a phone in your pocket is a worse copy of a better instrument, and it demands
 * the phone stay awake and in hand for forty minutes to be of any use. So the machine keeps the
 * time and the app keeps the plan. The running coach still exists behind one small link at the
 * bottom for anyone who wants it, but it is no longer the way in.
 *
 * WHY EVERY ROW SHOWS ITS CLOCK TIME
 *
 * The times in the left column are elapsed minutes from the start of the warm-up, which is
 * exactly what the treadmill's display reads if you start its timer when you start walking. That
 * makes the column directly comparable to the machine instead of something to be added up in your
 * head at minute 22 — the row you are on is the one whose time has passed and whose successor's
 * has not.
 *
 * WHY THE HARD ROWS LOG THEMSELVES
 *
 * Ticking a hard round writes it to the session as a logged set. Without that the progression
 * engine never sees the work, and the whole on-ramp from two-minute bouts to four-minute ones
 * quietly stops happening — you would be asked to log the same session again, separately, below,
 * which is the kind of duplicated bookkeeping that ends with neither copy being true.
 */
function guideCard(dayKey, exercises, session) {
  const main = exercises.find((e) => e.guideShape) || null;
  if (!main) return '';

  const machine = store.getExerciseConfig(main.id)?.machine || DEFAULT_MACHINE;
  const target = computeNextTarget(historyOf(resolved(main), session), resolved(main));
  // The bout length comes from the progression engine, so the session gets longer as the rounds
  // get completed. Week one is 2 min; it walks to 4. See guide.js.
  const boutMin = Math.max(main.repRange[0], Math.min(main.repRange[1], target.reps || main.repRange[0]));
  const plan = buildGuide({
    shape: main.guideShape, boutMin, rounds: main.sets, restSec: main.restSec, machine,
  });

  const picker = Object.entries(MACHINE_SETUP)
    .map(([key, m]) => `<button data-machine="${escapeHtml(key)}" data-mex="${escapeHtml(main.id)}"
      aria-pressed="${key === machine}">${escapeHtml(m.label)}</button>`).join('');

  let at = 0;
  let doneCount = 0;
  const rows = plan.steps.map((st) => {
    const clock = `${Math.floor(at / 60)}:${String(at % 60).padStart(2, '0')}`;
    at += st.seconds;
    const link = phaseLink(st, main, exercises);
    const done = isPhaseDone(st, link, session);
    if (done) doneCount += 1;
    // "EASY · round 2 of 4" invites the question the list exists to answer — am I on round 2 or
    // about to start it? The easy phase comes AFTER its round, so it says so.
    const label = !st.round ? st.title
      : st.phase === 'hard' ? `${st.title} · round ${st.round} of ${st.rounds}`
        : `${st.title} · after round ${st.round}`;
    return `<button class="tl-row tl-${st.phase} ${done ? 'done' : ''}" data-act="phase"
      data-p="${escapeHtml(phaseKey(st))}"
      ${link ? `data-pex="${escapeHtml(link.exerciseId)}" data-pi="${link.i}"` : ''}
      aria-pressed="${done}">
      <span class="tl-tick" aria-hidden="true">${done ? '✓' : ''}</span>
      <span class="tl-at">${clock}</span>
      <span class="tl-body">
        <b>${escapeHtml(label)}</b>
        <span class="tl-say">${escapeHtml(st.say)}</span>
      </span>
      <span class="tl-for">${Math.round(st.seconds / 60)}<span class="dim">min</span></span>
    </button>`;
  }).join('');

  return `<div class="card guide-card">
    <div class="row between mb">
      <div class="grow">
        <b>The session</b>
        <div class="xs muted">${escapeHtml(plan.summary)}</div>
      </div>
      <span class="pill ${doneCount === plan.steps.length ? 'good' : ''}">${doneCount} / ${plan.steps.length}</span>
    </div>

    <div class="xs muted mb"><b>Machine</b> — this changes the settings below</div>
    <div class="machine-pick">${picker}</div>

    <div class="ex-note mt">Start the machine's own timer when you start the warm-up — the times
      below are what its display will read.</div>

    <div class="timeline">${rows}</div>
    <div class="xs muted mt">Tap each row as you finish it. The hard rounds log themselves.</div>

    ${plan.tips.map((t) => `<div class="ex-note mt">${escapeHtml(t)}</div>`).join('')}

    <button class="btn sm ghost full mt" data-act="guide-start" data-gex="${escapeHtml(main.id)}">
      Or run it as a timer on the phone
    </button>
  </div>`;
}

/**
 * Tick or untick a phase.
 *
 * A phase that maps to a set goes through the same logging path a tapped set row would, so the
 * minutes land in history, the PR check runs, and the progression engine sees the work. A phase
 * that maps to nothing gets a flag on the session, which `upsertSession` persists like any other
 * field — the point being that it survives the phone locking, which is the only reason a
 * checklist is worth more than a printed card.
 */
function togglePhase(btn, session, exercises) {
  const exId = btn.dataset.pex;
  const key = btn.dataset.p;

  if (!exId) {
    session.phases = { ...(session.phases || {}) };
    if (session.phases[key]) delete session.phases[key];
    else session.phases[key] = true;
    store.upsertSession(session);
    return;
  }

  const i = Number(btn.dataset.pi);
  const ex = resolved(getExercise(exId));
  const entry = entryFor(session, exId);
  const set = setAt(entry, i);

  if (set.done) {
    set.done = false;
    set.isPR = false;
    store.upsertSession(session);
    return;
  }

  if (set.reps == null) {
    const history = historyOf(ex, session);
    const t = computeNextTarget(history, ex);
    set.reps = projectSets(history, ex, t)[i]?.reps || t.reps || ex.repRange[0];
  }
  set.done = true;
  set.isPR = isPersonalRecord(set, historyOf(ex, session), ex).isPR;
  store.upsertSession(session);
}

function warmupCard(dayKey, exercises) {
  const items = WARMUP[dayKey] || [];
  const bar = store.getProfile().barWeightKg;

  const ramps = exercises
    .filter((ex, i) => needsRamp(ex, i, exercises))
    .map((baseEx) => {
      const ex = resolved(baseEx);
      const t = computeNextTarget(historyOf(ex), ex);
      const sets = rampSets(ex, t.weight, bar);
      if (!sets.length) return '';
      const line = sets.map((s) => (s.weight == null
        ? `<b>${s.reps} ${escapeHtml(s.note)}</b>`
        : `<b>${U.snapNum(s.weight, ex)}</b>×${s.reps}`)).join(' &nbsp;→&nbsp; ');
      return `<div style="padding:7px 0;border-top:1px solid var(--line)">
        <div class="xs muted">${escapeHtml(ex.name)}</div>
        <div class="small" style="font-variant-numeric:tabular-nums;margin-top:2px">${line}
          &nbsp;→&nbsp; <span class="muted">work at ${t.weight ? U.snapW(t.weight, ex) : 'your load'}</span></div>
      </div>`;
    }).filter(Boolean).join('');

  return `<div class="card" data-warmup>
    <button class="row between wu-toggle" data-act="warmup" aria-expanded="${warmupOpen}">
      <span class="grow">
        <span class="small" style="display:block;font-weight:650">Warm-up</span>
        <span class="xs muted" style="display:block">~6 min · do this before set 1</span>
      </span>
      <span class="pill">${warmupOpen ? 'Hide' : 'Show'}</span>
    </button>
    ${warmupOpen ? `
      <div class="mt">
        ${items.map(([what, why], i) => `<div style="padding:7px 0;border-top:1px solid var(--line)">
          <div class="small"><span class="dim">${i + 1}.</span> ${escapeHtml(what)}</div>
          <div class="xs muted" style="padding-left:16px">${escapeHtml(why)}</div>
        </div>`).join('')}
      </div>
      ${ramps ? `<div class="mt">
        <div class="xs" style="font-weight:700;letter-spacing:.05em;color:var(--accent);text-transform:uppercase">Ramp sets</div>
        <div class="xs muted" style="margin:3px 0 4px">Not working sets — don't log these, and stop well short of effort.</div>
        ${ramps}
      </div>` : ''}
      <p class="xs muted mt">No static stretching before lifting — holding a stretch cuts force
        output. Save it for after.</p>
    ` : ''}
  </div>`;
}

/**
 * One banner when the whole SESSION has been away, rather than trusting the per-exercise notes.
 *
 * The load back-off is handled per lift by computeNextTarget, but volume is a session-level
 * decision and belongs in one place. Anchoring on the anchor lifts (the first two) avoids firing
 * on a day where only one accessory happens to be stale.
 */
function layoffBanner(exercises, session, iso) {
  const anchors = exercises.filter((e) => !e.isFinisher).slice(0, 2);
  if (!anchors.length) return '';

  const gaps = anchors.map((baseEx) => {
    const ex = resolved(baseEx);
    const h = historyOf(ex, session);
    if (!h.length) return null;
    return store.daysBetween(h[h.length - 1].date, iso);
  }).filter((n) => n != null);

  if (gaps.length < anchors.length) return '';   // never trained = calibration, not a layoff
  const gap = Math.min(...gaps);
  if (gap < 14) return '';

  const weeks = Math.floor(gap / 7);
  // Mirrors the per-lift cut in progression.js — a banner quoting a different number than the
  // loads underneath it is worse than no banner.
  const cut = gap >= 28 ? 20 : 10;
  return `<div class="banner warn">
    <b>${weeks} weeks since this session.</b> Every load below is already backed off ~${cut}%.
    Do <b>one fewer set</b> on each exercise today and skip the finisher — the limit on your first
    session back is soreness, not strength, and it costs you the next three days if you get it wrong.
    Full volume from the next one.
  </div>`;
}

function exerciseCard(baseEx, session) {
  const sub = store.getSubstitution(baseEx.id);
  const ex = resolved(baseEx);
  const history = historyOf(ex, session);
  const last = history.length ? history[history.length - 1] : null;
  const target = computeNextTarget(history, ex);
  // Per-set expectation rather than the same number repeated — reps fall as fatigue builds.
  const projection = projectSets(history, ex, target);
  const entry = session.entries.find((e) => e.exerciseId === ex.id);
  const allDone = entry && entry.sets.length >= ex.sets && entry.sets.slice(0, ex.sets).every((s) => s.done);

  // Bodyweight lifts log ADDED weight, so the column means "+kg" and blank means bodyweight.
  const isBW = ex.unit === 'bodyweight';
  /*
   * An exercise with nothing to load gets no weight column at all.
   *
   * A bike has no stack. Leaving the input there and hoping it is read as optional does not work:
   * a box with a "kg" placeholder in it reads as a box you are supposed to fill, and the first
   * question it provokes is "what weight am I meant to put on a treadmill?". Dropping the column
   * is the only version of this that asks nothing.
   */
  const noLoad = ex.unit === 'none';
  const reading = store.getExerciseConfig(ex.id)?.reading || '';

  const hintClass = target.action === ACTION.ADD_LOAD ? 'up'
    : (target.action === ACTION.STALL || target.action === ACTION.RETURN) ? 'stall' : '';
  const hintIcon = target.action === ACTION.ADD_LOAD ? '↑'
    : target.action === ACTION.STALL ? '!'
      : target.action === ACTION.RETURN ? '↺' : '·';

  /*
   * Rows are indexed by POSITION in entry.sets, not by working-set number, because a drop is
   * stored as an extra row right after the set it belongs to. That keeps every existing input
   * handler, the rest timer and the PR check working unchanged — a drop is just a set that is
   * marked as a continuation — while letting the progression engine ignore it.
   */
  const stored = entry?.sets || [];
  const rows = [];
  let workingNo = 0;
  const total = Math.max(ex.sets, stored.length);
  for (let i = 0; i < total; i++) {
    const s = stored[i] || {};
    const drop = !!s.isDrop;
    if (!drop) workingNo += 1;
    if (i >= ex.sets && !drop && !(s.reps > 0)) continue;   // don't render empty trailing rows
    rows.push(`
      <div class="set ${noLoad ? 'no-load' : ''} ${drop ? 'is-drop' : ''} ${s.reps > 0 ? 'logged' : ''} ${s.done ? 'done' : ''} ${s.isPR ? 'pr' : ''}" data-ex="${ex.id}" data-i="${i}">
        <button class="set-n" data-act="setopts" aria-label="Options for ${drop ? 'drop' : 'set'} ${workingNo}"
          >${drop ? '↳' : (s.isPR ? '★' : workingNo)}${s.unit ? `<span class="set-u">${s.unit}</span>` : ''}</button>
        ${noLoad ? '' : `<input type="number" inputmode="decimal" step="${U.step(ex.id, s.unit)}" data-f="weight"
          placeholder="${isBW ? 'BW' : (target.weight != null ? U.snapNum(target.weight, ex) : U.unitFor(ex.id))}"
          value="${s.weight == null ? '' : U.num(s.weight, ex.id, s.unit)}"
          aria-label="${drop ? 'Drop' : 'Set'} ${workingNo} weight in ${U.unitForSet(s, ex.id)}">`}
        <input type="number" inputmode="numeric" step="${isTimed(ex) ? 5 : 1}" data-f="reps"
          placeholder="${projection[i]?.reps ?? target.reps ?? ex.repRange[0]}"
          value="${s.reps ?? ''}" aria-label="${drop ? 'Drop' : 'Set'} ${workingNo} ${isTimed(ex) ? 'seconds' : 'reps'}">
        <input type="number" inputmode="decimal" step="0.5" min="5" max="10" data-f="rpe"
          placeholder="RPE ${ex.rpe[1]}"
          value="${s.rpe ?? ''}" aria-label="${drop ? 'Drop' : 'Set'} ${workingNo} RPE">
        <button class="set-check" data-act="toggle" aria-label="Mark ${drop ? 'drop' : 'set'} ${workingNo} done" aria-pressed="${!!s.done}">
          <svg viewBox="0 0 24 24"><path d="M4 12.5l5.5 5.5L20 7"/></svg>
        </button>
      </div>`);
  }

  return `
  <div class="card ex ${allDone ? 'done' : ''}" data-card="${ex.id}">
    <div class="ex-head">
      <span class="ex-order">${ex.order}</span>
      <div class="grow">
        <div class="ex-name">${escapeHtml(sub || ex.name)}${sub ? ' <span class="pill">swapped</span>' : ''}</div>
        <div class="ex-presc">${prescription(ex)}${ex._autoregulated ? ' <span class="pill warn">cut</span>' : ''}</div>
      </div>
      <button class="ex-info" data-act="info" aria-label="Details for ${escapeHtml(ex.name)}">i</button>
    </div>

    ${ex.howTo ? `<ol class="how-to">${ex.howTo.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>` : ''}

    ${ex.isFinisher ? '' : `
      ${ex.unit === 'dumbbell' || ex.perSide || reading ? `<div class="ex-note">
        ${ex.unit === 'dumbbell' ? 'Log the weight of <b>one</b> dumbbell.' : ''}
        ${ex.singleArm ? '<b>One arm at a time</b> — log that arm\'s weight. Reps are per side.'
          : ex.perSide ? 'Reps are <b>per side</b> — do the same both sides.' : ''}
        ${reading ? `<b>${escapeHtml(reading)}</b>` : ''}
      </div>` : ''}
      <div class="ex-hint ${hintClass}">
        <span>${hintIcon}</span>
        <span class="grow">${last
          ? `Last: <b>${escapeHtml(describePerformance(last, ex))}</b> — ${escapeHtml(target.note)}`
          : escapeHtml(target.note)}</span>
      </div>
      <div class="ex-proj">
        Expect <b>${describeProjection(projection)}${metricSuffix(ex)}</b>
        <span class="dim">· ${projection[0].note === 'from your history' ? 'from your own drop-off' : 'estimated'}</span>
      </div>
      <div class="sets">
        <div class="sets-head ${noLoad ? 'no-load' : ''}"><span></span>${noLoad ? '' : `<span>${isBW ? `+${U.unitFor(ex.id)}`
          : ex.unit === 'dumbbell' ? `${U.unitFor(ex.id)} ea` : U.unitFor(ex.id)}</span>`}<span>${metricLabel(ex)}</span><span>rpe</span><span></span></div>
        ${rows.join('')}
        <div class="set-actions">
          ${ex.unit === 'barbell' ? `<button class="btn sm ghost" data-act="plates">Plates</button>` : ''}
          ${noLoad ? '' : `<button class="btn sm ghost" data-act="drop">+ Drop set</button>`}
          <button class="btn sm ghost" data-act="prefill">Fill target</button>
          <button class="btn sm ghost" data-act="swap">Swap</button>
        </div>
      </div>`}
    ${ex.isFinisher ? `<div class="sets"><div class="xs muted" style="padding-bottom:10px">${escapeHtml(ex.cues[0])}</div>
      <button class="btn sm full" data-act="finisher-done">Mark finisher done</button></div>` : ''}
  </div>`;
}

/**
 * The week so far — what is owed, and the one thing to fix.
 *
 * This lives on Today rather than in Stats on purpose. A weekly volume chart you have to navigate
 * to is a chart you look at on Sunday, by which point the week is spent. The number that changes
 * a decision is the one sitting under the session you are about to log.
 *
 * Only shortfalls are listed, biggest first. A muscle that has met its floor needs no row — the
 * screen is read one-handed between sets, and a complete table of twelve muscles is not.
 */
function weekCard(week, rec) {
  const prog = weekProgress(week.doneByMuscle);
  const short = prog.rows.filter((r) => r.owed > 0);
  const trained = week.weekSessions.length;
  const names = week.weekSessions
    .map((s) => getDay(s.dayKey)?.name || s.dayKey)
    .join(' · ');

  if (!short.length) {
    return `<div class="card tight">
      <b class="small">The week is complete.</b>
      <div class="xs muted">${trained} session${trained === 1 ? '' : 's'}${names ? ` — ${escapeHtml(names)}` : ''}. Every muscle has met its floor.</div>
    </div>`;
  }

  const rows = short.slice(0, 6).map((r) => {
    const pct = Math.min(100, Math.round((r.done / (r.floor || 1)) * 100));
    return `<div class="wk-row">
      <span class="wk-label">${escapeHtml(r.label)}</span>
      <span class="wk-bar"><i style="width:${pct}%"></i></span>
      <span class="wk-num">${r.done} / ${r.floor}</span>
    </div>`;
  }).join('');

  return `<div class="card tight">
    <div class="row between mb">
      <div><b class="small">This week</b>
        <div class="xs muted">${trained} session${trained === 1 ? '' : 's'}${names ? ` — ${escapeHtml(names)}` : ''}</div></div>
      ${rec.dayKey ? `<span class="pill">next: ${escapeHtml(getDay(rec.dayKey)?.name || rec.dayKey)}</span>` : '<span class="pill good">rest</span>'}
    </div>
    <div class="wk">${rows}</div>
    ${short.length > 6 ? `<div class="xs muted mt">+${short.length - 6} more below their floor.</div>` : ''}
  </div>`;
}

// ---------------------------------------------------------------- events

function wire(root, session, exercises) {
  root.querySelectorAll('[data-machine]').forEach((b) => {
    b.addEventListener('click', () => {
      store.setExerciseConfig(b.dataset.mex, { machine: b.dataset.machine });
      rerender();
      toast(`Instructions set for the ${setupFor(b.dataset.machine).label.toLowerCase()}`);
    });
  });

  root.querySelectorAll('[data-day]').forEach((b) => {
    b.addEventListener('click', () => {
      selectedDay = b.dataset.day;
      autoOn = false;
      // Pin it to today. Reopening the app should show what you actually chose to train,
      // not snap back to whatever the calendar says.
      store.setScheduledDay(store.todayISO(), b.dataset.day);
      window.dispatchEvent(new CustomEvent('view:rerender'));
    });
  });

  root.addEventListener('click', (e) => {
    const brk = e.target.closest('[data-break], [data-rejoin]');
    if (brk) {
      const letter = brk.dataset.break || brk.dataset.rejoin;
      const broken = Boolean(brk.dataset.break);
      store.setSupersetBroken(selectedDay, letter, broken);
      rerender();
      return toast(broken
        ? 'Split — full rest between each, and they stay split'
        : 'Paired again');
    }

    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const card = btn.closest('[data-card]');
    const base = card ? getExercise(card.dataset.card) : null;
    const ex = base ? resolved(base) : null;
    const setRow = btn.closest('.set');

    if (act === 'toggle' && setRow) return toggleSet(setRow, session);
    if (act === 'setopts' && setRow && ex) return showSetOptions(setRow, ex, session);
    if (act === 'info' && ex) return showInfo(ex);
    if (act === 'plates' && ex) return showPlates(ex, session);
    if (act === 'drop' && ex) return addDrop(ex, session);
    if (act === 'prefill' && ex) return prefill(ex, session);
    if (act === 'swap' && ex) return showSwap(ex);
    if (act === 'finisher-done' && ex) return markFinisher(ex, session);
    if (act === 'unpin') {
      store.setScheduledDay(store.todayISO(), null);
      selectedDay = null;
      return rerender();
    }
    if (act === 'phase') {
      togglePhase(btn, session, exercises);
      return rerender();
    }
    if (act === 'guide-start') {
      const main = getExercise(btn.dataset.gex);
      const machine = store.getExerciseConfig(main.id)?.machine || DEFAULT_MACHINE;
      const t = computeNextTarget(historyOf(resolved(main), session), resolved(main));
      const boutMin = Math.max(main.repRange[0], Math.min(main.repRange[1], t.reps || main.repRange[0]));
      openGuide(buildGuide({
        shape: main.guideShape, boutMin, rounds: main.sets, restSec: main.restSec, machine,
      }), () => rerender());
      return undefined;
    }
    if (act === 'warmup') {
      warmupOpen = !warmupOpen;
      return rerender();
    }
    if (act === 'checkin') return openCheckin();
    if (act === 'toggle-auto') { autoOn = !autoOn; return rerender(); }
    if (act === 'finish') return finish(session, exercises);
  });

  // Live-persist typed values without re-rendering (re-rendering would steal focus mid-entry).
  root.addEventListener('input', (e) => {
    const input = e.target.closest('.set input');
    if (input) return updateSetField(input, session);
    if (e.target.matches('[data-act="notes"]')) {
      session.notes = e.target.value;
      store.upsertSession(session);
    }
  });
}

function ensureSession(dayKey, iso) {
  const existing = store.getSessions().find((s) => s.date === iso && s.dayKey === dayKey);
  if (existing) return existing;
  return {
    // DETERMINISTIC id. Previously this was a random UUID minted on every render, so until the
    // first set was saved each re-render produced a different session object — and a single
    // workout could end up split across several records. date+dayKey makes that impossible.
    id: `${iso}:${dayKey}`,
    date: iso,
    dayKey,
    week: store.currentWeek(iso),
    entries: [],
    notes: '',
    createdAt: new Date().toISOString(),
  };
}

function entryFor(session, exerciseId) {
  let entry = session.entries.find((e) => e.exerciseId === exerciseId);
  if (!entry) {
    entry = { exerciseId, sets: [] };
    session.entries.push(entry);
  }
  // Record WHICH exercise this actually was. A slot holds whatever the substitution pointed at on
  // the day, and that pointer moves — without this, a dumbbell session and a barbell session in
  // the same slot are indistinguishable forever, and the engine averages across both.
  const base = getExercise(exerciseId);
  if (base) entry.performedAs = resolved(base).name;
  return entry;
}

/** History for a slot, narrowed to the variant being performed today. */
function historyOf(ex, session = null) {
  const h = store.historyFor(ex.id, ex.name);
  return session ? h.filter((x) => x.sessionId !== session.id) : h;
}

function setAt(entry, i) {
  while (entry.sets.length <= i) entry.sets.push({ weight: null, reps: null, rpe: null, done: false });
  return entry.sets[i];
}

function updateSetField(input, session) {
  const row = input.closest('.set');
  const entry = entryFor(session, row.dataset.ex);
  const set = setAt(entry, Number(row.dataset.i));
  // Weight arrives in the display unit; everything is stored in kg.
  const raw = input.value === '' ? null : Number(input.value);
  set[input.dataset.f] = (raw != null && input.dataset.f === 'weight')
    ? U.toKg(raw, row.dataset.ex, set.unit) : raw;
  store.upsertSession(session);

  if (input.dataset.f === 'weight' && set.weight != null) checkPlausible(set.weight, row.dataset.ex, session);
}

/**
 * Catch a misread machine at the moment it happens.
 *
 * Gyms label equipment ambiguously — a plate marked 21.5 on a pair, a stack listing both kg and
 * lb, a machine loaded one side at a time. The failure is not that any single reading is wrong,
 * it is that the SAME machine gets read two different ways across sessions. That silently
 * corrupts every target computed from it, and it is invisible weeks later when the damage shows.
 *
 * It is caught here instead of being auto-corrected because only the athlete standing at the
 * machine can say which reading is right. A genuinely light day is a real thing; so is a misread
 * plate. The app's job is to notice the discrepancy, not to overrule it.
 */
function checkPlausible(kg, exId, session) {
  const base = getExercise(exId);
  if (!base) return;
  const ex = resolved(base);
  const loads = historyOf(ex, session)
    .flatMap((h) => h.sets.map((x) => Number(x.weight) || 0))
    .filter((w) => w > 0)
    .sort((a, b) => a - b);
  if (loads.length < 3) return;                       // not enough to know what "usual" means

  const median = loads[Math.floor(loads.length / 2)];
  const ratio = kg / median;
  const usual = U.w(median, exId);

  // The kg/lb flip gets its own message, because it is the one with a specific, checkable answer.
  // Three of these are in the logs already: the preacher curl read 60 on 10 Dec and 27.2 on
  // 22 Dec, the cable overhead extension 30 then 13.6 — the same machine, one session entered in
  // pounds and the other in kilos. A near-exact factor of 2.2046 is not a light day, it is a unit.
  const LB = 2.2046226218;
  const flipped = ratio > 1 ? ratio / LB : ratio * LB;
  if (Math.abs(flipped - 1) < 0.05) {
    const meant = ratio < 1 ? kg * LB : kg / LB;
    toast(`That's exactly ${ratio < 1 ? 'a' : ''} ${ratio < 1 ? 'pound reading' : 'kilo reading'} \u2014 `
      + `${U.num(kg, exId)} vs your usual ${usual}. Did you mean ${U.snapNum(meant, ex)}?`);
    return;
  }

  if (ratio >= 0.6 && ratio <= 1.7) return;

  toast(ratio < 0.6
    ? `That's about ${ratio < 0.58 ? 'half' : 'well under'} your usual ${usual} — logging one side?`
    : `That's well over your usual ${usual} — counting both plates?`);
}

function toggleSet(row, session) {
  const exId = row.dataset.ex;
  const i = Number(row.dataset.i);
  const ex = resolved(getExercise(exId));
  const entry = entryFor(session, exId);
  const set = setAt(entry, i);

  if (set.done) {
    set.done = false;
    set.isPR = false;
    row.classList.remove('done', 'pr');
    row.querySelector('.set-check').setAttribute('aria-pressed', 'false');
    store.upsertSession(session);
    return;
  }

  // Pull anything typed but not yet committed, then fall back to the target.
  const inputs = row.querySelectorAll('input');
  inputs.forEach((inp) => {
    const v = inp.value === '' ? null : Number(inp.value);
    if (v != null) set[inp.dataset.f] = inp.dataset.f === 'weight' ? U.toKg(v, exId, set.unit) : v;
  });

  if (set.reps == null) {
    const history = historyOf(ex, session);
    const t = computeNextTarget(history, ex);
    set.reps = projectSets(history, ex, t)[i]?.reps || t.reps || ex.repRange[0];
    // Snap the suggestion, then convert back — so what gets stored is exactly what the
    // placeholder told you to load, not a number the equipment can't make.
    if (set.weight == null && t.weight != null) set.weight = U.toKg(U.snap(t.weight, ex), ex.id);
    row.querySelector('[data-f="reps"]').value = set.reps;
    if (set.weight != null) row.querySelector('[data-f="weight"]').value = U.num(set.weight, exId, set.unit);
  }

  set.done = true;

  // PR check runs against history EXCLUDING this session, so a later set in the same session
  // doesn't get compared against an earlier one and steal its own record.
  const history = historyOf(ex, session);
  const pr = isPersonalRecord(set, history, ex);
  set.isPR = pr.isPR;

  row.classList.add('done');
  row.classList.toggle('pr', pr.isPR);
  row.querySelector('.set-check').setAttribute('aria-pressed', 'true');
  row.querySelector('.set-n').textContent = pr.isPR ? '★' : String(i + 1);

  store.upsertSession(session);

  if (pr.isPR) {
    toast(`PR — ${escapeHtml(ex.name)}, e1RM ${U.w(pr.value, ex.id)}`, 'pr');
    if (navigator.vibrate) navigator.vibrate([60, 40, 60, 40, 120]);
  }

  // Superset members carry a short restSec (~20 s, the transition to the next exercise) and the
  // group's LAST member carries the full rest. That's encoded in program.js, so the timer just
  // reads it — no special-casing needed here.
  if (ex.restSec > 0) startTimer(ex.restSec, `Rest · ${ex.name}`);
}

/**
 * Add a drop to the last set that has anything logged.
 *
 * The case this exists for: the target says 70 kg x 8, you get 5 and the sixth will not move.
 * Without somewhere to put the rest, the options are to log 5 and lose the work, or to log 8 and
 * lie to the engine — which then adds load next session on a set you did not actually complete.
 * A drop records both truths: the reps you got AT the prescribed load, and the work you finished
 * after reducing it.
 *
 * Default is ~20% off, the usual drop-set reduction and about what lets you finish the range.
 */
/**
 * Per-set options, opened from the set number.
 *
 * The unit lives here rather than on the row because it is rare — most sets use the exercise's
 * unit — but when it is needed there is no way around it: a gym stocking both kg and lb dumbbells
 * will eventually have the 30 lb pair in use, and set three gets done with 14 kg. The alternative
 * is converting in your head at the moment you are least able to, which is where bad data
 * comes from.
 */
function showSetOptions(row, ex, session) {
  const i = Number(row.dataset.i);
  const entry = entryFor(session, ex.id);
  const set = setAt(entry, i);
  const active = set.unit || '';
  const exUnit = U.unitFor(ex.id);

  openSheet(`
    <h2>${set.isDrop ? 'Drop' : 'Set'} ${i + 1}</h2>
    <p class="sheet-sub">${escapeHtml(ex.name)}</p>
    <b class="small">Units for this set only</b>
    <div class="xs muted mb">Use this when the plates or dumbbells you wanted weren't free and you
      did the set in the other unit. Everything is stored in kilograms either way, so your history
      and targets stay comparable.</div>
    <div class="unit-toggle mb" id="set-unit">
      <button data-su="" aria-pressed="${!active}">Auto (${exUnit})</button>
      <button data-su="kg" aria-pressed="${active === 'kg'}">kg</button>
      <button data-su="lb" aria-pressed="${active === 'lb'}">lb</button>
    </div>
    <div class="divider"></div>
    ${set.isDrop ? '' : '<button class="btn full ghost mb" data-sa="drop">Add a drop after this set</button>'}
    <button class="btn full danger" data-sa="clear">Clear this ${set.isDrop ? 'drop' : 'set'}</button>
  `, (sheet) => {
    sheet.querySelectorAll('#set-unit button').forEach((b) => {
      b.addEventListener('click', () => {
        // The stored kilograms never change — only how this one set is read and written.
        set.unit = b.dataset.su || null;
        if (!set.unit) delete set.unit;
        store.upsertSession(session);
        window.__closeSheet();
        rerender();
        toast(b.dataset.su ? `This set logs in ${b.dataset.su}` : `Back to ${exUnit}`);
      });
    });
    sheet.querySelector('[data-sa="drop"]')?.addEventListener('click', () => {
      window.__closeSheet();
      addDrop(ex, session, i);
    });
    sheet.querySelector('[data-sa="clear"]').addEventListener('click', () => {
      if (set.isDrop) entry.sets.splice(i, 1);
      else Object.assign(set, { weight: null, reps: null, rpe: null, done: false, isPR: false });
      store.upsertSession(session);
      window.__closeSheet();
      rerender();
      toast('Cleared');
    });
  });
}

function addDrop(baseEx, session, afterIndex = null) {
  const ex = resolved(baseEx);
  const entry = entryFor(session, ex.id);

  // Attach to the last row carrying reps — that is the set you just failed on.
  let anchor = afterIndex;
  if (anchor == null) {
    anchor = -1;
    entry.sets.forEach((x, i) => { if ((x.reps || 0) > 0) anchor = i; });
  }
  if (anchor < 0) return toast('Log the set you fell short on first, then add the drop');

  const parent = entry.sets[anchor];
  const dropKg = Number(parent.weight) > 0
    ? U.toKg(U.snap(parent.weight * (ex.inverted ? 1.2 : 0.8), ex), ex.id)
    : null;

  entry.sets.splice(anchor + 1, 0, {
    weight: dropKg, reps: null, rpe: null, done: false, isDrop: true,
  });
  store.upsertSession(session);
  rerender();
  toast(dropKg
    ? `Drop added at ${U.w(dropKg, ex.id)} — finish the reps there`
    : 'Drop added — log what you finished with');
}

function prefill(ex, session) {
  const history = historyOf(ex, session);
  const t = computeNextTarget(history, ex);
  if (t.weight == null) return toast('No target yet — this one needs calibrating first.');
  const projection = projectSets(history, ex, t);
  const entry = entryFor(session, ex.id);
  for (let i = 0; i < ex.sets; i++) {
    const s = setAt(entry, i);
    // Fill the per-set projection, not the same number four times. It's a starting point —
    // overwrite any of it as the session tells you more.
    if (!s.done) { s.weight = U.toKg(U.snap(t.weight, ex), ex.id); s.reps = projection[i].reps; }
  }
  store.upsertSession(session);
  rerender();
  const isBW = ex.unit === 'bodyweight';
  const reps = describeProjection(projection);
  toast(isBW && !t.weight ? `Filled bodyweight × ${reps}` : `Filled ${U.snapW(t.weight, ex)} × ${reps}`);
}

function markFinisher(ex, session) {
  const entry = entryFor(session, ex.id);
  const s = setAt(entry, 0);
  s.done = true; s.reps = 1; s.weight = 0;
  store.upsertSession(session);
  toast('Finisher logged. Done for today.');
  rerender();
}

function countDone(session) {
  return session.entries.reduce((n, e) => {
    const ex = getExercise(e.exerciseId);
    if (ex?.isFinisher) return n;
    return n + e.sets.filter((s) => s.reps > 0).length;
  }, 0);
}

function hasSessionThisWeek(dayKey) {
  const from = store.todayISO();
  return store.getSessions().some((s) => s.dayKey === dayKey && store.daysBetween(s.date, from) < 7 && store.daysBetween(s.date, from) >= 0);
}

function finish(session, exercises) {
  const done = countDone(session);
  if (!done) return toast('Nothing logged yet.');
  session.completedAt = new Date().toISOString();
  const planned = exercises.filter((e) => !e.isFinisher).reduce((n, e) => n + e.sets, 0);
  store.upsertSession(session);
  toast(`Session saved — ${done}/${planned} sets.`);
  location.hash = '#/history';
}

// ---------------------------------------------------------------- sheets

/**
 * Watch-it links for an exercise, by the name it is being performed under.
 *
 * Opened in a new tab rather than embedded: an iframe would need the network mid-session, and the
 * whole point of this app is that it works with no signal. A link that fails just does nothing.
 */
function videoBlock(name) {
  const vids = videosFor(name);
  return `<div class="video-list">
    ${vids.map((v) => `<a class="video-link" href="${escapeHtml(v.url)}" target="_blank" rel="noopener">
      <span class="video-play" aria-hidden="true">▶</span>
      <span class="grow">
        <b class="small">${escapeHtml(v.label)}</b>
        <span class="xs muted block">${escapeHtml(v.channel)}${v.vetted ? '' : ' \u00b7 not vetted \u2014 pick one that looks clear'}</span>
      </span>
    </a>`).join('')}
  </div>`;
}

function showInfo(ex) {
  const sub = store.getSubstitution(ex.id);
  const override = store.getExerciseUnit(ex.id);
  openSheet(`
    <h2>${escapeHtml(sub || ex.name)}</h2>
    <p class="sheet-sub">${prescription(ex)} · rest ${formatRest(ex.restSec)}</p>
    ${videoBlock(sub || ex.name)}
    <ul class="cue-list">${ex.cues.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>
    <div class="divider"></div>
    <div class="row between">
      <div class="grow">
        <b class="small">Units for this exercise</b>
        <div class="xs muted">Set this to match the actual plates or stack on this machine.</div>
      </div>
      <div class="unit-toggle" id="ex-unit">
        <button data-eu="" aria-pressed="${!override}">Auto</button>
        <button data-eu="kg" aria-pressed="${override === 'kg'}">kg</button>
        <button data-eu="lb" aria-pressed="${override === 'lb'}">lb</button>
      </div>
    </div>
    <div class="divider"></div>
    <div class="row between">
      <div class="grow">
        <b class="small">One arm / one leg at a time</b>
        <div class="xs muted">Turn this on for a machine you work unilaterally. The weight you log
          stays the weight on that side — the number you actually set — and reps count per side.</div>
      </div>
      <div class="unit-toggle" id="ex-single">
        <button data-sa="" aria-pressed="${!store.getExerciseConfig(ex.id)?.singleArm}">Both</button>
        <button data-sa="1" aria-pressed="${!!store.getExerciseConfig(ex.id)?.singleArm}">One side</button>
      </div>
    </div>
    <div class="divider"></div>
    <b class="small">How this machine is labelled</b>
    <div class="xs muted mb">The thing that actually breaks progression is reading the SAME machine
      two different ways on two different days. Write down the rule once — e.g. "two plates marked
      21.5, log 43" or "one side only" — and it shows on the card every session.</div>
    <input class="input mb" id="ex-reading" type="text" maxlength="60" placeholder="e.g. plates sum — 21.5 + 21.5 = 43"
      value="${escapeHtml(store.getExerciseConfig(ex.id)?.reading || '')}">
    <div class="divider"></div>
    <p class="xs muted">Substitutes: ${ex.substitutes.map(escapeHtml).join(' · ') || '—'}</p>
    <p class="xs muted mt">Trains: ${[...ex.muscles.primary, ...ex.muscles.secondary].join(', ') || '—'}</p>
  `, (sheet) => {
    sheet.querySelectorAll('#ex-single button').forEach((b) => {
      b.addEventListener('click', () => {
        store.setExerciseConfig(ex.id, { singleArm: b.dataset.sa ? true : null });
        window.__closeSheet();
        rerender();
        toast(b.dataset.sa ? 'Logging one side at a time' : 'Back to both sides');
      });
    });
    sheet.querySelector('#ex-reading').addEventListener('change', (e) => {
      store.setExerciseConfig(ex.id, { reading: e.target.value.trim() || null });
      rerender();
      toast(e.target.value.trim() ? 'Noted — it shows on the card' : 'Note cleared');
    });
    sheet.querySelectorAll('#ex-unit button').forEach((b) => {
      b.addEventListener('click', () => {
        store.setExerciseUnit(ex.id, b.dataset.eu || null);
        window.__closeSheet();
        rerender();
        toast(b.dataset.eu
          ? `${escapeHtml(ex.name)} now in ${b.dataset.eu}`
          : 'Following the default unit');
      });
    });
  });
}

function showPlates(ex, session) {
  const p = store.getProfile();
  const history = historyOf(ex, session);
  const t = computeNextTarget(history, ex);
  const initial = t.weight ?? p.barWeightKg;

  openSheet(`
    <h2>Plate calculator</h2>
    <p class="sheet-sub">${escapeHtml(ex.name)} · ${U.w(p.barWeightKg, ex.id)} bar</p>
    <label class="field"><span>Total weight (${U.unitFor(ex.id)})</span>
      <input class="input" type="number" inputmode="decimal" step="${U.step(ex.id)}" id="plate-target" value="${U.snapNum(initial, ex)}">
    </label>
    <div id="plate-out"></div>
  `, (sheet) => {
    const input = sheet.querySelector('#plate-target');
    const out = sheet.querySelector('#plate-out');
    const draw = () => {
      const r = computePlates(U.toKg(input.value, ex.id), p.barWeightKg, p.platesKg);
      if (r.barOnly) {
        out.innerHTML = `<p class="center muted small">Empty ${U.w(p.barWeightKg, ex.id)} bar.</p>`;
        return;
      }
      out.innerHTML = `
        <p class="center small muted mb">Per side, heaviest first</p>
        <div class="plate-stack">${r.perSide.map((kg) => `<span class="plate ${plateClass(kg)}">${U.plateLabel(kg, ex.id)}</span>`).join('') || '<span class="muted small">nothing</span>'}</div>
        <div class="bar-line"></div>
        <p class="center small">${r.ok
          ? `<b>${U.w(r.achieved, ex.id)}</b> total`
          : `Closest loadable: <b>${U.w(r.achieved, ex.id)}</b> <span class="muted">(${r.remainder > 0 ? `${U.w(r.remainder, ex.id)} short` : 'over'})</span>`}</p>`;
    };
    input.addEventListener('input', draw);
    draw();
  });
}

function showSwap(baseEx) {
  const ex = getExercise(baseEx.id) || baseEx;
  const current = store.getSubstitution(ex.id);
  const options = [ex.name, ...ex.substitutes];
  openSheet(`
    <h2>Swap exercise</h2>
    <p class="sheet-sub">Your logged history stays attached to this slot.</p>
    ${options.map((name, i) => `
      <button class="btn full mb" data-swap="${i === 0 ? '' : escapeHtml(name)}"
        style="justify-content:space-between">
        <span>${escapeHtml(name)}${i === 0 ? ' <span class="pill accent">programmed</span>' : ''}</span>
        ${(current === name || (i === 0 && !current)) ? '<span class="pill good">current</span>' : ''}
      </button>`).join('')}
  `, (sheet) => {
    sheet.querySelectorAll('[data-swap]').forEach((b) => {
      b.addEventListener('click', () => {
        store.setSubstitution(ex.id, b.dataset.swap || null);
        window.__closeSheet();
        rerender();
        toast(b.dataset.swap ? `Swapped to ${b.dataset.swap}` : 'Back to the programmed exercise');
      });
    });
  });
}

function openCheckin() {
  location.hash = '#/settings';
  setTimeout(() => document.getElementById('checkin-sleep')?.focus(), 250);
}

function rerender() {
  window.dispatchEvent(new CustomEvent('view:rerender'));
}

function formatRest(sec) {
  if (!sec) return '—';
  return sec >= 60 ? `${Math.round((sec / 60) * 10) / 10} min` : `${sec}s`;
}

function fmtNum(n) {
  return Number.isInteger(Number(n)) ? String(n) : Number(n).toFixed(1);
}
