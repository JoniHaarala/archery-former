import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  SensorType, useAnimatedReaction, useAnimatedSensor, useSharedValue, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { PosePacket } from '@/camera/usePoseFrameOutput';
import type { Affine, Point } from '@/core/affine';
import type { CompiledTemplate } from '@/core/compileTemplate';
import { framingPlacement, type SessionEvent } from '@/core/session';
import { createEngine, processFrame, type Engine, type HudSnapshot, type Scene } from './engine';

interface Options {
  template: CompiledTemplate;
  packet: SharedValue<PosePacket | null>;
  view: { width: number; height: number };
  mirrored: boolean;
  frontCamera: boolean;
  exactAlignment: SharedValue<Affine | null>;
  refreshAlignment: (corners: [Point, Point, Point]) => void;
  onEvent: (event: SessionEvent) => void;
}

/**
 * Turns pose packets into overlay scenes, HUD snapshots and events.
 * All per-frame work runs on the UI thread, in the same runtime that draws the overlay.
 */
export function useFormSession({
  template, packet, view, mirrored, frontCamera, exactAlignment, refreshAlignment, onEvent,
}: Options) {
  const scene = useSharedValue<Scene | null>(null);
  const engine = useSharedValue<Engine | null>(null);
  const { sensor: gravity } = useAnimatedSensor(SensorType.GRAVITY);
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  const outline = useMemo(
    () => framingPlacement(template.phases[0].ghost, template.torso, view, mirrored),
    [template, view, mirrored],
  );

  /** Goes back to the framing step with the next camera frame. */
  const restart = useCallback(() => {
    engine.set(null);
    scene.set(null);
  }, [engine, scene]);
  // Changing the template or camera mid-session invalidates the calibration.
  useEffect(restart, [restart, template, frontCamera]);

  useAnimatedReaction(
    () => packet.get(),
    (frame, previous) => {
      if (frame === null || frame === previous || view.width === 0) return;
      let current = engine.get();
      if (current === null) {
        current = createEngine(frame.time);
        engine.set(current);
      }
      const result = processFrame(current, frame, {
        template, outline, view, mirrored, frontCamera,
        gravity: gravity.get(),
        exact: exactAlignment.get(),
      });
      scene.set(result.scene);
      for (const event of result.events) scheduleOnRN(onEvent, event);
      if (result.hud) scheduleOnRN(setHud, result.hud);
      if (result.corners) scheduleOnRN(refreshAlignment, result.corners);
    },
    [template, view, outline, mirrored, frontCamera, refreshAlignment, onEvent],
  );

  return { scene, hud, restart };
}
