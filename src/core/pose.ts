import { MIDPOINTS, MIRROR_INDEX, DETECTED_COUNT } from './landmarks';
import type { Affine } from './affine';
import type { Pose } from './types';

/**
 * Splits the model's packed floats into image (x, y), visibility and world (x, y, z) channels.
 *
 * `bufferMirrored` means the camera pipeline physically mirrored the pixels. The model
 * then saw a mirror-image person, so left/right labels and world X must be swapped back.
 */
export function unpackLandmarks(
  floats: ArrayLike<number>,
  floatsPerLandmark: number,
  bufferMirrored: boolean,
): { image: number[]; visibility: number[]; world: number[] } {
  'worklet';
  const image: number[] = [];
  const visibility: number[] = [];
  const world: number[] = [];
  for (let i = 0; i < DETECTED_COUNT; i++) {
    const o = (bufferMirrored ? MIRROR_INDEX[i] : i) * floatsPerLandmark;
    image.push(floats[o], floats[o + 1]);
    visibility.push(floats[o + 3]);
    world.push(bufferMirrored ? -floats[o + 4] : floats[o + 4], floats[o + 5], floats[o + 6]);
  }
  return { image, visibility, world };
}

export function addMidpoints(pose: Pose): void {
  'worklet';
  for (const [mid, a, b] of MIDPOINTS) {
    pose.x[mid] = (pose.x[a] + pose.x[b]) / 2;
    pose.y[mid] = (pose.y[a] + pose.y[b]) / 2;
    pose.worldX[mid] = (pose.worldX[a] + pose.worldX[b]) / 2;
    pose.worldY[mid] = (pose.worldY[a] + pose.worldY[b]) / 2;
    pose.worldZ[mid] = (pose.worldZ[a] + pose.worldZ[b]) / 2;
    // In a side view the far shoulder and hip are hidden but still well estimated.
    pose.visibility[mid] = Math.max(pose.visibility[a], pose.visibility[b]);
  }
}

/** Builds a pose in view coordinates (points, y down), including virtual landmarks. */
export function buildPose(
  image: number[],
  visibility: number[],
  world: number[],
  toView: Affine,
): Pose {
  'worklet';
  const pose: Pose = {
    x: [], y: [], visibility: visibility.slice(), worldX: [], worldY: [], worldZ: [],
  };
  for (let i = 0; i < DETECTED_COUNT; i++) {
    const x = image[i * 2];
    const y = image[i * 2 + 1];
    pose.x.push(toView.a * x + toView.c * y + toView.tx);
    pose.y.push(toView.b * x + toView.d * y + toView.ty);
    pose.worldX.push(world[i * 3]);
    pose.worldY.push(world[i * 3 + 1]);
    pose.worldZ.push(world[i * 3 + 2]);
  }
  addMidpoints(pose);
  return pose;
}
