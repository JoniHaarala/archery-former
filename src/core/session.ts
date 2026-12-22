import type { Reference } from './angles';
import type { CompiledTemplate, GhostPose } from './compileTemplate';
import { evaluateConstraint, type ConstraintResult } from './evaluate';
import { Status, type Pose } from './types';

export const FRAMING_HOLD_MS = 1000;
/** Tracking lost for this long sends the user back to the framing step. */
export const LOST_RESET_MS = 3000;
/** How far the body may be from the framing outline. */
const MAX_OFFSET = 0.45; // in scale-pair lengths
const MAX_SCALE_RATIO = 1.3;
/** Time constants for the ghost following the user. */
const FOLLOW_POSITION_MS = 250;
const FOLLOW_SCALE_MS = 1500;
/** A stalled camera must not count as a long hold. */
const MAX_STEP_MS = 100;

export type FramingHint = 'step_into_view' | 'move_back' | 'move_closer' | 'line_up' | 'hold_still';

/** Where the ghost's anchor sits in the view, and points per scale-pair length. */
export interface Placement {
  x: number;
  y: number;
  scale: number;
}

export interface SessionState {
  stage: 'framing' | 'active';
  hint: FramingHint;
  framingMs: number;
  lostMs: number;
  phase: number;
  holdMs: number;
  /** The body reached this phase's position, so falling out of it now is a fault. */
  engaged: boolean;
  redMs: number[];
  results: ConstraintResult[];
  /** Index of the constraint the cue is about, or -1. */
  cue: number;
  ghost: Placement;
  reps: number;
  faults: number;
}

export type SessionEvent =
  | { type: 'calibrated'; label: string }
  | { type: 'phase'; label: string }
  | { type: 'rep'; label: string }
  | { type: 'fault'; label: string }
  | { type: 'lost'; label: string };

export function createSession(): SessionState {
  'worklet';
  return {
    stage: 'framing', hint: 'step_into_view', framingMs: 0, lostMs: 0,
    phase: 0, holdMs: 0, engaged: false, redMs: [], results: [], cue: -1,
    ghost: { x: 0, y: 0, scale: 0 }, reps: 0, faults: 0,
  };
}

/** Centers the outline and sizes it so the whole reference body fits the view. */
export function framingPlacement(
  ghost: GhostPose,
  torso: number,
  view: { width: number; height: number },
  mirrored: boolean,
): Placement {
  'worklet';
  // Room for the head and the thickness of the limbs.
  const margin = 0.35 * torso;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < ghost.x.length; i++) {
    if (ghost.visibility[i] === 0) continue;
    minX = Math.min(minX, ghost.x[i] - margin);
    maxX = Math.max(maxX, ghost.x[i] + margin);
    minY = Math.min(minY, ghost.y[i] - margin);
    maxY = Math.max(maxY, ghost.y[i] + margin);
  }
  // The HUD covers the top and bottom edges.
  const scale = Math.min(
    (view.width * 0.92) / (maxX - minX),
    (view.height * 0.68) / (maxY - minY),
  );
  return {
    x: view.width / 2 - ((mirrored ? -scale : scale) * (minX + maxX)) / 2,
    y: view.height * 0.5 - (scale * (minY + maxY)) / 2,
    scale,
  };
}

// Worklets capture their helpers when defined, so helpers must come first.

function enterPhase(state: SessionState, phase: number): void {
  'worklet';
  state.phase = phase;
  state.holdMs = 0;
  state.engaged = false;
  state.redMs = [];
  state.cue = -1;
  // Results belong to the previous phase's constraints.
  state.results = [];
}

function locate(template: CompiledTemplate, pose: Pose): Placement | null {
  'worklet';
  const [a, b] = template.scalePair;
  const visible = Math.min(
    pose.visibility[template.anchor], pose.visibility[a], pose.visibility[b],
  );
  if (!(visible >= template.minVisibility)) return null;
  const scale = Math.hypot(pose.x[a] - pose.x[b], pose.y[a] - pose.y[b]);
  if (!(scale > 1)) return null;
  return { x: pose.x[template.anchor], y: pose.y[template.anchor], scale };
}

