import { ExtrudeGeometry, Vector2, type BufferGeometry, type ExtrudeGeometryOptions } from 'three';
import { CORNER_SEGMENTS, roundedRect } from './rounded-rect';

/** Printed playing cards have corners of about 3.5 mm; the texture and the geometry share this radius. */
export const CORNER_RADIUS_CM = 0.35;

/**
 * A flat card or pile with rounded corners, lying on the table and centred on the origin.
 * Material group 0 is the top and bottom faces (the card texture), group 1 the edge all round.
 */
export function roundedCardGeometry(width: number, depth: number, thickness: number, radius: number): BufferGeometry {
  const shape = roundedRect(width, depth, radius);
  const options: ExtrudeGeometryOptions = {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: CORNER_SEGMENTS,
    UVGenerator: stretchedOver(width, depth),
  };
  const geometry = new ExtrudeGeometry(shape, options);
  // The shape is drawn upright; lay it flat with its top edge pointing away from the viewer, as a box card did.
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -thickness / 2, 0);
  return geometry;
}

/** Maps the card's whole face to the whole texture; the edge strip needs no picture. */
function stretchedOver(width: number, depth: number): NonNullable<ExtrudeGeometryOptions['UVGenerator']> {
  const uv = (vertices: ArrayLike<number>, index: number) =>
    new Vector2(((vertices[index * 3] ?? 0) + width / 2) / width, ((vertices[index * 3 + 1] ?? 0) + depth / 2) / depth);
  return {
    generateTopUV: (_geometry, vertices, a, b, c) => [uv(vertices, a), uv(vertices, b), uv(vertices, c)],
    generateSideWallUV: () => [new Vector2(), new Vector2(), new Vector2(), new Vector2()],
  };
}
