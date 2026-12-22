import { NitroModules } from 'react-native-nitro-modules';
import type {
  PoseLandmarker,
  PoseLandmarkerFactory,
  PoseLandmarkerOptions,
} from './specs/PoseLandmarker.nitro';

export type {
  PoseDelegate,
  PoseLandmarker,
  PoseLandmarkerOptions,
  PoseModel,
} from './specs/PoseLandmarker.nitro';

/** Must match `FLOATS_PER_LANDMARK` in the Kotlin and Swift implementations. */
export const FLOATS_PER_LANDMARK = 7;

let factory: PoseLandmarkerFactory | undefined;

/** Rejects, rather than throws, when the native module is missing. */
export async function createPoseLandmarker(options: PoseLandmarkerOptions): Promise<PoseLandmarker> {
  factory ??= NitroModules.createHybridObject<PoseLandmarkerFactory>('PoseLandmarkerFactory');
  return factory.create(options);
}
