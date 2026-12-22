import { useCallback, useEffect, type RefObject } from 'react';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';
import type { CameraRef } from 'react-native-vision-camera';
import { affineFromUnitCorners, type Affine, type Point } from '@/core/affine';

/**
 * Android may crop the preview and the analysed frames differently, so there the exact
 * frame-to-view mapping comes from CameraX, through camera coordinates.
 *
 * iOS crops both the same way and `coverTransform` is already exact. (VisionCamera's
 * conversion is also not usable there: it yields upright points, while the preview layer
 * expects sensor-oriented ones.)
 *
 * Returns the mapping (null until known) and a function to refresh it from fresh corners.
 */
export function usePreviewAlignment(
  camera: RefObject<CameraRef | null>,
  resetKey: string,
): { exact: SharedValue<Affine | null>; refresh: (corners: [Point, Point, Point]) => void } {
  const exact = useSharedValue<Affine | null>(null);

  useEffect(() => {
    exact.set(null);
  }, [exact, resetKey]);

  const refresh = useCallback(
    (corners: [Point, Point, Point]) => {
      try {
        const [origin, x, y] = corners.map((c) =>
          camera.current!.convertCameraPointToViewPoint(c),
        );
        exact.set(affineFromUnitCorners(origin, x, y));
      } catch {
        // The preview isn't laid out yet. The next refresh will get it.
      }
    },
    [camera, exact],
  );

  return { exact, refresh };
}
