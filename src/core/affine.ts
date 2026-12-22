export interface Point {
  x: number;
  y: number;
}

/** x' = a*x + c*y + tx, y' = b*x + d*y + ty */
export interface Affine {
  a: number;
  b: number;
  c: number;
  d: number;
  tx: number;
  ty: number;
}

/**
 * Maps normalized upright frame coordinates (0..1) onto a view that shows the same
 * camera image center-cropped ("cover"), optionally mirrored.
 */
export function coverTransform(
  frame: { width: number; height: number },
  view: { width: number; height: number },
  mirror: boolean,
): Affine {
  'worklet';
  const scale = Math.max(view.width / frame.width, view.height / frame.height);
  const w = frame.width * scale;
  const h = frame.height * scale;
  const left = (view.width - w) / 2;
  const top = (view.height - h) / 2;
  return mirror
    ? { a: -w, b: 0, c: 0, d: h, tx: left + w, ty: top }
    : { a: w, b: 0, c: 0, d: h, tx: left, ty: top };
}

/** The affine that sends (0,0), (1,0) and (0,1) to the given points. */
export function affineFromUnitCorners(origin: Point, xCorner: Point, yCorner: Point): Affine {
  'worklet';
  return {
    a: xCorner.x - origin.x,
    b: xCorner.y - origin.y,
    c: yCorner.x - origin.x,
    d: yCorner.y - origin.y,
    tx: origin.x,
    ty: origin.y,
  };
}

/** False for a degenerate transform, e.g. one read before the preview had a layout. */
export function isUsable(m: Affine): boolean {
  'worklet';
  const determinant = m.a * m.d - m.b * m.c;
  return Number.isFinite(determinant + m.tx + m.ty) && Math.abs(determinant) > 1;
}
