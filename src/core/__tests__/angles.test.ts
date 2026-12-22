import { horizonAngle, jointAngle2d, jointAngle3d, rollFromGravity, verticalAngle } from '../angles';
import { coverTransform, affineFromUnitCorners, isUsable } from '../affine';
import { LM } from '../landmarks';
import { buildPose, unpackLandmarks } from '../pose';
import { LEVEL, poseFromPoints } from './helpers';

const { LEFT_SHOULDER: S, LEFT_ELBOW: E, LEFT_WRIST: W } = LM;

test('2D joint angle', () => {
  const at = (x: number, y: number) =>
    jointAngle2d(
      poseFromPoints({ LEFT_SHOULDER: [0, 0], LEFT_ELBOW: [10, 0], LEFT_WRIST: [x, y] }), S, E, W);
  expect(at(20, 0)).toBeCloseTo(180);
  expect(at(10, 10)).toBeCloseTo(90);
  expect(at(10, -10)).toBeCloseTo(90);
  expect(at(0, 0)).toBeCloseTo(0);
});

test('3D joint angle sees depth that the image does not', () => {
  const pose = poseFromPoints({ LEFT_SHOULDER: [0, 0], LEFT_ELBOW: [10, 0], LEFT_WRIST: [20, 0] });
  pose.worldX[S] = -1;
  pose.worldZ[W] = 1;
  expect(jointAngle2d(pose, S, E, W)).toBeCloseTo(180);
  expect(jointAngle3d(pose, S, E, W)).toBeCloseTo(90);
});

test('horizon angle is positive upwards, whichever way the segment points', () => {
  const at = (x: number, y: number) =>
    horizonAngle(poseFromPoints({ LEFT_SHOULDER: [50, 50], LEFT_WRIST: [x, y] }), S, W, LEVEL);
  expect(at(60, 40)).toBeCloseTo(45);
  expect(at(40, 40)).toBeCloseTo(45);
  expect(at(60, 60)).toBeCloseTo(-45);
});

test('vertical angle is measured in unmirrored camera space', () => {
  const leaning = poseFromPoints({ LEFT_SHOULDER: [50, 50], LEFT_WRIST: [60, 40] });
  expect(verticalAngle(leaning, S, W, LEVEL)).toBeCloseTo(45);
  expect(verticalAngle(leaning, S, W, { flipX: true, roll: 0 })).toBeCloseTo(-45);
});

test('phone roll is cancelled out', () => {
  // Rolling the phone clockwise by r makes "up" lean towards the screen's left (-x).
  const r = (10 * Math.PI) / 180;
  const plumb = poseFromPoints({ LEFT_SHOULDER: [0, 0], LEFT_WRIST: [-Math.sin(r), -Math.cos(r)] });
  const flat = poseFromPoints({ LEFT_SHOULDER: [0, 0], LEFT_WRIST: [Math.cos(r), -Math.sin(r)] });
  const android = rollFromGravity(-9.8 * Math.sin(r), 9.8 * Math.cos(r), false);
  const ios = rollFromGravity(9.8 * Math.sin(r), -9.8 * Math.cos(r), false);
  expect(android).toBeCloseTo(ios);
  for (const roll of [android, ios]) {
    expect(verticalAngle(plumb, S, W, { flipX: false, roll })).toBeCloseTo(0);
    expect(horizonAngle(flat, S, W, { flipX: false, roll })).toBeCloseTo(0);
  }
  // Front camera, shown mirrored: the preview matches the device's own up direction.
  const front = rollFromGravity(-9.8 * Math.sin(r), 9.8 * Math.cos(r), true);
  expect(verticalAngle(plumb, S, W, { flipX: true, roll: front })).toBeCloseTo(0);
  expect(rollFromGravity(0.1, 0.1, false)).toBe(0);
});

test('cover transform crops around the center and mirrors', () => {
  const m = coverTransform({ width: 480, height: 640 }, { width: 400, height: 800 }, false);
  const map = (t: typeof m, x: number, y: number) => [t.a * x + t.tx, t.d * y + t.ty];
  expect(map(m, 0.5, 0.5)).toEqual([200, 400]);
  expect(map(m, 0, 0)).toEqual([-100, 0]);
  const mirrored = coverTransform({ width: 480, height: 640 }, { width: 400, height: 800 }, true);
  expect(map(mirrored, 0, 0)).toEqual([500, 0]);
  const corners = affineFromUnitCorners({ x: 500, y: 0 }, { x: -100, y: 0 }, { x: 500, y: 800 });
  expect(corners).toEqual(mirrored);
  expect(isUsable(corners)).toBe(true);
  expect(isUsable(affineFromUnitCorners({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }))).toBe(false);
});

test('a physically mirrored buffer gives the same person as an unmirrored one', () => {
  const stride = 7;
  const plain = Array.from({ length: 33 * stride }, (_, i) => ((i * 37) % 101) / 101);
  // What the model reports for the mirror image: sides swapped, x and world x flipped.
  const swap = (i: number) => {
    const names = Object.keys(LM);
    const n = names[i];
    const other = n.includes('LEFT') ? n.replace('LEFT', 'RIGHT') : n.replace('RIGHT', 'LEFT');
    return LM[other];
  };
  const mirrored: number[] = [];
  for (let i = 0; i < 33; i++) {
    const o = swap(i) * stride;
    mirrored.push(1 - plain[o], plain[o + 1], plain[o + 2], plain[o + 3], -plain[o + 4], plain[o + 5], plain[o + 6]);
  }
  const frame = { width: 480, height: 854 };
  const view = { width: 400, height: 860 };
  const a = unpackLandmarks(plain, stride, false);
  const b = unpackLandmarks(mirrored, stride, true);
  // Both presented as a mirrored preview.
  const poseA = buildPose(a.image, a.visibility, a.world, coverTransform(frame, view, true));
  const poseB = buildPose(b.image, b.visibility, b.world, coverTransform(frame, view, false));
  poseA.x.forEach((x, i) => expect(poseB.x[i]).toBeCloseTo(x));
  poseA.worldX.forEach((x, i) => expect(poseB.worldX[i]).toBeCloseTo(x));
  expect(poseB.visibility).toEqual(poseA.visibility);
});
