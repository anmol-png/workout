/**
 * views/guide.js — the full-screen coach for a conditioning session.
 *
 * Reads one thing at a time, in the largest type in the app, because it is read at a glance while
 * breathing hard: what you are doing now, how long is left of it, and what is coming next. Every
 * other number on the screen is a distraction at minute 22.
 *
 * THE CLOCK IS THE WALL CLOCK. Everything about when a phase ends is derived from Date.now()
 * against absolute boundaries computed at start (see guide.js `schedule`), never from counting
 * ticks. Mobile browsers throttle background intervals to roughly once a minute and suspend them
 * outright when the screen locks, so a tick-counting session would quietly report minute 14 when
 * the clock says 22. The interval here is nothing but a repaint trigger; losing ten of them loses
 * nothing. This mirrors timer.js, which learned the same lesson first.
 *
 * WHAT IT CANNOT DO, STATED HONESTLY: if the screen does lock, the buzz at a phase change can
 * arrive late, because the timer that fires it is throttled too. That is why the screen wake lock
 * is held for the whole session rather than per phase, and why the display is built to be correct
 * the instant you look at it rather than to depend on having been watched continuously.
 */

import { schedule, phaseAt, debrief, shiftSchedule, skipSchedule } from '../guide.js';
import { pulse, holdScreenAwake } from '../timer.js';
import { escapeHtml } from '../ui.js';

let el = null;
let ticker = null;
let releaseWake = null;
let sched = null;
let lastIndex = -1;
let pausedAt = null;
let plan = null;
let onFinish = null;

const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec) % 60).padStart(2, '0')}`;

/** Opens the coach and starts the session. `done` is called with the plan when it finishes. */
export function openGuide(builtPlan, done) {
  plan = builtPlan;
  onFinish = done || null;
  el = document.getElementById('guide');
  if (!el) return;

  lastIndex = -1;
  pausedAt = null;
  sched = schedule(plan.steps, Date.now());

  el.hidden = false;
  el.classList.add('open');
  document.body.classList.add('guide-open');
  releaseWake = holdScreenAwake();

  wire();
  tick();
  clearInterval(ticker);
  ticker = setInterval(tick, 250);
}

export function closeGuide() {
  clearInterval(ticker);
  ticker = null;
  sched = null;
  if (releaseWake) { releaseWake(); releaseWake = null; }
  if (el) {
    el.hidden = true;
    el.classList.remove('open');
  }
  document.body.classList.remove('guide-open');
}

function wire() {
  // Replacing the node clears every listener from a previous run in one move — cheaper and less
  // error-prone than tracking and removing them, and this element is rebuilt on open anyway.
  const fresh = el.cloneNode(false);
  el.parentNode.replaceChild(fresh, el);
  el = fresh;
  el.addEventListener('click', (ev) => {
    const act = ev.target.closest('[data-g]')?.dataset.g;
    if (act === 'end') {
      if (onFinish) onFinish(plan, 'ended');
      closeGuide();
    } else if (act === 'pause') {
      togglePause();
    } else if (act === 'skip') {
      skip();
    }
  });
}

/**
 * Pause shifts every remaining boundary forward by the time spent paused.
 *
 * Rebuilding the schedule from the current phase would be simpler and wrong: it would silently
 * restart the phase you paused in. Somebody who pauses 40 seconds into a hard round to move out
 * of someone's way has done 40 seconds of that round, and the session should resume owing them
 * the remainder, not the whole thing again.
 */
function togglePause() {
  if (!sched) return;
  if (pausedAt == null) {
    pausedAt = Date.now();
  } else {
    sched = shiftSchedule(sched, Date.now() - pausedAt);
    pausedAt = null;
  }
  tick();
}

/** Jump to the next phase by pulling every later boundary back to now. */
function skip() {
  if (!sched) return;
  const at = phaseAt(sched, clock());
  if (!at) return;
  sched = skipSchedule(sched, at.index, at.remainingMs);
  if (pausedAt != null) pausedAt = Date.now();
  tick();
}

/** The moment the display represents — frozen while paused. */
const clock = () => (pausedAt == null ? Date.now() : pausedAt);

function tick() {
  if (!sched || !el) return;
  const at = phaseAt(sched, clock());

  if (!at) {
    finish();
    return;
  }

  // The buzz fires on CROSSING a boundary, detected by the phase index changing, rather than on a
  // countdown reaching zero. If the screen slept through the end of a phase the index still
  // changes on the next repaint, so the transition is never silently swallowed.
  if (at.index !== lastIndex) {
    if (lastIndex !== -1) pulse(at.step.phase === 'hard' ? [300, 120, 300, 120, 300] : [200]);
    lastIndex = at.index;
  }

  const s = at.step;
  const remain = Math.ceil(at.remainingMs / 1000);
  const pct = Math.max(0, Math.min(100, ((s.seconds * 1000 - at.remainingMs) / (s.seconds * 1000)) * 100));
  const hardLeft = sched.filter((x, i) => x.phase === 'hard' && i > at.index).length
    + (s.phase === 'hard' ? 1 : 0);

  el.innerHTML = `
    <div class="g-wrap g-${s.phase}">
      <div class="g-top">
        <span class="g-step">${s.round ? `Round ${s.round} of ${s.rounds}` : s.title}</span>
        <span class="g-of">${escapeHtml(plan.label)} · ${hardLeft} hard round${hardLeft === 1 ? '' : 's'} left</span>
      </div>

      <div class="g-main">
        <div class="g-phase">${escapeHtml(s.title)}</div>
        <div class="g-clock">${pausedAt != null ? 'PAUSED' : fmt(remain)}</div>
        <div class="g-prog"><span style="width:${pct}%"></span></div>
        <div class="g-say">${escapeHtml(s.say)}</div>
        <div class="g-note">${escapeHtml(s.note)}</div>
      </div>

      <div class="g-next">${at.next
        ? `Next: <b>${escapeHtml(at.next.title)}</b> · ${fmt(at.next.seconds)}`
        : 'Last one. Finish it.'}</div>

      <div class="g-acts">
        <button class="btn ghost" data-g="pause">${pausedAt != null ? 'Resume' : 'Pause'}</button>
        <button class="btn ghost" data-g="skip">Skip ahead</button>
        <button class="btn ghost danger" data-g="end">End</button>
      </div>
    </div>`;
}

function finish() {
  clearInterval(ticker);
  ticker = null;
  pulse([400, 150, 400]);
  const d = debrief();
  el.innerHTML = `
    <div class="g-wrap g-done">
      <div class="g-main">
        <div class="g-phase">Done</div>
        <div class="g-say">That is the session. Log the minutes you held in each hard round.</div>
        <div class="g-note"><b>Check your watch now</b> — you can only see heart rate after the
          fact, so this is where it tells you whether the pacing was right.</div>
        <ul class="cue-list">${d.checks.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>
      </div>
      <div class="g-acts"><button class="btn full" data-g="end">Back to logging</button></div>
    </div>`;
  if (releaseWake) { releaseWake(); releaseWake = null; }
}
