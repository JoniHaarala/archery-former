import type { Pose } from './types';

const DEG = 180 / Math.PI;

/**
 * How to read true directions out of view coordinates.
 * - `flipX`: the view is mirrored, so undo it to measure as the camera sees the scene.
 * - `roll`: radians the scene's "up" leans towards +x, in unmirrored camera coordinates.
 */
export interface Reference {
  flipX: boolean;
  roll: number;
}

/** Interior angle at `b`, 0..180. */
export function jointAngle2d(pose: Pose, a: number, b: number, c: number): number {
  'worklet';
  const ax = pose.x[a] - pose.x[b];
  const ay = pose.y[a] - pose.y[b];
  const cx = pose.x[c] - pose.x[b];
  const cy = pose.y[c] - pose.y[b];
  return Math.atan2(Math.abs(ax * cy - ay * cx), ax * cx + ay * cy) * DEG;
}

export function jointAngle3d(pose: Pose, a: number, b: number, c: number): number {
  'worklet';
  const ax = pose.worldX[a] - pose.worldX[b];
  const ay = pose.worldY[a] - pose.worldY[b];
  const az = pose.worldZ[a] - pose.worldZ[b];
  const cx = pose.worldX[c] - pose.worldX[b];
  const cy = pose.worldY[c] - pose.worldY[b];
  const cz = pose.worldZ[c] - pose.worldZ[b];
  const cross = Math.hypot(ay * cz - az * cy, az * cx - ax * cz, ax * cy - ay * cx);
  return Math.atan2(cross, ax * cx + ay * cy + az * cz) * DEG;
}

/** Components of a->b along true right and true up. */
function trueVector(pose: Pose, a: number, b: number, ref: Reference): [number, number] {
  'worklet';
  const x = (pose.x[b] - pose.x[a]) * (ref.flipX ? -1 : 1);
  const up = -(pose.y[b] - pose.y[a]);
  const cos = Math.cos(ref.roll);
  const sin = Math.sin(ref.roll);
  return [x * cos - up * sin, x * sin + up * cos];
}

/** Elevation of a->b above the horizon, -90..90. Positive when b is higher than a. */
export function horizonAngle(pose: Pose, a: number, b: number, ref: Reference): number {
  'worklet';
  const [right, up] = trueVector(pose, a, b, ref);
  return Math.atan2(up, Math.abs(right)) * DEG;
}

/** Lean of a->b from straight up, -180..180. Positive towards the camera's right. */
export function verticalAngle(pose: Pose, a: number, b: number, ref: Reference): number {
  'worklet';
  const [right, up] = trueVector(pose, a, b, ref);
  return Math.atan2(right, up) * DEG;
}

/**
 * Roll from a gravity reading in device axes (x right, y up the screen).
 * iOS reports the downward vector and Android the upward one, so in the portrait-locked
 * app the sign of y tells them apart. The front camera looks back at the user, which
 * flips the direction of the lean.
 */
export function rollFromGravity(x: number, y: number, frontCamera: boolean): number {
  'worklet';
  if (Math.hypot(x, y) < 2) return 0; // Phone is lying flat: roll is undefined.
  const sign = y < 0 ? -1 : 1;
  const roll = Math.atan2(x * sign, y * sign);
  return frontCamera ? -roll : roll;
}
