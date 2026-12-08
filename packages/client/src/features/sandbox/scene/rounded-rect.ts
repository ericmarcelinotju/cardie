import { Shape, ShapeGeometry, type BufferGeometry } from 'three';

export const CORNER_SEGMENTS = 6;

/** A rectangle with rounded corners, centred on the origin in the XY plane. */
export function roundedRect(width: number, depth: number, radius: number): Shape {
  const r = Math.min(radius, width / 2, depth / 2);
  const [x, y] = [-width / 2, -depth / 2];
  return new Shape()
    .moveTo(x + r, y)
    .lineTo(x + width - r, y)
    .quadraticCurveTo(x + width, y, x + width, y + r)
    .lineTo(x + width, y + depth - r)
    .quadraticCurveTo(x + width, y + depth, x + width - r, y + depth)
    .lineTo(x + r, y + depth)
    .quadraticCurveTo(x, y + depth, x, y + depth - r)
    .lineTo(x, y + r)
    .quadraticCurveTo(x, y, x + r, y);
}

/** A flat rounded rectangle, upright like a PlaneGeometry (rotate it to lay it on the table). */
export const roundedPlane = (width: number, depth: number, radius: number): BufferGeometry =>
  new ShapeGeometry(roundedRect(width, depth, radius), CORNER_SEGMENTS);
