import { horizonAngle, jointAngle2d, jointAngle3d, verticalAngle, type Reference } from './angles';
import type { CompiledConstraint } from './compileTemplate';
import { BONES, POINT_COUNT } from './landmarks';
import { Status, type Pose } from './types';

export interface ConstraintResult {
  /** Measured degrees. Meaningless when the status is Unknown. */
  value: number;
  /** Measured minus target. Negative asks for `cueLow`, positive for `cueHigh`. */
  delta: number;
  status: Status;
  /** 1 = ideal, 0.5 = edge of amber, 0 = twice the amber tolerance or worse. */
  score: number;
}

export function measure(c: CompiledConstraint, pose: Pose, ref: Reference): number {
  'worklet';
  const [a, b, d] = c.landmarks;
  const jointAngle = c.use3d ? jointAngle3d : jointAngle2d;
  switch (c.metricType) {
    case 'joint_angle':
      return jointAngle(pose, a, b, d);
    case 'segment_horizon_angle':
      return horizonAngle(pose, a, b, ref);
    case 'segment_vertical_angle':
      return verticalAngle(pose, a, b, ref);
    case 'symmetry_delta': {
      if (c.landmarks.length === 3) {
        // [left, middle, right]: difference in elevation of the two limbs about the middle.
        return horizonAngle(pose, b, a, ref) - horizonAngle(pose, b, d, ref);
      }
      const n = c.neighbours;
      return jointAngle(pose, n[0], a, n[1]) - jointAngle(pose, n[2], b, n[3]);
    }
  }
}

export function evaluateConstraint(
  c: CompiledConstraint,
  pose: Pose,
  ref: Reference,
  minVisibility: number,
): ConstraintResult {
  'worklet';
  for (const i of c.required) {
    if (!(pose.visibility[i] >= minVisibility)) {
      return { value: 0, delta: 0, status: Status.Unknown, score: 0 };
    }
  }
  const value = measure(c, pose, ref);
  let delta = value - c.target;
  if (delta > 180) delta -= 360;
  else if (delta < -180) delta += 360;
  const error = Math.abs(delta);
  if (error <= c.green) return { value, delta, status: Status.Green, score: 1 };
  if (error <= c.amber) {
    const score = 1 - (0.5 * (error - c.green)) / (c.amber - c.green);
    return { value, delta, status: Status.Amber, score };
  }
  return { value, delta, status: Status.Red, score: Math.max(0, 1 - (0.5 * error) / c.amber) };
}

/** Mean score of the measurable constraints as 0..100, or -1 if nothing is measurable. */
export function alignmentPercent(results: ConstraintResult[]): number {
  'worklet';
  let sum = 0;
  let count = 0;
  for (const r of results) {
    if (r.status === Status.Unknown) continue;
    sum += r.score;
    count++;
  }
  return count === 0 ? -1 : Math.round((100 * sum) / count);
}

/** Worst status per bone and per joint. Unknown means "not judged in this phase". */
export function colorBody(
  constraints: CompiledConstraint[],
  results: ConstraintResult[],
): { bones: Status[]; joints: Status[] } {
  'worklet';
  const bones: Status[] = BONES.map(() => Status.Unknown);
  const joints: Status[] = [];
  for (let i = 0; i < POINT_COUNT; i++) joints.push(Status.Unknown);
  // There are no results while framing or while tracking is lost.
  for (let i = 0; i < results.length; i++) {
    const status = results[i].status;
    for (const b of constraints[i].bones) if (status > bones[b]) bones[b] = status;
    for (const j of constraints[i].joints) if (status > joints[j]) joints[j] = status;
  }
  return { bones, joints };
}
