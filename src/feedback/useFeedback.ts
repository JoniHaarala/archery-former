import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef } from 'react';
import type { SessionEvent } from '@/core/session';

/** Minimum time between spoken corrections, so faults don't talk over each other. */
const FAULT_SPEECH_GAP_MS = 2500;

export function useFeedback({ audio, haptics }: { audio: boolean; haptics: boolean }) {
  const lastFault = useRef(0);

  useEffect(() => {
    if (!audio) Speech.stop();
  }, [audio]);
  useEffect(() => () => void Speech.stop(), []);

  return useCallback(
    (event: SessionEvent) => {
      if (haptics) vibrate(event.type);
      if (!audio) return;
      const now = Date.now();
      if (event.type === 'fault') {
        if (now - lastFault.current < FAULT_SPEECH_GAP_MS) return;
        lastFault.current = now;
      }
      Speech.stop();
      Speech.speak(spokenText(event), { language: 'en-US', rate: 1.05 });
    },
    [audio, haptics],
  );
}

function spokenText({ type, label }: SessionEvent): string {
  switch (type) {
    case 'calibrated':
      return `Ready. ${label}`;
    case 'rep':
      return `Rep complete. ${label}`;
    case 'lost':
      return 'Step back into the outline';
    case 'phase':
    case 'fault':
      return label;
  }
}

function vibrate(type: SessionEvent['type']): void {
  const { Success, Warning, Error } = Haptics.NotificationFeedbackType;
  const effect =
    type === 'phase'
      ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
      : Haptics.notificationAsync(
          type === 'fault' ? Error : type === 'lost' ? Warning : Success,
        );
  // Not every device has a vibration motor.
  effect.catch(() => {});
}
