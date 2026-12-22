import { ALL_NAMES, BONES, JOINT_NEIGHBOURS, LM, mirrorName, VIRTUAL_LANDMARKS } from './landmarks';
import type { ConstraintTemplate, MetricType, TechniqueTemplate } from './types';

export const DEFAULT_FAULT_AFTER_MS = 600;

/** A constraint with every name resolved to an index, cheap to evaluate each frame. */
export interface CompiledConstraint {
  id: string;
  label: string;
  metricType: MetricType;
  use3d: boolean;
  landmarks: number[];
  /** For a two-landmark `symmetry_delta`: neighbours of each joint, [a0, a1, b0, b1]. */
  neighbours: number[];
  /** Landmarks that must be visible for the measurement to count. */
  required: number[];
  target: number;
  green: number;
  amber: number;
  cueLow: string;
  cueHigh: string;
  /** What to color: indices into BONES, and landmark indices. */
  bones: number[];
  joints: number[];
  /** The landmark the correction arrow starts from. */
  focus: number;
}

/** Reference body, relative to the anchor landmark, in units of the scale reference pair. */
export interface GhostPose {
  x: number[];
  y: number[];
  visibility: number[];
}

export interface CompiledPhase {
  id: string;
  label: string;
  holdMs: number;
  faultAfterMs: number;
  constraints: CompiledConstraint[];
  ghost: GhostPose;
}

export interface CompiledTemplate {
  id: string;
  name: string;
  anchor: number;
  scalePair: [number, number];
  minVisibility: number;
  /** Landmarks that must be in frame before a session can start. */
  required: number[];
  /** Shoulder-to-hip length in units of the scale reference pair. Sizes the limbs. */
  torso: number;
  phases: CompiledPhase[];
}

export class TemplateError extends Error {
  constructor(id: string, problems: string[]) {
    super(`Template "${id}" is invalid:\n- ${problems.join('\n- ')}`);
    this.name = 'TemplateError';
  }
}

const LANDMARK_COUNTS: Record<MetricType, readonly number[]> = {
  joint_angle: [3],
  segment_horizon_angle: [2],
  segment_vertical_angle: [2],
  symmetry_delta: [2, 3],
};

/** Rules JSON Schema can't express. Structure is checked against the schema in tests. */
export function findTemplateProblems(template: TechniqueTemplate): string[] {
  const problems: string[] = [];
  const checkName = (name: string, where: string) => {
    if (!(name in LM)) problems.push(`${where}: unknown landmark "${name}"`);
  };
  const { anchorLandmark, scaleReferencePair } = template.calibration;
  checkName(anchorLandmark, 'calibration.anchorLandmark');
  scaleReferencePair.forEach((name) => checkName(name, 'calibration.scaleReferencePair'));
  if (template.phases.length === 0) problems.push('phases: at least one phase is required');

  for (const phase of template.phases) {
    const at = `phase "${phase.phaseId}"`;
    Object.keys(phase.silhouettePose).forEach((name) => checkName(name, `${at} silhouettePose`));
    const pose = resolvePose(phase.silhouettePose);
    const needed = new Set([
      anchorLandmark, ...scaleReferencePair, 'MID_SHOULDER', 'MID_HIP',
    ]);
    for (const name of needed) {
      if (!pose[name]) problems.push(`${at} silhouettePose: ${name} is missing`);
    }
    const [a, b] = scaleReferencePair.map((name) => pose[name]);
    if (a && b && Math.hypot(a.x - b.x, a.y - b.y) < 1e-3) {
      problems.push(`${at} silhouettePose: the scale reference pair has no length`);
    }
    const ids = new Set<string>();
    for (const c of phase.constraints) {
      const where = `${at} constraint "${c.id}"`;
      if (ids.has(c.id)) problems.push(`${where}: duplicate id`);
      ids.add(c.id);
      c.landmarks.forEach((name) => checkName(name, where));
      if (!LANDMARK_COUNTS[c.metricType].includes(c.landmarks.length)) {
        problems.push(
          `${where}: ${c.metricType} takes ${LANDMARK_COUNTS[c.metricType].join(' or ')} landmarks`,
        );
      }
      if (c.metricType === 'symmetry_delta' && c.landmarks.length === 2) {
        for (const name of c.landmarks) {
          if (!JOINT_NEIGHBOURS[name]) problems.push(`${where}: ${name} has no joint angle`);
        }
      }
      if (c.toleranceGreen <= 0 || c.toleranceAmber <= c.toleranceGreen) {
        problems.push(`${where}: needs 0 < toleranceGreen < toleranceAmber`);
      }
    }
  }
  return problems;
}

/**
 * Resolves a template for the render/evaluation loop.
 * `mirrored` flips a template authored for one side (e.g. a right-handed archer) to the other.
 */
