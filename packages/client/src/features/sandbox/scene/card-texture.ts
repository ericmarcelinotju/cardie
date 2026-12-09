import { CanvasTexture, SRGBColorSpace } from 'three';
import type { CardSide, CardSize, CardView } from '@tabletop/engine';
import type { CardImages } from '../../../shared/card-images';
import { CORNER_RADIUS_CM } from './card-shape';

/** Pixels along a card's longer edge; the shorter edge follows the card's real proportions. */
const LONG_EDGE_PX = 358;
const cache = new Map<string, CanvasTexture>();

interface Palette {
  background: string;
  ink: string;
}
const FRONT: Palette = { background: '#ffffff', ink: '#222222' };
const FRONT_HIDDEN: Palette = { background: '#e4e4e4', ink: '#222222' };
const BACK: Palette = { background: '#3f5f8a', ink: '#ffffff' };

/**
 * Texture for the visible side of a card: its front if known to you, otherwise its back.
 * `counters` (e.g. { damage: 2 }) are drawn as badges along the bottom edge.
 */
export function cardTexture(
  card: CardView,
  faceDown: boolean,
  images: CardImages,
  counters: Record<string, number> = {},
): CanvasTexture {
  const side = card.face ?? card.back;
  const palette = card.face ? (faceDown ? FRONT_HIDDEN : FRONT) : BACK;
  const picture = images.image(side.image);
  const key = JSON.stringify([side, palette, picture !== null, card.size, counters]);
  let texture = cache.get(key);
  if (!texture) {
    const canvas = drawSide(side, palette, picture, card.size);
    drawCounters(canvas, counters);
    texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    cache.set(key, texture);
  }
  return texture;
}

export function labelTexture(lines: string[], highlight: boolean): CanvasTexture {
  const canvas = createCanvas(512, 128);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = highlight ? '#a86b00' : '#555555';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  lines.forEach((line, i) => ctx.fillText(line, 256, 52 + i * 46, 500));
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function drawSide(side: CardSide, palette: Palette, picture: HTMLImageElement | null, size: CardSize) {
  const scale = LONG_EDGE_PX / Math.max(size.width, size.height);
  const canvas = createCanvas(Math.round(size.width * scale), Math.round(size.height * scale));
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const radius = CORNER_RADIUS_CM * scale;
  ctx.fillStyle = palette.background;
  roundRect(ctx, 0, 0, canvas.width, canvas.height, radius);
  outline(ctx, palette === BACK ? 'rgba(255, 255, 255, 0.6)' : '#9a9a9a', radius);
  if (picture) drawWithPicture(ctx, side, palette, picture);
  else if (palette === BACK) drawPlainBack(ctx, side);
  else drawPlain(ctx, side, palette);
  return canvas;
}

/** Title on top, the picture in the middle, text underneath. */
function drawWithPicture(ctx: CanvasRenderingContext2D, side: CardSide, palette: Palette, picture: HTMLImageElement) {
  const area = pictureArea(ctx.canvas);
  const width = ctx.canvas.width;
  ctx.fillStyle = inkFor(side.title, palette);
  ctx.font = 'bold 36px system-ui, sans-serif';
  ctx.fillText(side.title, 18, 52, width - 36);
  drawCover(ctx, picture);
  ctx.fillStyle = palette.ink;
  ctx.textAlign = 'center';
  ctx.font = '20px system-ui, sans-serif';
  wrap(ctx, side.text, width / 2, area.y + area.h + 32, width - 36, 24);
}

/** Corner title plus a big centred title, or the text when the side has some. */
function drawPlain(ctx: CanvasRenderingContext2D, side: CardSide, palette: Palette) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = inkFor(side.title, palette);
  ctx.font = 'bold 48px system-ui, sans-serif';
  ctx.fillText(side.title, 20, 60, width - 40);
  ctx.textAlign = 'center';
  if (side.text) {
    ctx.font = '24px system-ui, sans-serif';
    wrap(ctx, side.text, width / 2, 130, width - 40, 30);
  } else {
    ctx.font = 'bold 88px system-ui, sans-serif';
    ctx.fillText(side.title, width / 2, height / 2 + 50, width - 40);
  }
}

/** Inset line with the title centred and any text below it. */
function drawPlainBack(ctx: CanvasRenderingContext2D, side: CardSide) {
  const { width, height } = ctx.canvas;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(18, 18, width - 36, height - 36, 8);
  ctx.stroke();
  ctx.fillStyle = BACK.ink;
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px system-ui, sans-serif';
  const rows = wrap(ctx, side.title, width / 2, height / 2 - 20, width - 70, 34);
  ctx.font = '20px system-ui, sans-serif';
  wrap(ctx, side.text, width / 2, height / 2 + 20 + rows * 34, width - 70, 24);
}

function drawCounters(canvas: HTMLCanvasElement, counters: Record<string, number>) {
  const entries = Object.entries(counters);
  if (entries.length === 0) return;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const rowHeight = 40;
  entries.forEach(([name, value], i) => {
    const y = canvas.height - 16 - (entries.length - i) * (rowHeight + 6);
    ctx.fillStyle = '#a86b00';
    ctx.beginPath();
    ctx.roundRect(12, y, canvas.width - 24, rowHeight, 20);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${name} ${value}`, canvas.width / 2, y + 29, canvas.width - 40);
  });
}

/** The picture band under the title, about half the card's height. */
const pictureArea = ({ width, height }: HTMLCanvasElement) => ({
  x: 16,
  y: 76,
  w: width - 32,
  h: Math.round(height * 0.475),
});

/** Fills the picture area without stretching, cropping whichever edges overflow. */
function drawCover(ctx: CanvasRenderingContext2D, picture: HTMLImageElement) {
  const area = pictureArea(ctx.canvas);
  const scale = Math.max(area.w / picture.width, area.h / picture.height);
  const w = area.w / scale;
  const h = area.h / scale;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(area.x, area.y, area.w, area.h, 8);
  ctx.clip();
  ctx.drawImage(picture, (picture.width - w) / 2, (picture.height - h) / 2, w, h, area.x, area.y, area.w, area.h);
  ctx.restore();
}

const inkFor = (title: string, palette: Palette) => (palette !== BACK && /[♥♦]/.test(title) ? '#c62828' : palette.ink);

function outline(ctx: CanvasRenderingContext2D, color: string, radius: number) {
  const { width, height } = ctx.canvas;
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(2, 2, width - 4, height - 4, Math.max(0, radius - 2));
  ctx.stroke();
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** Draws text over as many lines as it needs; returns how many it used. */
function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): number {
  let line = '';
  let row = 0;
  for (const word of text.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      ctx.fillText(line, x, y + row++ * lineHeight);
      line = word;
    } else line = candidate;
  }
  if (!line) return row;
  ctx.fillText(line, x, y + row * lineHeight);
  return row + 1;
}
