import Ajv2020 from 'ajv/dist/2020';
import schema from '@/templates/technique-template.schema.json';
import { TEMPLATES } from '@/templates';
import { compileTemplate, findTemplateProblems } from '../compileTemplate';
import { evaluateConstraint } from '../evaluate';
import { LM } from '../landmarks';
import { Status, type TechniqueTemplate } from '../types';
import { LEVEL, poseFromPhase } from './helpers';

const validate = new Ajv2020().compile(schema);
const cases = TEMPLATES.flatMap((t) => [
  [t.id, false, t] as const,
  [t.id, true, t] as const,
]);

test.each(TEMPLATES.map((t) => [t.id, t] as const))('%s matches the JSON schema', (_, template) => {
  validate(template);
  expect(validate.errors).toBeNull();
  for (const phase of template.phases) {
    for (const p of Object.values(phase.silhouettePose)) {
      expect(Math.min(p.x, p.y)).toBeGreaterThanOrEqual(0);
      expect(Math.max(p.x, p.y)).toBeLessThanOrEqual(1);
    }
  }
});

test('template ids are unique', () => {
  expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
});

// The ghost shows the user what to copy, so copying it must score green.
test.each(cases)('%s (mirrored: %s): the ghost satisfies its own constraints', (_, mirrored, t) => {
  const compiled = compileTemplate(t, mirrored);
  const failures = compiled.phases.flatMap((phase) =>
    // In both a plain and a mirrored preview.
    [false, true].flatMap((flipX) => {
      const pose = poseFromPhase(phase, undefined, flipX);
      return phase.constraints
        .map((c) => ({
          at: `${phase.id}/${c.id}/${flipX}`,
          ...evaluateConstraint(c, pose, { flipX, roll: 0 }, 0.5),
        }))
        .filter((r) => r.status !== Status.Green);
    }),
  );
  expect(failures).toEqual([]);
});

// Otherwise a phase would complete itself the moment it starts.
test.each(cases)('%s (mirrored: %s): holding one phase never completes the next', (_, mirrored, t) => {
  const { phases } = compileTemplate(t, mirrored);
  for (let i = 1; i < phases.length; i++) {
    const held = poseFromPhase(phases[i - 1]);
    const allGreen = phases[i].constraints.every(
      (c) => evaluateConstraint(c, held, LEVEL, 0.5).status === Status.Green,
    );
    expect([phases[i].id, allGreen]).toEqual([phases[i].id, false]);
  }
});

test('mirroring swaps sides, flips the ghost and swaps lean cues', () => {
  const archery = TEMPLATES[0];
  const right = compileTemplate(archery).phases[2];
  const left = compileTemplate(archery, true).phases[2];
  expect(left.ghost.x[LM.RIGHT_WRIST]).toBeCloseTo(-right.ghost.x[LM.LEFT_WRIST]);
  const find = (p: typeof right, id: string) => p.constraints.find((c) => c.id === id)!;
  expect(find(left, 'bow_elbow').landmarks).toEqual([
    LM.RIGHT_SHOULDER, LM.RIGHT_ELBOW, LM.RIGHT_WRIST,
  ]);
  expect(find(left, 'torso_upright').cueLow).toBe(find(right, 'torso_upright').cueHigh);
  expect(find(left, 'bow_arm_height').cueLow).toBe(find(right, 'bow_arm_height').cueLow);
});

test('semantic mistakes are reported together', () => {
  const broken = JSON.parse(JSON.stringify(TEMPLATES[0])) as TechniqueTemplate;
  broken.phases[0].constraints[0].landmarks = ['MID_HIP', 'LEFT_TOE'];
  broken.phases[0].constraints[1].toleranceAmber = 1;
  broken.phases[1].constraints[1].landmarks.pop();
  delete broken.phases[2].silhouettePose.LEFT_HIP;
  const problems = findTemplateProblems(broken).join('\n');
  expect(problems).toMatch(/LEFT_TOE/);
  expect(problems).toMatch(/toleranceGreen < toleranceAmber/);
  expect(problems).toMatch(/joint_angle takes 3 landmarks/);
  expect(problems).toMatch(/MID_HIP is missing/);
  expect(() => compileTemplate(broken)).toThrow(/is invalid/);
});
