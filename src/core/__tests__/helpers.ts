import { addMidpoints } from '../pose';
import { ALL_NAMES, DETECTED_COUNT, LM } from '../landmarks';
import { placeGhost } from '../silhouette';
import type { CompiledPhase } from '../compileTemplate';
import type { Pose } from '../types';

export const VIEW = { width: 400, height: 860 };
export const LEVEL = { flipX: false, roll: 0 };

/** A person standing exactly like the phase's reference body. */
export function poseFromPhase(phase: CompiledPhase, at = { x: 200, y: 450, scale: 120 }, viewMirrored = false): Pose {
  const body = placeGhost(phase.ghost, at, viewMirrored);
  return {
    x: body.x.slice(),
    y: body.y.slice(),
    visibility: body.visibility.slice(),
    worldX: phase.ghost.x.map((v) => v * 0.5),
    worldY: phase.ghost.y.map((v) => v * 0.5),
    worldZ: phase.ghost.x.map(() => 0),
  };
}

export function poseFromPoints(points: Record<string, [number, number]>): Pose {
  const zeros = () => ALL_NAMES.map(() => 0);
  const pose: Pose = {
    x: zeros(), y: zeros(), visibility: zeros(), worldX: zeros(), worldY: zeros(), worldZ: zeros(),
  };
  for (const [name, [x, y]] of Object.entries(points)) {
    pose.x[LM[name]] = x;
    pose.y[LM[name]] = y;
    pose.visibility[LM[name]] = 1;
  }
  if (Object.keys(points).length >= DETECTED_COUNT) addMidpoints(pose);
  return pose;
}

/** Rotates one landmark about another by `degrees` (counter-clockwise on screen). */
export function rotateLandmark(pose: Pose, name: string, about: string, degrees: number): void {
  const i = LM[name];
  const o = LM[about];
  const r = (degrees * Math.PI) / 180;
  const dx = pose.x[i] - pose.x[o];
  const dy = pose.y[i] - pose.y[o];
  pose.x[i] = pose.x[o] + dx * Math.cos(r) + dy * Math.sin(r);
  pose.y[i] = pose.y[o] - dx * Math.sin(r) + dy * Math.cos(r);
}
