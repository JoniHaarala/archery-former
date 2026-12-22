export type CameraViewAngle = 'front' | 'side' | 'three_quarter' | 'rear';
export type MetricType =
  | 'joint_angle'
  | 'segment_horizon_angle'
  | 'segment_vertical_angle'
  | 'symmetry_delta';

/** TypeScript mirror of `templates/technique-template.schema.json`. */
export interface TechniqueTemplate {
  id: string;
  name: string;
  sport: string;
  cameraView: CameraViewAngle;
  calibration: {
    anchorLandmark: string;
    scaleReferencePair: string[];
    minVisibilityScore: number;
  };
  phases: PhaseTemplate[];
}

export interface PhaseTemplate {
  phaseId: string;
  label: string;
  holdDurationMs: number;
  /** Optional: how long a constraint must stay red before it counts as a fault. */
  faultAfterMs?: number;
  constraints: ConstraintTemplate[];
  silhouettePose: Record<string, { x: number; y: number }>;
}

export interface ConstraintTemplate {
  id: string;
  metricType: MetricType;
  landmarks: string[];
  /** Optional, `joint_angle` only: measure on 3D world landmarks. Defaults to '2d'. */
  space?: '2d' | '3d';
  targetDegrees: number;
  toleranceGreen: number;
  toleranceAmber: number;
  cueLow: string;
  cueHigh: string;
}

/** Ordered by severity, so the worst of several statuses is the maximum. */
export const Status = { Unknown: 0, Green: 1, Amber: 2, Red: 3 } as const;
// eslint-disable-next-line @typescript-eslint/no-redeclare -- enum-like value and type
export type Status = (typeof Status)[keyof typeof Status];

/** Structure of arrays, indexed by landmark. Includes virtual landmarks. */
export interface Pose {
  x: number[];
  y: number[];
  visibility: number[];
  worldX: number[];
  worldY: number[];
  worldZ: number[];
}
