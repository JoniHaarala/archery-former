/**
 * One Euro Filter (Casiez et al., CHI 2012): heavy smoothing while still, light
 * smoothing while moving, so jitter disappears without visible lag.
 *
 * Filters many channels at once. State is a plain object so it can live in a shared value.
 */
export interface OneEuroConfig {
  /** Hz. Lower = steadier when still. */
  minCutoff: number;
  /** Cutoff increase per unit/s of speed. Higher = less lag when moving. */
  beta: number;
  /** Hz. Smoothing of the speed estimate. */
  derivativeCutoff: number;
}

export interface OneEuroState {
  /** Seconds. Negative means "no sample yet". */
  time: number;
  value: number[];
  speed: number[];
}

/** Tuned for coordinates normalized to the frame (0..1). */
export const IMAGE_FILTER: OneEuroConfig = { minCutoff: 2, beta: 15, derivativeCutoff: 1.5 };
/** Tuned for world landmarks in metres. */
export const WORLD_FILTER: OneEuroConfig = { minCutoff: 2, beta: 5, derivativeCutoff: 1.5 };

/** After a gap this long the old value is meaningless, so start fresh. */
const RESET_AFTER_S = 0.5;

export function createOneEuro(): OneEuroState {
  'worklet';
  return { time: -1, value: [], speed: [] };
}

function smoothing(cutoff: number, dt: number): number {
  'worklet';
  const r = 2 * Math.PI * cutoff * dt;
  return r / (r + 1);
}

/** Filters `samples` in place. `time` is in seconds. */
export function filterOneEuro(
  state: OneEuroState,
  samples: number[],
  time: number,
  config: OneEuroConfig,
): void {
  'worklet';
  const dt = time - state.time;
  if (state.time < 0 || dt > RESET_AFTER_S || state.value.length !== samples.length) {
    state.time = time;
    state.value = samples.slice();
    state.speed = samples.map(() => 0);
    return;
  }
  if (dt <= 0) {
    for (let i = 0; i < samples.length; i++) samples[i] = state.value[i];
    return;
  }
  const speedAlpha = smoothing(config.derivativeCutoff, dt);
  for (let i = 0; i < samples.length; i++) {
    const previous = state.value[i];
    const speed = state.speed[i] + speedAlpha * ((samples[i] - previous) / dt - state.speed[i]);
    const alpha = smoothing(config.minCutoff + config.beta * Math.abs(speed), dt);
    const value = previous + alpha * (samples[i] - previous);
    state.speed[i] = speed;
    state.value[i] = value;
    samples[i] = value;
  }
  state.time = time;
}
