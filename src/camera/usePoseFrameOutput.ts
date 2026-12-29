import { useCallback } from 'react';
import { Platform } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { FLOATS_PER_LANDMARK, type PoseLandmarker } from 'react-native-pose-landmarker';
import { CommonResolutions, useFrameOutput, type Frame } from 'react-native-vision-camera';
import type { Point } from '@/core/affine';
import { unpackLandmarks } from '@/core/pose';

/** One analysed camera frame, handed from the camera thread to the UI thread. */
export interface PosePacket {
  /** Seconds, from the camera's clock. */
  time: number;
  /** Upright frame size in pixels. */
  width: number;
  height: number;
  /** The view must still flip this frame to match the (mirrored) preview. */
  flip: boolean;
  /** Null if nobody is visible. */
  landmarks: { image: number[]; visibility: number[]; world: number[] } | null;
  /**
   * The frame's top-left, top-right and bottom-left corners in camera coordinates.
   * Android only: see `usePreviewAlignment`.
   */
  corners: [Point, Point, Point] | null;
}

const IS_ANDROID = Platform.OS === 'android';
// Android timestamps are nanoseconds, iOS timestamps are seconds.
const SECONDS_PER_TICK = IS_ANDROID ? 1e-9 : 1;

/** Runs the pose model on every camera frame, on the camera thread. */
export function usePoseFrameOutput(
  landmarker: PoseLandmarker | null,
  mirrored: boolean,
  packet: SharedValue<PosePacket | null>,
) {
  const onFrame = useCallback(
    (frame: Frame) => {
      'worklet';
      try {
        // Frames in flight while the camera reconfigures may not be upright yet.
        if (landmarker == null || frame.orientation !== 'up') return;
        const { width, height } = frame;
        const flip = frame.isMirrored;
        const buffer = landmarker.detect(frame);
        packet.set({
          time: frame.timestamp * SECONDS_PER_TICK,
          width,
          height,
          flip,
          landmarks: buffer
            ? unpackLandmarks(new Float32Array(buffer), FLOATS_PER_LANDMARK, mirrored && !flip)
            : null,
          corners: IS_ANDROID
            ? [
                frame.convertFramePointToCameraPoint({ x: 0, y: 0 }),
                frame.convertFramePointToCameraPoint({ x: width, y: 0 }),
                frame.convertFramePointToCameraPoint({ x: 0, y: height }),
              ]
            : null,
        });
      } finally {
        frame.dispose();
      }
    },
    [landmarker, mirrored, packet],
  );

  return useFrameOutput({
    // The model works on 256x256 crops, so small frames cost no accuracy. On Android they must
    // be 4:3 like CameraX's preview: with another shape the two streams are cropped separately,
    // and if a camera doesn't center that crop, the skeleton lands beside the body. iOS has one
    // resolution for the whole session, so there it also has to look good on screen.
    targetResolution: IS_ANDROID ? CommonResolutions.VGA_4_3 : CommonResolutions.HD_16_9,
    pixelFormat: 'rgb',
    // Upright pixels keep orientation handling out of the model and the overlay math.
    enablePhysicalBufferRotation: true,
    dropFramesWhileBusy: true,
    onFrame,
    onFrameDropped: ignoreDroppedFrame,
  });
}

/** Expected whenever inference is slower than the camera. */
function ignoreDroppedFrame() {}
