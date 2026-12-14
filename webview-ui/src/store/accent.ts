import { ensureContrast, parseCssRgb, pickAccentColor, toHex } from '../../../shared/color';

/**
 * Reads a 32×32 downscale of the cover and returns a readable accent color.
 * Returns null when the canvas is tainted or the image has no usable color.
 */
export function extractAccentFromImage(image: HTMLImageElement): string | null {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    return null;
  }

  context.drawImage(image, 0, 0, size, size);
  let data: Uint8ClampedArray;
  try {
    data = context.getImageData(0, 0, size, size).data;
  } catch {
    // Cross-origin without CORS taints the canvas.
    return null;
  }

  const accent = pickAccentColor(data);
  if (!accent) {
    return null;
  }
  const background = parseCssRgb(getComputedStyle(document.body).backgroundColor) ?? {
    r: 30,
    g: 30,
    b: 30,
  };
  return toHex(ensureContrast(accent, background, 3));
}
