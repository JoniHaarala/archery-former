import { BONES, JOINTS, LM } from './landmarks';
import type { Placement } from './session';
import type { GhostPose } from './compileTemplate';
import type { Status } from './types';

/** The part of Skia's PathBuilder used here, so this file can be tested without Skia. */
export interface PathSink {
  moveTo(x: number, y: number): unknown;
  lineTo(x: number, y: number): unknown;
  close(): unknown;
  addCircle(x: number, y: number, r: number): unknown;
}

export interface Body {
  x: number[];
  y: number[];
  visibility: number[];
}

/** [from, to, radius at from, radius at to], in torso lengths. */
const LIMBS: readonly (readonly [number, number, number, number])[] = [
  [LM.MID_SHOULDER, LM.NOSE, 0.12, 0.12],
  [LM.MID_SHOULDER, LM.MID_HIP, 0.2, 0.19],
  ...['LEFT', 'RIGHT'].flatMap((s) => [
    [LM[`${s}_SHOULDER`], LM[`${s}_ELBOW`], 0.13, 0.095] as const,
    [LM[`${s}_ELBOW`], LM[`${s}_WRIST`], 0.095, 0.065] as const,
    [LM[`${s}_HIP`], LM[`${s}_KNEE`], 0.19, 0.125] as const,
    [LM[`${s}_KNEE`], LM[`${s}_ANKLE`], 0.125, 0.08] as const,
    [LM[`${s}_ANKLE`], LM[`${s}_FOOT_INDEX`], 0.075, 0.055] as const,
  ]),
];
const TORSO = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.RIGHT_HIP, LM.LEFT_HIP];
const HEAD_RADIUS = 0.23;

function addTaperedLimb(
  path: PathSink, ax: number, ay: number, ra: number, bx: number, by: number, rb: number,
): void {
  'worklet';
  path.addCircle(ax, ay, ra);
  path.addCircle(bx, by, rb);
  const length = Math.hypot(bx - ax, by - ay);
  if (length < 0.01) return;
  const nx = (by - ay) / length;
  const ny = -(bx - ax) / length;
  path.moveTo(ax + nx * ra, ay + ny * ra);
  path.lineTo(bx + nx * rb, by + ny * rb);
  path.lineTo(bx - nx * rb, by - ny * rb);
  path.lineTo(ax - nx * ra, ay - ny * ra);
  path.close();
}

/**
 * Adds a filled body outline. Every contour winds clockwise, so with the default
 * non-zero fill rule overlapping parts merge into one shape.
 */
export function addBody(path: PathSink, body: Body, torso: number, minVisibility: number): void {
  'worklet';
  const visible = (i: number) => body.visibility[i] >= minVisibility;
  for (const [a, b, ra, rb] of LIMBS) {
    if (visible(a) && visible(b)) {
      addTaperedLimb(path, body.x[a], body.y[a], ra * torso, body.x[b], body.y[b], rb * torso);
    }
  }
  if (TORSO.every(visible)) {
    let area = 0;
    for (let i = 0; i < 4; i++) {
      const p = TORSO[i];
      const q = TORSO[(i + 1) % 4];
      area += body.x[p] * body.y[q] - body.x[q] * body.y[p];
    }
    for (let i = 0; i < 4; i++) {
      const p = TORSO[area >= 0 ? i : 3 - i];
      if (i === 0) path.moveTo(body.x[p], body.y[p]);
      else path.lineTo(body.x[p], body.y[p]);
    }
    path.close();
  }
  if (visible(LM.NOSE)) path.addCircle(body.x[LM.NOSE], body.y[LM.NOSE], HEAD_RADIUS * torso);
}

/** Adds the visible bones that currently have `status`. */
export function addBones(
  path: PathSink, body: Body, statuses: Status[], status: Status, minVisibility: number,
): void {
  'worklet';
  for (let i = 0; i < BONES.length; i++) {
    const [a, b] = BONES[i];
    if (statuses[i] !== status) continue;
    if (!(Math.min(body.visibility[a], body.visibility[b]) >= minVisibility)) continue;
    path.moveTo(body.x[a], body.y[a]);
    path.lineTo(body.x[b], body.y[b]);
  }
}

export function addJoints(
  path: PathSink, body: Body, statuses: Status[], status: Status, minVisibility: number, radius: number,
): void {
  'worklet';
  for (const i of JOINTS) {
    if (statuses[i] === status && body.visibility[i] >= minVisibility) {
      path.addCircle(body.x[i], body.y[i], radius);
    }
  }
}

/** Puts the reference body into view coordinates, flipped if the view is mirrored. */
export function placeGhost(ghost: GhostPose, at: Placement, mirrored: boolean): Body {
  'worklet';
  const scaleX = mirrored ? -at.scale : at.scale;
  return {
    x: ghost.x.map((x) => at.x + x * scaleX),
    y: ghost.y.map((y) => at.y + y * at.scale),
    visibility: ghost.visibility,
  };
}
