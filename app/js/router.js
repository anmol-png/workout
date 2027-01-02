/**
 * router.js — WHAT TO TRAIN TODAY, from what you have already trained this week.
 *
 * A five-day week only survives imperfect attendance if something routes you through it. The log
 * this program was rebuilt from says attendance has been three days a week since August, never
 * five, with a 71-day gap in it. A fixed weekday schedule handles that badly: miss Monday and the
 * app shows you Tuesday's Push, and the squat simply never happens — which is precisely how the
 * old split delivered 4.2 weekly sets to the quads and 15 to the triceps.
 *
 * So the schedule is the DEFAULT, not the decision:
 *
 *   1. If today's scheduled session hasn't been done this week and nothing it trains hard is still
 *      recovering, do that. On an ordinary Monday the router is invisible, and that is correct —
 *      cleverness that fires when nothing is wrong is just noise.
 *   2. Otherwise score every session by the sets it would pay off against this week's shortfall,
 *      and recommend the one that closes the biggest gap.
 *   3. If everything is either done or still recovering, say rest. That is a real answer.
 *
 * This module is deliberately free of the store and the DOM: it takes the week's completed volume
 * and the week's sessions as plain data, so it can be tested against a real backup replay.
 */

import {
  DAYS, VOLUME_TARGETS, exercisesForDay, dayForWeekday, MUSCLE_LABELS, isLiftingDay,
} from './program.js';

/**
 * Two days, because that is what the program's own spacing rule is built on: two sessions that
 * train the same muscle hard may never sit closer than this, or the second runs on the first's
 * fatigue and the extra frequency buys nothing. Legs sits the day before Push precisely because
 * they share no primary muscle.
 */
const MIN_GAP_DAYS = 2;

