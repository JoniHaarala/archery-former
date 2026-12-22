import type { HybridObject } from 'react-native-nitro-modules';
import type { Frame } from 'react-native-vision-camera';

export type PoseModel = 'lite' | 'full';
export type PoseDelegate = 'gpu' | 'cpu';

export interface PoseLandmarkerOptions {
  model: PoseModel;
  /** Preferred delegate. Falls back to `cpu` if the GPU delegate can't be created. */
  delegate: PoseDelegate;
  minDetectionConfidence: number;
  minPresenceConfidence: number;
  minTrackingConfidence: number;
}

export interface PoseLandmarker extends HybridObject<{ ios: 'swift'; android: 'kotlin' }> {
  /** The delegate that is actually in use after any fallback. */
  readonly activeDelegate: PoseDelegate;

  /**
   * Synchronously detects the most prominent person in an upright RGB `Frame`.
   * Call it from a frame processor worklet.
   *
   * Returns `undefined` if nobody is visible, otherwise 33 landmarks as tightly
   * packed Float32s, `FLOATS_PER_LANDMARK` each:
   * `x, y, z, visibility, worldX, worldY, worldZ`.
   * `x`/`y` are normalized to the frame; world coordinates are in metres with the
   * origin between the hips.
   */
  detect(frame: Frame): ArrayBuffer | undefined;
}

export interface PoseLandmarkerFactory
  extends HybridObject<{ ios: 'swift'; android: 'kotlin' }> {
  /** Loads the model off the JS thread. */
  create(options: PoseLandmarkerOptions): Promise<PoseLandmarker>;
}
