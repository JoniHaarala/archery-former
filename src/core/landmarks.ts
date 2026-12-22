/** The 33 MediaPipe Pose landmarks, in model output order. */
export const LANDMARK_NAMES = [
  'NOSE',
  'LEFT_EYE_INNER', 'LEFT_EYE', 'LEFT_EYE_OUTER',
  'RIGHT_EYE_INNER', 'RIGHT_EYE', 'RIGHT_EYE_OUTER',
  'LEFT_EAR', 'RIGHT_EAR',
  'MOUTH_LEFT', 'MOUTH_RIGHT',
  'LEFT_SHOULDER', 'RIGHT_SHOULDER',
  'LEFT_ELBOW', 'RIGHT_ELBOW',
  'LEFT_WRIST', 'RIGHT_WRIST',
  'LEFT_PINKY', 'RIGHT_PINKY',
  'LEFT_INDEX', 'RIGHT_INDEX',
  'LEFT_THUMB', 'RIGHT_THUMB',
  'LEFT_HIP', 'RIGHT_HIP',
  'LEFT_KNEE', 'RIGHT_KNEE',
  'LEFT_ANKLE', 'RIGHT_ANKLE',
  'LEFT_HEEL', 'RIGHT_HEEL',
  'LEFT_FOOT_INDEX', 'RIGHT_FOOT_INDEX',
] as const;

/** Derived from the detected landmarks, and usable anywhere a landmark name is. */
export const VIRTUAL_LANDMARKS = {
  MID_SHOULDER: ['LEFT_SHOULDER', 'RIGHT_SHOULDER'],
  MID_HIP: ['LEFT_HIP', 'RIGHT_HIP'],
} as const;

export const DETECTED_COUNT = LANDMARK_NAMES.length;
export const ALL_NAMES: readonly string[] = [...LANDMARK_NAMES, ...Object.keys(VIRTUAL_LANDMARKS)];
export const POINT_COUNT = ALL_NAMES.length;

export type LandmarkIndex = Readonly<Record<string, number>>;
export const LM: LandmarkIndex = Object.fromEntries(ALL_NAMES.map((name, i) => [name, i]));

/** [virtual index, source a, source b] */
export const MIDPOINTS: readonly (readonly [number, number, number])[] = Object.entries(
  VIRTUAL_LANDMARKS,
).map(([name, [a, b]]) => [LM[name], LM[a], LM[b]] as const);

export function mirrorName(name: string): string {
  if (name.startsWith('LEFT_')) return `RIGHT_${name.slice(5)}`;
  if (name.startsWith('RIGHT_')) return `LEFT_${name.slice(6)}`;
  if (name === 'MOUTH_LEFT') return 'MOUTH_RIGHT';
  if (name === 'MOUTH_RIGHT') return 'MOUTH_LEFT';
  return name;
}

/** Index of each landmark's left/right counterpart. */
export const MIRROR_INDEX: readonly number[] = ALL_NAMES.map((name) => LM[mirrorName(name)]);

const bone = (a: string, b: string) => [LM[a], LM[b]] as const;

/** Segments drawn as the live skeleton. */
export const BONES: readonly (readonly [number, number])[] = [
  bone('NOSE', 'MID_SHOULDER'),
  bone('MID_SHOULDER', 'MID_HIP'),
  bone('LEFT_SHOULDER', 'RIGHT_SHOULDER'),
  bone('LEFT_HIP', 'RIGHT_HIP'),
  bone('LEFT_SHOULDER', 'LEFT_HIP'),
  bone('RIGHT_SHOULDER', 'RIGHT_HIP'),
  bone('LEFT_SHOULDER', 'LEFT_ELBOW'),
  bone('LEFT_ELBOW', 'LEFT_WRIST'),
  bone('RIGHT_SHOULDER', 'RIGHT_ELBOW'),
  bone('RIGHT_ELBOW', 'RIGHT_WRIST'),
  bone('LEFT_HIP', 'LEFT_KNEE'),
  bone('LEFT_KNEE', 'LEFT_ANKLE'),
  bone('RIGHT_HIP', 'RIGHT_KNEE'),
  bone('RIGHT_KNEE', 'RIGHT_ANKLE'),
  bone('LEFT_ANKLE', 'LEFT_FOOT_INDEX'),
  bone('RIGHT_ANKLE', 'RIGHT_FOOT_INDEX'),
];

/** Joints drawn as dots. */
export const JOINTS: readonly number[] = [
  'NOSE',
  'LEFT_SHOULDER', 'RIGHT_SHOULDER',
  'LEFT_ELBOW', 'RIGHT_ELBOW',
  'LEFT_WRIST', 'RIGHT_WRIST',
  'LEFT_HIP', 'RIGHT_HIP',
  'LEFT_KNEE', 'RIGHT_KNEE',
  'LEFT_ANKLE', 'RIGHT_ANKLE',
].map((name) => LM[name]);

/** The two neighbours that define a joint's angle, used by `symmetry_delta`. */
export const JOINT_NEIGHBOURS: Readonly<Record<string, readonly [string, string]>> = {
  LEFT_ELBOW: ['LEFT_SHOULDER', 'LEFT_WRIST'],
  RIGHT_ELBOW: ['RIGHT_SHOULDER', 'RIGHT_WRIST'],
  LEFT_SHOULDER: ['LEFT_HIP', 'LEFT_ELBOW'],
  RIGHT_SHOULDER: ['RIGHT_HIP', 'RIGHT_ELBOW'],
  LEFT_HIP: ['LEFT_SHOULDER', 'LEFT_KNEE'],
  RIGHT_HIP: ['RIGHT_SHOULDER', 'RIGHT_KNEE'],
  LEFT_KNEE: ['LEFT_HIP', 'LEFT_ANKLE'],
  RIGHT_KNEE: ['RIGHT_HIP', 'RIGHT_ANKLE'],
};