export function compileTemplate(template: TechniqueTemplate, mirrored = false): CompiledTemplate {
  const problems = findTemplateProblems(template);
  if (problems.length > 0) throw new TemplateError(template.id, problems);

  const index = (name: string) => LM[mirrored ? mirrorName(name) : name];
  const { calibration } = template;
  const pairNames = calibration.scaleReferencePair;

  const phases = template.phases.map((phase): CompiledPhase => {
    const pose = resolvePose(phase.silhouettePose);
    const anchor = pose[calibration.anchorLandmark];
    const [a, b] = pairNames.map((name) => pose[name]);
    const scale = Math.hypot(a.x - b.x, a.y - b.y);
    const ghost: GhostPose = {
      x: ALL_NAMES.map(() => 0),
      y: ALL_NAMES.map(() => 0),
      visibility: ALL_NAMES.map(() => 0),
    };
    for (const [name, p] of Object.entries(pose)) {
      const i = index(name);
      ghost.x[i] = ((p.x - anchor.x) / scale) * (mirrored ? -1 : 1);
      ghost.y[i] = (p.y - anchor.y) / scale;
      ghost.visibility[i] = 1;
    }
    return {
      id: phase.phaseId,
      label: phase.label,
      holdMs: phase.holdDurationMs,
      faultAfterMs: phase.faultAfterMs ?? DEFAULT_FAULT_AFTER_MS,
      constraints: phase.constraints.map((c) => compileConstraint(c, index, mirrored)),
      ghost,
    };
  });

  const scalePair: [number, number] = [index(pairNames[0]), index(pairNames[1])];
  const anchor = index(calibration.anchorLandmark);
  const required = new Set([anchor, ...scalePair]);
  phases.forEach((p) => p.constraints.forEach((c) => c.required.forEach((i) => required.add(i))));
  const first = phases[0].ghost;

  return {
    id: template.id,
    name: template.name,
    anchor,
    scalePair,
    minVisibility: calibration.minVisibilityScore,
    required: [...required],
    torso: Math.hypot(
      first.x[LM.MID_SHOULDER] - first.x[LM.MID_HIP],
      first.y[LM.MID_SHOULDER] - first.y[LM.MID_HIP],
    ),
    phases,
  };
}

function compileConstraint(
  c: ConstraintTemplate,
  index: (name: string) => number,
  mirrored: boolean,
): CompiledConstraint {
  const landmarks = c.landmarks.map(index);
  const isJointPair = c.metricType === 'symmetry_delta' && landmarks.length === 2;
  const neighbours = isJointPair
    ? c.landmarks.flatMap((name) => JOINT_NEIGHBOURS[name].map(index))
    : [];
  // A lean to the camera's right becomes a lean to the left when the template is flipped.
  const flipSign = mirrored && c.metricType === 'segment_vertical_angle';

  const segments: [number, number][] = isJointPair
    ? [
        [neighbours[0], landmarks[0]], [landmarks[0], neighbours[1]],
        [neighbours[2], landmarks[1]], [landmarks[1], neighbours[3]],
      ]
    : landmarks.slice(1).map((b, i) => [landmarks[i], b]);

  return {
    id: c.id,
    label: c.id.replace(/[_-]+/g, ' '),
    metricType: c.metricType,
    use3d: c.space === '3d',
    landmarks,
    neighbours,
    required: [...landmarks, ...neighbours],
    target: flipSign ? -c.targetDegrees : c.targetDegrees,
    green: c.toleranceGreen,
    amber: c.toleranceAmber,
    cueLow: flipSign ? c.cueHigh : c.cueLow,
    cueHigh: flipSign ? c.cueLow : c.cueHigh,
    bones: segments.flatMap(([a, b]) => bonesBetween(a, b)),
    joints: c.metricType === 'joint_angle' ? [landmarks[1]] : landmarks,
    focus: c.metricType === 'joint_angle' ? landmarks[1] : landmarks[landmarks.length - 1],
  };
}

/** The bone joining two landmarks, or the two bones of a limb, e.g. shoulder to wrist. */
function bonesBetween(a: number, b: number): number[] {
  const boneTo = (p: number, q: number) =>
    BONES.findIndex(([s, t]) => (s === p && t === q) || (s === q && t === p));
  const direct = boneTo(a, b);
  if (direct >= 0) return [direct];
  for (const middle of Object.keys(JOINT_NEIGHBOURS)) {
    const [p, q] = JOINT_NEIGHBOURS[middle].map((name) => LM[name]);
    if ((p === a && q === b) || (p === b && q === a)) {
      return [boneTo(a, LM[middle]), boneTo(LM[middle], b)];
    }
  }
  return [];
}

/** Adds virtual landmarks whose sources are present. */
function resolvePose(pose: Record<string, { x: number; y: number }>) {
  const resolved: Record<string, { x: number; y: number }> = { ...pose };
  for (const [name, [a, b]] of Object.entries(VIRTUAL_LANDMARKS)) {
    if (!resolved[name] && pose[a] && pose[b]) {
      resolved[name] = { x: (pose[a].x + pose[b].x) / 2, y: (pose[a].y + pose[b].y) / 2 };
    }
  }
  return resolved;
}