function daysApart(isoA, isoB) {
  const a = Date.parse(`${isoA}T00:00:00`);
  const b = Date.parse(`${isoB}T00:00:00`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 99;
  return Math.round((b - a) / 86400000);
}

/** Sets a session delivers per muscle: 1.0 for a primary, 0.5 for a secondary. */
export function contributionOf(dayKey) {
  const out = {};
  for (const ex of exercisesForDay(dayKey)) {
    if (ex.isFinisher) continue;
    for (const m of ex.muscles.primary) out[m] = (out[m] || 0) + ex.sets;
    for (const m of ex.muscles.secondary) out[m] = (out[m] || 0) + ex.sets * 0.5;
  }
  return out;
}

/** The muscles a session trains as a PRIME MOVER — the ones that need two days of clearance. */
function primariesOf(dayKey) {
  const out = new Set();
  for (const ex of exercisesForDay(dayKey)) {
    if (ex.isFinisher) continue;
    for (const m of ex.muscles.primary) out.add(m);
  }
  return out;
}

/**
 * The days this module routes between: the resistance sessions, and only those.
 *
 * The conditioning days (Intervals, Zone 2) are deliberately outside it. They prescribe no sets,
 * so they would score zero against every muscle shortfall and could never be recommended anyway —
 * but leaving them in would still be wrong in three ways that matter: `owedByMuscle` would count
 * them as part of what the week plans, `blockedDays` would treat them as fatigue, and "every
 * session in the week is done" would wait on a bike ride before it would say rest.
 */
const SCHEDULED = () => DAYS.filter(isLiftingDay);

/**
 * The anchor: the first three scheduled days, which are the complete Push/Pull/Legs.
 *
 * This exists because raw shortfall scoring has a bias that took a replay to notice. A session
 * that spreads across four muscles accumulates credit from all of them, so Push (chest, front
 * delts, side delts, triceps) outscores Legs (quads, and not much else) on an empty week — 25 to
 * 24.5 — even though legs are the lagging priority and the entire reason for the rebuild. Scoring
 * by sum will always favour the broadest session, which is exactly the mechanism that made Arms
 * the most-trained day of the old split.
 *
 * So the anchor wins first and the score only breaks ties inside it. That is not a patch on the
 * scoring; it is the program's own claim — the first three days are the whole PPL, so they are
 * the three that must get claimed before the week spends a day on anything else.
 */
const ANCHOR = () => new Set(SCHEDULED().slice(0, 3).map((d) => d.key));

/**
 * What the week still owes each muscle.
 *
 * The floor is the bottom of the evidence band, but capped at what the program actually
 * prescribes: a muscle the plan only ever delivers 6 sets to must not sit in permanent debt
 * against a 10-set floor, or it poisons every recommendation for the rest of the week.
 */
export function owedByMuscle(doneByMuscle) {
  const planned = {};
  for (const d of SCHEDULED()) {
    for (const [m, n] of Object.entries(contributionOf(d.key))) planned[m] = (planned[m] || 0) + n;
  }

  const owed = {};
  for (const [m, band] of Object.entries(VOLUME_TARGETS)) {
    const floor = Math.min(band[0], planned[m] ?? 0);
    owed[m] = Math.max(0, floor - (doneByMuscle[m] || 0));
  }
  return owed;
}

/**
 * How much of this week's shortfall a session would actually pay off.
 *
 * Credit is capped at the debt — a Pull day does not score 17 points for back when back is only
 * 4 sets short. Without that cap the router would always name the biggest session in the program,
 * which is the exact failure mode that made Arms the most-trained day of the old split.
 */
function scoreDay(dayKey, owed) {
  let score = 0;
  let topGap = 0;
  let worst = null;
  for (const [m, n] of Object.entries(contributionOf(dayKey))) {
    const debt = owed[m] || 0;
    if (!debt) continue;
    const pays = Math.min(n, debt);
    score += pays;
    // The biggest single gap this session can actually close. `score` is the sum and is the right
    // number once the anchor is settled; `topGap` is what ranks the anchor days against each
    // other, because summing lets a broad session beat an urgent one.
    if (pays > topGap) { topGap = pays; worst = m; }
  }
  return { score, topGap, worst };
}

/**
 * Sessions whose prime movers are still inside the recovery window.
 * @returns {Map<string, {muscle:string, date:string, days:number}>} dayKey → why it's blocked
 */
function blockedDays(weekSessions, today) {
  const blocked = new Map();
  for (const d of SCHEDULED()) {
    const mine = primariesOf(d.key);
    for (const s of weekSessions) {
      const gap = daysApart(s.date, today);
      if (gap < 0 || gap >= MIN_GAP_DAYS) continue;
      if (s.date === today) continue;              // today's own session is not fatigue
      const clash = [...primariesOf(s.dayKey)].find((m) => mine.has(m));
      if (clash) {
        blocked.set(d.key, { muscle: clash, date: s.date, days: gap });
        break;
      }
    }
  }
  return blocked;
}

/**
 * @param {object} ctx
 * @param {string}  ctx.today          ISO date
 * @param {object}  ctx.doneByMuscle   completed sets this week per muscle (stats.weeklyVolume)
 * @param {Array}   ctx.weekSessions   [{date, dayKey}] already logged this week
 * @returns {{dayKey:string|null, why:string, headline:string, onSchedule:boolean, owed:object,
 *            ranked:Array<{dayKey:string, score:number, done:boolean, blocked:object|null}>}}
 */
export function recommendDay({ today, doneByMuscle = {}, weekSessions = [] }) {
  const owed = owedByMuscle(doneByMuscle);
  const trained = new Set(weekSessions.filter((s) => s.date !== today).map((s) => s.dayKey));
  const blocked = blockedDays(weekSessions, today);

  const anchor = ANCHOR();
  const ranked = SCHEDULED().map((d) => {
    const { score, topGap, worst } = scoreDay(d.key, owed);
    return {
      dayKey: d.key,
      name: d.name,
      weekday: d.weekday,
      score,
      topGap,
      worst,
      anchor: anchor.has(d.key),
      done: trained.has(d.key),
      blocked: blocked.get(d.key) || null,
    };
  }).sort((a, b) => b.score - a.score || a.weekday - b.weekday);

  const available = ranked.filter((r) => !r.done && !r.blocked);

  if (!available.length) {
    const why = ranked.every((r) => r.done)
      ? 'every session in the week is done'
      : 'everything left is still recovering';
    return { dayKey: null, onSchedule: false, why, headline: `Rest — ${why}.`, owed, ranked };
  }

  // The anchor comes first, and inside it the session with the biggest single gap to close wins;
  // ties go to the program's own order, which puts Legs ahead of Push and Pull. Only once all
  // three anchor days are claimed does the week spend a day on Lower or Upper.
  //
  // The effect is the point: under ANY three-day attendance pattern the week converges on the
  // complete Legs/Push/Pull. Replaying a Mon/Wed/Sat pattern — the athlete's actual one — against
  // a schedule-first rule produced Legs/Pull/Upper and left chest at 3 sets of 10, because Push
  // was scheduled on a Tuesday that never happened. This is the fix for that, and it is the same
  // class of bug the five-day split was accused of having.
  const weekday = new Date(`${today}T00:00:00`).getDay();
  const scheduled = dayForWeekday(weekday);

  const anchors = available.filter((r) => r.anchor);
  const pool = anchors.length ? anchors : available;
  // The calendar still wins whenever it points at a session that is genuinely available — so a
  // week that runs to plan reads exactly like the printed program and the router never speaks. It
  // only picks for you once today's session is spent, still recovering, or not an anchor while an
  // anchor is going unclaimed.
  const pick = (scheduled && pool.find((r) => r.dayKey === scheduled.key))
    || [...pool].sort((a, b) => b.topGap - a.topGap || a.weekday - b.weekday)[0];

  const onSchedule = !!scheduled && scheduled.key === pick.dayKey;

  if (onSchedule) {
    return {
      dayKey: pick.dayKey,
      onSchedule: true,
      why: 'on schedule',
      headline: `${pick.name} — on schedule.`,
      owed,
      ranked,
    };
  }

  const label = MUSCLE_LABELS[pick.worst] || pick.worst;
  const short = Math.round((owed[pick.worst] || 0) * 10) / 10;
  const why = pick.worst
    ? `${label.toLowerCase()} ${short === 1 ? 'is 1 set' : `are ${short} sets`} short this week`
    : 'nothing else is owed';

  return {
    dayKey: pick.dayKey,
    onSchedule: false,
    why,
    headline: `Do ${pick.name} — ${why}.`,
    owed,
    ranked,
  };
}

/**
 * The week so far, for the progress card: what is owed, what is done, and the one thing to fix.
 */
export function weekProgress(doneByMuscle) {
  const owed = owedByMuscle(doneByMuscle);
  const rows = Object.keys(VOLUME_TARGETS).map((m) => ({
    muscle: m,
    label: MUSCLE_LABELS[m] || m,
    done: Math.round((doneByMuscle[m] || 0) * 10) / 10,
    floor: Math.min(VOLUME_TARGETS[m][0], plannedFor(m)),
    owed: Math.round(owed[m] * 10) / 10,
  }));
  rows.sort((a, b) => b.owed - a.owed || a.label.localeCompare(b.label));
  return { rows, worst: rows.find((r) => r.owed > 0) || null };
}

function plannedFor(muscle) {
  let n = 0;
  for (const d of SCHEDULED()) n += contributionOf(d.key)[muscle] || 0;
  return n;
}
