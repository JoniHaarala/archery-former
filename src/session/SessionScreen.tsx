import { useKeepAwake } from 'expo-keep-awake';
import { useIsFocused } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, useCameraDevice, type CameraRef } from 'react-native-vision-camera';
import { usePoseFrameOutput, type PosePacket } from '@/camera/usePoseFrameOutput';
import { usePoseLandmarker } from '@/camera/usePoseLandmarker';
import { usePreviewAlignment } from '@/camera/usePreviewAlignment';
import { useAppActive } from '@/camera/useAppActive';
import { compileTemplate } from '@/core/compileTemplate';
import type { TechniqueTemplate } from '@/core/types';
import { useFeedback } from '@/feedback/useFeedback';
import { Pill } from '@/hud/Pill';
import { SessionHud } from '@/hud/SessionHud';
import { PoseOverlay } from '@/overlay/PoseOverlay';
import { useSettings } from '@/settings/SettingsContext';
import { colors } from '@/theme';
import { useFormSession } from './useFormSession';

// Devices without 60 FPS at this resolution fall back to their closest rate.
const CONSTRAINTS = [{ fps: 60 }];

export function SessionScreen({ template, onClose }: { template: TechniqueTemplate; onClose: () => void }) {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const isAppActive = useAppActive();
  const isFocused = useIsFocused();
  const { settings, update } = useSettings();
  const [position, setPosition] = useState<'front' | 'back'>('front');
  const [mirrored, setMirrored] = useState(true);
  const [view, setView] = useState({ width: 0, height: 0 });
  const [cameraError, setCameraError] = useState<string | null>(null);
  const camera = useRef<CameraRef>(null);

  const device = useCameraDevice(position);
  const { landmarker, error: modelError } = usePoseLandmarker(settings.model);
  const compiled = useMemo(
    () => compileTemplate(template, settings.leftSided),
    [template, settings.leftSided],
  );

  const packet = useSharedValue<PosePacket | null>(null);
  const frameOutput = usePoseFrameOutput(landmarker, mirrored, packet);
  const outputs = useMemo(() => [frameOutput], [frameOutput]);
  const alignment = usePreviewAlignment(
    camera, `${position}/${mirrored}/${view.width}x${view.height}`,
  );
  const onEvent = useFeedback(settings);
  const { scene, hud, restart } = useFormSession({
    template: compiled,
    packet,
    view,
    mirrored,
    frontCamera: position === 'front',
    exactAlignment: alignment.exact,
    refreshAlignment: alignment.refresh,
    onEvent,
  });

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setView({ width, height });
  }, []);
  const switchCamera = () => {
    const next = position === 'front' ? 'back' : 'front';
    setPosition(next);
    // People expect a mirror from the front camera and a window from the back one.
    setMirrored(next === 'front');
  };

  const error = cameraError ?? modelError;
  return (
    <View style={styles.screen}>
      <View style={StyleSheet.absoluteFill} onLayout={onLayout}>
        {device && (
          <Camera
            ref={camera}
            style={StyleSheet.absoluteFill}
            device={device}
            isActive={isAppActive && isFocused}
            outputs={outputs}
            constraints={CONSTRAINTS}
            resizeMode="cover"
            mirrorMode={mirrored ? 'on' : 'off'}
            // The UI is locked to portrait, so frames must be too.
            orientationSource="interface"
            // iOS otherwise mutes haptics while the camera runs.
            allowHapticsAndSystemSoundsPlayback
            onStarted={() => setCameraError(null)}
            onError={(e) => setCameraError(e.message)}
          />
        )}
        <PoseOverlay scene={scene} minVisibility={compiled.minVisibility} />
      </View>

      <View
        style={[styles.chrome, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}
        pointerEvents="box-none"
      >
        <View style={styles.controls}>
          <Pill label="Close" onPress={onClose} />
          <Pill label="Restart" onPress={restart} />
          <Pill label="Flip camera" onPress={switchCamera} />
          <Pill label="Mirror" selected={mirrored} onPress={() => setMirrored(!mirrored)} />
          <Pill label="Voice" selected={settings.audio} onPress={() => update({ audio: !settings.audio })} />
          <Pill label="Haptics" selected={settings.haptics} onPress={() => update({ haptics: !settings.haptics })} />
        </View>
        {error || !device ? (
          <Text style={styles.error}>
            {error ?? `This device has no ${position} camera.`}
          </Text>
        ) : (
          <SessionHud template={compiled} hud={hud} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  chrome: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 12 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  error: { color: colors.text, backgroundColor: colors.scrim, padding: 16, borderRadius: 16, fontSize: 16 },
});
