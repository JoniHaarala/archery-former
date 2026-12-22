import { createOneEuro, filterOneEuro, IMAGE_FILTER } from '../oneEuro';

const FPS = 30;

function run(signal: (t: number) => number, seconds: number): number[] {
  const state = createOneEuro();
  return Array.from({ length: seconds * FPS }, (_, i) => {
    const sample = [signal(i / FPS)];
    filterOneEuro(state, sample, i / FPS, IMAGE_FILTER);
    return sample[0];
  });
}

/** Deterministic noise in -1..1. */
function noise(t: number): number {
  const s = Math.sin(t * 12345.678) * 43758.5453;
  return 2 * (s - Math.floor(s)) - 1;
}
const spread = (v: number[]) => {
  const mean = v.reduce((a, b) => a + b) / v.length;
  return Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
};

test('removes most jitter from a still landmark', () => {
  const raw = Array.from({ length: 150 }, (_, i) => noise(i / FPS) * 0.004);
  const filtered = run((t) => 0.5 + noise(t) * 0.004, 5).slice(30);
  expect(spread(filtered)).toBeLessThan(spread(raw) * 0.5);
});

test('lags a moving limb by less than two frames', () => {
  const speed = 0.8; // frame widths per second, a brisk draw
  const filtered = run((t) => t * speed, 1);
  const last = filtered.length - 1;
  const lagSeconds = (last / FPS) * 1 - filtered[last] / speed;
  expect(lagSeconds).toBeLessThan(2 / FPS);
});

test('restarts after a gap and ignores repeated timestamps', () => {
  const state = createOneEuro();
  const at = (value: number, time: number) => {
    const s = [value];
    filterOneEuro(state, s, time, IMAGE_FILTER);
    return s[0];
  };
  at(0, 0);
  expect(at(1, 0)).toBe(0);
  expect(at(1, 5)).toBe(1);
});
