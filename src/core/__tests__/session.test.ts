import { TEMPLATES } from '@/templates';
import { compileTemplate } from '../compileTemplate';
import { alignmentPercent, colorBody, evaluateConstraint } from '../evaluate';
import { BONES, LM } from '../landmarks';
import {
  createSession, FRAMING_HOLD_MS, framingPlacement, LOST_RESET_MS, stepSession, type SessionEvent,
} from '../session';
import { Status, type Pose } from '../types';
import { LEVEL, poseFromPhase, rotateLandmark, VIEW } from './helpers';

const DT = 1000 / 30;

function start(templateIndex = 0, mirrored = false) {
  const template = compileTemplate(TEMPLATES[templateIndex], mirrored);
  const outline = framingPlacement(template.phases[0].ghost, template.torso, VIEW, false);
  const state = createSession();
  const log: SessionEvent[] = [];
  const hold = (pose: Pose | null, ms: number) => {
    for (let t = 0; t < ms; t += DT) {
      log.push(...stepSession(state, template, pose, LEVEL, outline, VIEW, DT));
    }
  };
  const phasePose = (i: number) => poseFromPhase(template.phases[i], outline);
  const calibrate = () => hold(phasePose(0), FRAMING_HOLD_MS + DT);
  return { template, outline, state, log, hold, phasePose, calibrate };
}

test.each(TEMPLATES.map((t, i) => [t.id, i] as const))('%s: outline fits the view', (_, i) => {
  const { phasePose } = start(i);
  const pose = phasePose(0);
  pose.x.forEach((x, k) => {
    if (!pose.visibility[k]) return;
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(VIEW.width);
    expect(pose.y[k]).toBeGreaterThan(0);
    expect(pose.y[k]).toBeLessThan(VIEW.height);
  });
});

test('framing guides the user into the outline', () => {
  const { template, outline, state, hold } = start();
  const at = (change: Partial<typeof outline>) => {
    hold(poseFromPhase(template.phases[0], { ...outline, ...change }), DT);
    return state.hint;
  };
  hold(null, DT);
  expect(state.hint).toBe('step_into_view');
  expect(at({ scale: outline.scale * 1.5 })).toBe('move_back');
  expect(at({ scale: outline.scale * 0.6 })).toBe('move_closer');
  expect(at({ y: outline.y + outline.scale * 0.6 })).toBe('line_up');
  expect(at({})).toBe('hold_still');
  expect(state.stage).toBe('framing');
  hold(poseFromPhase(template.phases[0], outline), FRAMING_HOLD_MS);
  expect(state.stage).toBe('active');
});

test.each(TEMPLATES.flatMap((t, i) => [[t.id, i, false], [t.id, i, true]] as const))(
  '%s #%s (mirrored: %s): performing every phase completes a clean rep',
  (_, i, mirrored) => {
    const s = start(i, mirrored);
    s.calibrate();
    s.template.phases.forEach((phase, p) => s.hold(s.phasePose(p), phase.holdMs + 2 * DT));
    expect(s.log.map((e) => e.type)).toEqual([
      'calibrated', ...s.template.phases.slice(1).map(() => 'phase'), 'rep',
    ]);
    expect(s.state.reps).toBe(1);
    expect(s.state.faults).toBe(0);
  },
);

function atAnchor() {
  const s = start();
  s.calibrate();
  s.hold(s.phasePose(0), s.template.phases[0].holdMs + DT);
  s.hold(s.phasePose(1), s.template.phases[1].holdMs + DT);
  expect(s.state.phase).toBe(2);
  s.log.length = 0;
  return s;
}

/** Drops the whole bow arm by `degrees` about the shoulder. */
function dropBowArm(pose: Pose, degrees: number) {
  rotateLandmark(pose, 'LEFT_ELBOW', 'LEFT_SHOULDER', -degrees);
  rotateLandmark(pose, 'LEFT_WRIST', 'LEFT_SHOULDER', -degrees);
  return pose;
}

test('amber pauses the hold, red restarts it and then faults once', () => {
  const s = atAnchor();
  s.hold(s.phasePose(2), 1000);
  const held = s.state.holdMs;
  expect(held).toBeGreaterThan(900);

  s.hold(dropBowArm(s.phasePose(2), 6), 500);
  expect(s.state.holdMs).toBe(held);
  expect(s.template.phases[2].constraints[s.state.cue].id).toBe('bow_arm_height');
  expect(s.log).toEqual([]);

  s.hold(dropBowArm(s.phasePose(2), 20), 2000);
  expect(s.state.holdMs).toBe(0);
  expect(s.log).toEqual([{ type: 'fault', label: 'Raise your bow arm' }]);
  expect(s.state.faults).toBe(1);
});

test('being red while still moving into position is not a fault', () => {
  const s = atAnchor();
  s.hold(dropBowArm(s.phasePose(2), 40), 3000);
  expect(s.log).toEqual([]);
});

test('losing a joint pauses, losing the body returns to framing', () => {
  const s = atAnchor();
  s.hold(s.phasePose(2), 500);
  const held = s.state.holdMs;
  const hidden = s.phasePose(2);
  hidden.visibility[LM.LEFT_WRIST] = 0.1;
  s.hold(hidden, 500);
  expect(s.state.holdMs).toBe(held);
  s.hold(null, LOST_RESET_MS - 200);
  expect(s.state.stage).toBe('active');
  s.hold(null, 400);
  expect(s.state.stage).toBe('framing');
  expect(s.log.at(-1)?.type).toBe('lost');
});

test('the ghost follows the user smoothly', () => {
  const s = atAnchor();
  const before = s.state.ghost.x;
  const moved = poseFromPhase(s.template.phases[2], { ...s.outline, x: s.outline.x + 40 });
  s.hold(moved, DT);
  expect(s.state.ghost.x - before).toBeLessThan(10);
  s.hold(moved, 1200);
  expect(s.state.ghost.x - before).toBeCloseTo(40, 0);
});

test('body colors take the worst status and stay neutral where unjudged', () => {
  const s = atAnchor();
  const { constraints } = s.template.phases[2];
  const results = constraints.map((c) =>
    evaluateConstraint(c, dropBowArm(s.phasePose(2), 20), LEVEL, 0.5));
  const { bones, joints } = colorBody(constraints, results);
  const bone = (a: string, b: string) =>
    bones[BONES.findIndex(([p, q]) => p === LM[a] && q === LM[b])];
  expect(joints[LM.LEFT_WRIST]).toBe(Status.Red);
  expect(joints[LM.LEFT_ELBOW]).toBe(Status.Green);
  // The shoulder-to-wrist line has no bone of its own, so the whole arm shows it.
  expect(bone('LEFT_SHOULDER', 'LEFT_ELBOW')).toBe(Status.Red);
  expect(bone('LEFT_ELBOW', 'LEFT_WRIST')).toBe(Status.Red);
  expect(bone('MID_SHOULDER', 'MID_HIP')).toBe(Status.Green);
  expect(bone('LEFT_HIP', 'LEFT_KNEE')).toBe(Status.Unknown);
  expect(alignmentPercent(results)).toBeLessThan(100);
  expect(alignmentPercent([])).toBe(-1);
});