function framingHint(
  template: CompiledTemplate,
  pose: Pose | null,
  live: Placement | null,
  outline: Placement,
  view: { width: number; height: number },
): FramingHint {
  'worklet';
  if (!pose || !live) return 'step_into_view';
  const ratio = live.scale / outline.scale;
  if (ratio > MAX_SCALE_RATIO) return 'move_back';
  for (const i of template.required) {
    const inView =
      pose.x[i] >= 0 && pose.x[i] <= view.width && pose.y[i] >= 0 && pose.y[i] <= view.height;
    if (!inView || !(pose.visibility[i] >= template.minVisibility)) return 'step_into_view';
  }
  if (ratio < 1 / MAX_SCALE_RATIO) return 'move_closer';
  const offset = Math.hypot(live.x - outline.x, live.y - outline.y) / outline.scale;
  return offset > MAX_OFFSET ? 'line_up' : 'hold_still';
}

/** Sticks with the current cue until it is fixed or something more severe comes up. */
function pickCue(current: number, results: ConstraintResult[]): number {
  'worklet';
  let best = -1;
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    if (r.status < Status.Amber) continue;
    if (best < 0 || r.status > results[best].status ||
        (r.status === results[best].status && r.score < results[best].score)) best = i;
  }
  if (best < 0 || current < 0 || current >= results.length) return best;
  const kept = results[current].status;
  return kept >= Status.Amber && kept >= results[best].status ? current : best;
}

/** Advances the session by one camera frame. Mutates `state` and returns what happened. */
export function stepSession(
  state: SessionState,
  template: CompiledTemplate,
  pose: Pose | null,
  ref: Reference,
  outline: Placement,
  view: { width: number; height: number },
  elapsedMs: number,
): SessionEvent[] {
  'worklet';
  const dt = Math.min(Math.max(elapsedMs, 0), MAX_STEP_MS);
  const live = pose && locate(template, pose);

  if (state.stage === 'framing') {
    state.hint = framingHint(template, pose, live, outline, view);
    state.framingMs = state.hint === 'hold_still' ? state.framingMs + dt : 0;
    state.ghost = { ...outline };
    if (!live || state.framingMs < FRAMING_HOLD_MS) return [];
    state.stage = 'active';
    state.ghost = live;
    state.lostMs = 0;
    enterPhase(state, 0);
    return [{ type: 'calibrated', label: template.phases[0].label }];
  }

  if (!pose || !live) {
    state.results = [];
    state.cue = -1;
    state.lostMs += Math.max(elapsedMs, 0);
    if (state.lostMs < LOST_RESET_MS) return [];
    state.stage = 'framing';
    state.framingMs = 0;
    state.hint = 'step_into_view';
    return [{ type: 'lost', label: '' }];
  }
  state.lostMs = 0;

  const followPosition = 1 - Math.exp(-dt / FOLLOW_POSITION_MS);
  const followScale = 1 - Math.exp(-dt / FOLLOW_SCALE_MS);
  state.ghost = {
    x: state.ghost.x + followPosition * (live.x - state.ghost.x),
    y: state.ghost.y + followPosition * (live.y - state.ghost.y),
    scale: state.ghost.scale + followScale * (live.scale - state.ghost.scale),
  };

  const phase = template.phases[state.phase];
  state.results = phase.constraints.map((c) =>
    evaluateConstraint(c, pose, ref, template.minVisibility),
  );

  let allGreen = true;
  let allWithinAmber = true;
  let anyRed = false;
  for (const { status } of state.results) {
    if (status !== Status.Green) allGreen = false;
    if (status === Status.Red || status === Status.Unknown) allWithinAmber = false;
    if (status === Status.Red) anyRed = true;
  }
  if (allWithinAmber) state.engaged = true;
  state.cue = pickCue(state.cue, state.results);

  const events: SessionEvent[] = [];
  for (let i = 0; i < state.results.length; i++) {
    const before = state.redMs[i] ?? 0;
    const isRed = state.results[i].status === Status.Red;
    // Moving into position is naturally "red", so only count it once engaged.
    const after = isRed && state.engaged ? before + dt : 0;
    state.redMs[i] = after;
    if (before < phase.faultAfterMs && after >= phase.faultAfterMs) {
      const c = phase.constraints[i];
      state.faults++;
      events.push({ type: 'fault', label: state.results[i].delta < 0 ? c.cueLow : c.cueHigh });
    }
  }

  // Green runs the hold timer, amber or a hidden joint pauses it, red restarts it.
  if (anyRed) state.holdMs = 0;
  else if (allGreen) state.holdMs += dt;

  if (allGreen && state.holdMs >= phase.holdMs) {
    const next = state.phase + 1;
    if (next < template.phases.length) {
      enterPhase(state, next);
      events.push({ type: 'phase', label: template.phases[next].label });
    } else {
      state.reps++;
      enterPhase(state, 0);
      events.push({ type: 'rep', label: template.phases[0].label });
    }
  }
  return events;
}
