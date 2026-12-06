import { CanvasTexture, SRGBColorSpace } from 'three';
import type { CardSide, CardView } from '@tabletop/engine';
import type { CardImages } from '../../../shared/card-images';

const WIDTH = 256;
const HEIGHT = 358;
const PICTURE = { x: 16, y: 76, w: WIDTH - 32, h: 170 };
const cache = new Map<string, CanvasTexture>();

interface Palette {
  background: string;
  ink: string;
}
const FRONT: Palette = { background: '#ffffff', ink: '#222222' };
const FRONT_HIDDEN: Palette = { background: '#e4e4e4', ink: '#222222' };
const BACK: Palette = { background: '#3f5f8a', ink: '#ffffff' };

/** Texture for the visible side of a card: its front if known to you, otherwise its back. */
export function cardTexture(card: CardView, faceDown: boolean, images: CardImages): CanvasTexture {
  const side = card.face ?? card.back;
  const palette = card.face ? (faceDown ? FRONT_HIDDEN : FRONT) : BACK;
  const picture = images.image(side.image);
  const key = JSON.stringify([side, palette, picture !== null]);
  let texture = cache.get(key);
  if (!texture) {
    texture = new CanvasTexture(drawSide(side, palette, picture));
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

function drawSide(side: CardSide, palette: Palette, picture: HTMLImageElement | null): HTMLCanvasElement {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = palette.background;
  roundRect(ctx, 0, 0, WIDTH, HEIGHT, 18);
  outline(ctx, palette === BACK ? 'rgba(255, 255, 255, 0.6)' : '#9a9a9a');
  if (picture) drawWithPicture(ctx, side, palette, picture);
  else if (palette === BACK) drawPlainBack(ctx, side);
  else drawPlain(ctx, side, palette);
  return canvas;
}

/** Title on top, the picture in the middle, text underneath. */
function drawWithPicture(ctx: CanvasRenderingContext2D, side: CardSide, palette: Palette, picture: HTMLImageElement) {
  ctx.fillStyle = inkFor(side.title, palette);
  ctx.font = 'bold 36px system-ui, sans-serif';
  ctx.fillText(side.title, 18, 52, WIDTH - 36);
  drawCover(ctx, picture);
  ctx.fillStyle = palette.ink;
  ctx.textAlign = 'center';
  ctx.font = '20px system-ui, sans-serif';
  wrap(ctx, side.text, WIDTH / 2, PICTURE.y + PICTURE.h + 32, WIDTH - 36, 24);
}

/** Corner title plus a big centred title, or the text when the side has some. */
function drawPlain(ctx: CanvasRenderingContext2D, side: CardSide, palette: Palette) {
  ctx.fillStyle = inkFor(side.title, palette);
  ctx.font = 'bold 48px system-ui, sans-serif';
  ctx.fillText(side.title, 20, 60, WIDTH - 40);
  ctx.textAlign = 'center';
  if (side.text) {
    ctx.font = '24px system-ui, sans-serif';
    wrap(ctx, side.text, WIDTH / 2, 130, WIDTH - 40, 30);
  } else {
    ctx.font = 'bold 88px system-ui, sans-serif';
    ctx.fillText(side.title, WIDTH / 2, HEIGHT / 2 + 50, WIDTH - 40);
  }
}

/** Inset line with the title centred and any text below it. */
function drawPlainBack(ctx: CanvasRenderingContext2D, side: CardSide) {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, WIDTH - 36, HEIGHT - 36);
  ctx.fillStyle = BACK.ink;
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px system-ui, sans-serif';
  const rows = wrap(ctx, side.title, WIDTH / 2, HEIGHT / 2 - 20, WIDTH - 70, 34);
  ctx.font = '20px system-ui, sans-serif';
  wrap(ctx, side.text, WIDTH / 2, HEIGHT / 2 + 20 + rows * 34, WIDTH - 70, 24);
}

/** Fills the picture area without stretching, cropping whichever edges overflow. */
function drawCover(ctx: CanvasRenderingContext2D, picture: HTMLImageElement) {
  const scale = Math.max(PICTURE.w / picture.width, PICTURE.h / picture.height);
  const w = PICTURE.w / scale;
  const h = PICTURE.h / scale;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(PICTURE.x, PICTURE.y, PICTURE.w, PICTURE.h, 8);
  ctx.clip();
  ctx.drawImage(
    picture,
    (picture.width - w) / 2,
    (picture.height - h) / 2,
    w,
    h,
    PICTURE.x,
    PICTURE.y,
    PICTURE.w,
    PICTURE.h,
  );
  ctx.restore();
}

const inkFor = (title: string, palette: Palette) => (palette !== BACK && /[♥♦]/.test(title) ? '#c62828' : palette.ink);

function outline(ctx: CanvasRenderingContext2D, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(2, 2, WIDTH - 4, HEIGHT - 4, 16);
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
