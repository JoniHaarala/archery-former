import type { PosePacket } from '@/camera/usePoseFrameOutput';
import { compileTemplate } from '@/core/compileTemplate';
import { framingPlacement } from '@/core/session';
import { placeGhost } from '@/core/silhouette';
import { Status } from '@/core/types';
import { TEMPLATES } from '@/templates';
import { createEngine, processFrame, type HudSnapshot } from '../engine';

const VIEW = { width: 400, height: 860 };
const FRAME = { width: 480, height: 854 };
const FPS = 30;

/** Plays a perfect rep through the whole pipeline, from model output to overlay and HUD. */
function play(templateIndex: number, options: { mirrored: boolean; flip: boolean; left: boolean; noise: number }) {
  const { mirrored, flip, left, noise } = options;
  const template = compileTemplate(TEMPLATES[templateIndex], left);
  const outline = framingPlacement(template.phases[0].ghost, template.torso, VIEW, mirrored);
  const context = {
    template, outline, view: VIEW, mirrored, frontCamera: mirrored,
    gravity: { x: 0, y: 9.8 }, exact: null,
  };
  const scale = Math.max(VIEW.width / FRAME.width, VIEW.height / FRAME.height);
  const w = FRAME.width * scale;
  const h = FRAME.height * scale;

  const engine = createEngine(0);
  const events: string[] = [];
  const huds: HudSnapshot[] = [];
  let frameCount = 0;
  let seed = 1;
  const jitter = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647 - 0.5) * 2 * noise;
  };
  let last;
  const hold = (phase: number, ms: number) => {
    const { ghost } = template.phases[phase];
    const body = placeGhost(ghost, outline, mirrored);
    for (let t = 0; t < ms; t += 1000 / FPS) {
      const image: number[] = [];
      const world: number[] = [];
      for (let i = 0; i < 33; i++) {
        const x = (body.x[i] - (VIEW.width - w) / 2) / w;
        image.push((flip ? 1 - x : x) + jitter(), (body.y[i] - (VIEW.height - h) / 2) / h + jitter());
        world.push(ghost.x[i] * 0.5 + jitter(), ghost.y[i] * 0.5 + jitter(), 0);
      }
      const packet: PosePacket = {
        ...FRAME, time: frameCount++ / FPS, flip, corners: null,
        landmarks: { image, world, visibility: ghost.visibility.slice(0, 33) },
      };
      last = processFrame(engine, packet, context);
      events.push(...last.events.map((e) => e.type));
      if (last.hud) huds.push(last.hud);
    }
    return last!;
  };
  return { template, engine, events, huds, hold };
}

const variants = TEMPLATES.flatMap((t, i) => [
  [t.id, i, { mirrored: false, flip: false, left: false, noise: 0.002 }] as const,
  // Android selfie camera: the view flips the frame.
  [t.id, i, { mirrored: true, flip: true, left: false, noise: 0.002 }] as const,
  // iOS selfie camera: the frame arrives already mirrored.
  [t.id, i, { mirrored: true, flip: false, left: true, noise: 0.002 }] as const,
]);

test.each(variants)('%s #%s %j: a clean rep with a jittery detector', (_, index, options) => {
  const { template, events, huds, hold } = play(index, options);
  hold(0, 1300);
  template.phases.forEach((phase, i) => hold(i, phase.holdMs + 900));
  expect(events.filter((e) => e === 'fault')).toEqual([]);
  expect(events).toContain('calibrated');
  expect(events).toContain('rep');
  const seconds = (1300 + template.phases.reduce((sum, p) => sum + p.holdMs + 900, 0)) / 1000;
  // About ten HUD updates per second, however fast the camera is.
  expect(huds.length).toBeLessThan(seconds * 10 + events.length + 1);
  expect(huds.at(-1)!.fps).toBe(FPS);
});

test('the overlay draws the body where the detector saw it', () => {
  const { hold, engine } = play(0, { mirrored: true, flip: true, left: false, noise: 0 });
  const { scene } = hold(0, 1300);
  expect(engine.session.stage).toBe('active');
  scene.ghost.visibility.forEach((v, i) => {
    if (v === 0) return;
    expect(scene.body!.x[i]).toBeCloseTo(scene.ghost.x[i], 3);
    expect(scene.body!.y[i]).toBeCloseTo(scene.ghost.y[i], 3);
  });
  expect(scene.correction).toBeNull();
  expect(scene.bones).not.toContain(Status.Red);
});
