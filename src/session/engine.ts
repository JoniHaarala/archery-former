import type { PosePacket } from '@/camera/usePoseFrameOutput';
import { coverTransform, isUsable, type Affine, type Point } from '@/core/affine';
import { rollFromGravity } from '@/core/angles';
import type { CompiledTemplate } from '@/core/compileTemplate';
import { alignmentPercent, colorBody } from '@/core/evaluate';
import {
  createOneEuro, filterOneEuro, IMAGE_FILTER, WORLD_FILTER, type OneEuroState,
} from '@/core/oneEuro';
import { buildPose } from '@/core/pose';
import {
  createSession, stepSession,
  type FramingHint, type Placement, type SessionEvent, type SessionState,
} from '@/core/session';
import { placeGhost, type Body } from '@/core/silhouette';
import { Status, type Pose } from '@/core/types';

/** Everything the overlay draws for one frame. */
export interface Scene {
  body: Body | null;
  ghost: Body;
  /** Shoulder-to-hip length in points, which sizes the limbs. */
  torso: number;
  bones: Status[];
  joints: Status[];
  /** Where a limb should move, from the live joint to the ghost's. */
  correction: { from: Point; to: Point } | null;
  framing: boolean;
  aligned: boolean;
}

/** Everything the HUD shows. Sent to React a few times per second. */
export interface HudSnapshot {
  stage: 'framing' | 'active';
  hint: FramingHint;
  phase: number;
  /** 0..1 */
  hold: number;
  /** 0..100, or -1 while nothing is measurable. */
  alignment: number;
  cue: { text: string; status: Status } | null;
  readouts: { value: number | null; status: Status }[];
  reps: number;
  faults: number;
  fps: number;
}

/** State carried between frames. Lives on the UI thread. */
export interface Engine {
  session: SessionState;
  imageFilter: OneEuroState;
  worldFilter: OneEuroState;
  time: number;
  frameMs: number;
  hudTime: number;
  alignTime: number;
}

export interface FrameContext {
  template: CompiledTemplate;
  outline: Placement;
  view: { width: number; height: number };
  mirrored: boolean;
  frontCamera: boolean;
  gravity: { x: number; y: number };
  /** Exact frame-to-view mapping, if the platform provides one. */
  exact: Affine | null;
}

const HUD_INTERVAL_S = 0.1;
const ALIGN_INTERVAL_S = 1;

export function createEngine(time: number): Engine {
  'worklet';
  return {
    session: createSession(),
    imageFilter: createOneEuro(),
    worldFilter: createOneEuro(),
    time, frameMs: 0, hudTime: -1, alignTime: -1,
  };
}

function buildScene(s: SessionState, context: FrameContext, pose: Pose | null): Scene {
  'worklet';
  const { template, mirrored } = context;
  const phase = template.phases[s.phase];
  const { bones, joints } = colorBody(phase.constraints, s.results);
  const ghost = placeGhost(phase.ghost, s.ghost, mirrored);
  const torso = template.torso * s.ghost.scale;
  let correction = null;
  if (pose && s.cue >= 0) {
    const i = phase.constraints[s.cue].focus;
    const from = { x: pose.x[i], y: pose.y[i] };
    const to = { x: ghost.x[i], y: ghost.y[i] };
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    if (ghost.visibility[i] > 0 && distance > 0.15 * torso) correction = { from, to };
  }
  const framing = s.stage === 'framing';
  return {
    body: pose, ghost, torso, bones, joints, correction, framing,
    aligned: framing ? s.hint === 'hold_still' : s.holdMs > 0,
  };
}

function buildHud(s: SessionState, template: CompiledTemplate, frameMs: number): HudSnapshot {
  'worklet';
  const phase = template.phases[s.phase];
  // Right after a phase change there are no results for the new phase yet.
  const cue = s.cue >= 0 && s.results.length > 0 ? s.results[s.cue] : null;
  return {
    stage: s.stage,
    hint: s.hint,
    phase: s.phase,
    hold: phase.holdMs > 0 ? Math.min(1, s.holdMs / phase.holdMs) : 0,
    alignment: alignmentPercent(s.results),
    cue: cue && {
      text: cue.delta < 0 ? phase.constraints[s.cue].cueLow : phase.constraints[s.cue].cueHigh,
      status: cue.status,
    },
    readouts: phase.constraints.map((_, i) => {
      const r = s.results[i];
      return r && r.status !== Status.Unknown
        ? { value: Math.round(r.value), status: r.status }
        : { value: null, status: Status.Unknown };
    }),
    reps: s.reps,
    faults: s.faults,
    fps: frameMs > 0 ? Math.round(1000 / frameMs) : 0,
  };
}

/** Smooths, evaluates and lays out one frame. Mutates `engine`. */
export function processFrame(engine: Engine, frame: PosePacket, context: FrameContext) {
  'worklet';
  const { template, view, mirrored, exact } = context;
  const elapsedMs = Math.max(0, (frame.time - engine.time) * 1000);
  engine.time = frame.time;
  if (elapsedMs > 0) {
    engine.frameMs =
      engine.frameMs === 0 ? elapsedMs : engine.frameMs + 0.1 * (elapsedMs - engine.frameMs);
  }

  // Right after the mirror is toggled the exact mapping may still be the old one.
  const toView =
    exact && isUsable(exact) && exact.a < 0 === frame.flip
      ? exact
      : coverTransform(frame, view, frame.flip);

  let pose: Pose | null = null;
  if (frame.landmarks) {
    // Copied because values that crossed threads may be shared.
    const image = frame.landmarks.image.slice();
    const world = frame.landmarks.world.slice();
    filterOneEuro(engine.imageFilter, image, frame.time, IMAGE_FILTER);
    filterOneEuro(engine.worldFilter, world, frame.time, WORLD_FILTER);
    pose = buildPose(image, frame.landmarks.visibility, world, toView);
  }

  const roll = rollFromGravity(context.gravity.x, context.gravity.y, context.frontCamera);
  const events: SessionEvent[] = stepSession(
    engine.session, template, pose, { flipX: mirrored, roll }, context.outline, view, elapsedMs,
  );

  let hud: HudSnapshot | null = null;
  if (events.length > 0 || frame.time - engine.hudTime > HUD_INTERVAL_S) {
    engine.hudTime = frame.time;
    hud = buildHud(engine.session, template, engine.frameMs);
  }
  let corners: PosePacket['corners'] = null;
  if (frame.corners && frame.time - engine.alignTime > ALIGN_INTERVAL_S) {
    engine.alignTime = frame.time;
    corners = frame.corners;
  }
  return { scene: buildScene(engine.session, context, pose), events, hud, corners };
}
