import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode,
} from 'react';
import type { PoseModel } from 'react-native-pose-landmarker';

export interface Settings {
  /** Flips one-sided templates, e.g. for left-handed archers. */
  leftSided: boolean;
  audio: boolean;
  haptics: boolean;
  model: PoseModel;
}

const DEFAULTS: Settings = { leftSided: false, audio: true, haptics: true, model: 'lite' };
const STORAGE_KEY = 'settings';

interface SettingsStore {
  settings: Settings;
  update: (change: Partial<Settings>) => void;
}
const Context = createContext<SettingsStore | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((json) => setSettings({ ...DEFAULTS, ...(json ? JSON.parse(json) : null) }))
      .catch(() => setSettings(DEFAULTS));
  }, []);

  const update = useCallback(
    (change: Partial<Settings>) => setSettings((s) => ({ ...(s ?? DEFAULTS), ...change })),
    [],
  );
  useEffect(() => {
    if (settings) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings)).catch(() => {});
  }, [settings]);

  const store = useMemo(() => settings && { settings, update }, [settings, update]);
  // Loading takes a few milliseconds. Waiting avoids starting with the wrong side.
  return store && <Context.Provider value={store}>{children}</Context.Provider>;
}

export function useSettings(): SettingsStore {
  const store = useContext(Context);
  if (!store) throw new Error('useSettings needs a SettingsProvider');
  return store;
}
