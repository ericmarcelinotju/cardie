import { LIMITS } from '@tabletop/engine';

/** Pictures are shrunk to about twice the card texture size, so uploads stay small enough to send. */
const MAX_SIZE = { width: 512, height: 716 };
const QUALITIES = [0.85, 0.7, 0.5];

/** Reads an uploaded image file into a resized JPEG data URL, or null if it is not a readable picture. */
export async function pictureFromFile(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return null;
  const scale = Math.min(1, MAX_SIZE.width / bitmap.width, MAX_SIZE.height / bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of QUALITIES) {
    const picture = canvas.toDataURL('image/jpeg', quality);
    if (picture.length <= LIMITS.imageLength) return picture;
  }
  return null;
}
