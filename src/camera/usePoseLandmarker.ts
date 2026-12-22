import { useEffect, useState } from 'react';
import { createPoseLandmarker, type PoseLandmarker, type PoseModel } from 'react-native-pose-landmarker';

/** Loads the pose model, and releases it when it changes or the screen closes. */
export function usePoseLandmarker(model: PoseModel): {
  landmarker: PoseLandmarker | null;
  error: string | null;
} {
  const [landmarker, setLandmarker] = useState<PoseLandmarker | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loaded: PoseLandmarker | null = null;
    createPoseLandmarker({
      model,
      delegate: 'gpu',
      minDetectionConfidence: 0.5,
      minPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    }).then(
      (result) => {
        if (cancelled) return result.dispose();
        loaded = result;
        setError(null);
        setLandmarker(result);
      },
      (e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      },
    );
    return () => {
      cancelled = true;
      setLandmarker(null);
      loaded?.dispose();
    };
  }, [model]);

  return { landmarker, error };
}
