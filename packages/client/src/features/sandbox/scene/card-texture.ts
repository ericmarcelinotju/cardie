import { CanvasTexture, SRGBColorSpace } from 'three';
import type { CardView } from '@tabletop/engine';

const WIDTH = 256;
const HEIGHT = 358;
const cache = new Map<string, CanvasTexture>();

/** Texture for the visible side of a card: its face if known, otherwise its back. */
export function cardTexture(card: CardView, faceDown: boolean): CanvasTexture {
  const key = JSON.stringify([card.back, card.face, faceDown]);
  let texture = cache.get(key);
  if (!texture) {
    texture = new CanvasTexture(card.face ? drawFace(card, faceDown) : drawBack(card.back));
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

/** Plain white card: corner title, big centred title (or body text), thin grey border. */
function drawFace(card: CardView, faceDown: boolean): HTMLCanvasElement {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = faceDown ? '#e4e4e4' : '#ffffff';
  roundRect(ctx, 0, 0, WIDTH, HEIGHT, 18);
  outline(ctx, '#9a9a9a');
  const title = card.face?.title ?? '';
  ctx.fillStyle = isRedSuit(title) ? '#c62828' : '#222222';
  ctx.font = 'bold 48px system-ui, sans-serif';
  ctx.fillText(title, 20, 60, WIDTH - 40);
  ctx.textAlign = 'center';
  if (card.face?.text) {
    ctx.font = '24px system-ui, sans-serif';
    wrap(ctx, card.face.text, WIDTH / 2, 130, WIDTH - 40, 30);
  } else {
    ctx.font = 'bold 88px system-ui, sans-serif';
    ctx.fillText(title, WIDTH / 2, HEIGHT / 2 + 50, WIDTH - 40);
  }
  return canvas;
}

/** Solid back with a thin inset line and its label. */
function drawBack(back: string): HTMLCanvasElement {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#3f5f8a';
  roundRect(ctx, 0, 0, WIDTH, HEIGHT, 18);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, WIDTH - 36, HEIGHT - 36);
  ctx.fillStyle = '#ffffff';
  ctx.font = '26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  wrap(ctx, back, WIDTH / 2, HEIGHT / 2, WIDTH - 70, 30);
  return canvas;
}

function outline(ctx: CanvasRenderingContext2D, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(2, 2, WIDTH - 4, HEIGHT - 4, 16);
  ctx.stroke();
}

const isRedSuit = (title = '') => /[♥♦]/.test(title);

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

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  let line = '';
  let row = 0;
  for (const word of text.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      ctx.fillText(line, x, y + row++ * lineHeight);
      line = word;
    } else line = candidate;
  }
  if (line) ctx.fillText(line, x, y + row * lineHeight);
}
