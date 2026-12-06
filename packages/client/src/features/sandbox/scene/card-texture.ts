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
  ctx.fillStyle = highlight ? '#f5c451' : '#e8e2d0';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  lines.forEach((line, i) => ctx.fillText(line, 256, 52 + i * 46, 500));
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function drawFace(card: CardView, faceDown: boolean): HTMLCanvasElement {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = faceDown ? '#cfc6b0' : '#fbf6e9';
  roundRect(ctx, 0, 0, WIDTH, HEIGHT, 18);
  ctx.fillStyle = isRedSuit(card.face?.title) ? '#b3261e' : '#1d1b20';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(card.face?.title ?? '', 18, 56, WIDTH - 36);
  if (card.face?.text) {
    ctx.font = '22px system-ui, sans-serif';
    wrap(ctx, card.face.text, 18, 100, WIDTH - 36, 28);
  } else {
    ctx.font = 'bold 96px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(card.face?.title ?? '', WIDTH / 2, HEIGHT / 2 + 34, WIDTH - 36);
    ctx.textAlign = 'start';
  }
  if (card.face?.tags.length) {
    ctx.fillStyle = '#6b5e3c';
    ctx.font = 'italic 20px system-ui, sans-serif';
    ctx.fillText(card.face.tags.join(' · '), 18, HEIGHT - 20, WIDTH - 36);
  }
  return canvas;
}

function drawBack(back: string): HTMLCanvasElement {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#3b2d5c';
  roundRect(ctx, 0, 0, WIDTH, HEIGHT, 18);
  ctx.strokeStyle = '#c9a646';
  ctx.lineWidth = 8;
  ctx.strokeRect(16, 16, WIDTH - 32, HEIGHT - 32);
  ctx.fillStyle = '#e8d9a8';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  wrap(ctx, back, WIDTH / 2, HEIGHT / 2, WIDTH - 60, 34);
  return canvas;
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
