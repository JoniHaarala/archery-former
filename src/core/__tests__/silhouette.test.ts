import { TEMPLATES } from '@/templates';
import { compileTemplate } from '../compileTemplate';
import { addBody, placeGhost, type PathSink } from '../silhouette';

/** Records contours and their winding (positive area = clockwise on screen). */
function recorder() {
  const areas: number[] = [];
  let points: [number, number][] = [];
  let circles = 0;
  const path: PathSink = {
    moveTo: (x, y) => { points = [[x, y]]; },
    lineTo: (x, y) => { points.push([x, y]); },
    close: () => {
      areas.push(points.reduce((sum, [x, y], i) => {
        const [nx, ny] = points[(i + 1) % points.length];
        return sum + x * ny - nx * y;
      }, 0));
    },
    addCircle: (x, y, r) => { expect(Number.isFinite(x + y + r)).toBe(true); circles++; },
  };
  return { path, areas, count: () => circles };
}

test.each(TEMPLATES.flatMap((t) => [[t.id, false, t], [t.id, true, t]] as const))(
  '%s (mirrored: %s): all contours wind the same way, so the body has no holes',
  (_, mirrored, t) => {
    const template = compileTemplate(t, mirrored);
    for (const phase of template.phases) {
      const { path, areas, count } = recorder();
      addBody(path, placeGhost(phase.ghost, { x: 0, y: 0, scale: 100 }, mirrored), template.torso * 100, 0.5);
      expect(areas.length).toBeGreaterThan(8);
      expect(count()).toBeGreaterThan(20);
      areas.forEach((a) => expect(a).toBeGreaterThanOrEqual(0));
    }
  },
);
