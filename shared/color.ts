export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function relativeLuminance(color: Rgb): number {
  const channel = (value: number): number => {
    const normalized = Math.min(255, Math.max(0, value)) / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const first = relativeLuminance(a);
  const second = relativeLuminance(b);
  const light = Math.max(first, second);
  const dark = Math.min(first, second);
  return (light + 0.05) / (dark + 0.05);
}

export function toHex(color: Rgb): string {
  const part = (value: number): string =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, '0');
  return `#${part(color.r)}${part(color.g)}${part(color.b)}`;
}

export function parseCssRgb(value: string): Rgb | null {
  const match = /rgba?\(\s*(\d{1,3})[,\s]+(\d{1,3})[,\s]+(\d{1,3})/i.exec(value);
  if (!match) {
    return null;
  }
  return {
    r: Number(match[1]),
    g: Number(match[2]),
    b: Number(match[3]),
  };
}

export function parseHexColor(value: string): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  if (!match || !match[1]) {
    return null;
  }
  const integer = Number.parseInt(match[1], 16);
  return { r: (integer >> 16) & 255, g: (integer >> 8) & 255, b: integer & 255 };
}

/**
 * Quantizes RGBA pixels into 4-bit buckets and picks the most frequent
 * saturated color. Near-black, near-white and transparent pixels are ignored.
 */
export function pickAccentColor(pixels: Uint8ClampedArray): Rgb | null {
  const buckets = new Map<
    number,
    { pixels: number; weight: number; r: number; g: number; b: number }
  >();

  for (let index = 0; index + 3 < pixels.length; index += 4) {
    const r = pixels[index] ?? 0;
    const g = pixels[index + 1] ?? 0;
    const b = pixels[index + 2] ?? 0;
    const alpha = pixels[index + 3] ?? 0;
    if (alpha < 128) {
      continue;
    }
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const saturation = max === 0 ? 0 : (max - min) / max;
    const luminance = relativeLuminance({ r, g, b });
    if (luminance < 0.04 || luminance > 0.96) {
      continue;
    }

    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key) ?? { pixels: 0, weight: 0, r: 0, g: 0, b: 0 };
    bucket.pixels += 1;
    bucket.weight += 1 + saturation * 4;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }

  let best: { score: number; color: Rgb } | null = null;
  for (const bucket of buckets.values()) {
    if (bucket.pixels === 0) {
      continue;
    }
    const color = {
      r: bucket.r / bucket.pixels,
      g: bucket.g / bucket.pixels,
      b: bucket.b / bucket.pixels,
    };
    if (!best || bucket.weight > best.score) {
      best = { score: bucket.weight, color };
    }
  }

  return best
    ? {
        r: Math.round(best.color.r),
        g: Math.round(best.color.g),
        b: Math.round(best.color.b),
      }
    : null;
}

/** Pushes a color toward black or white until it is readable on the background. */
export function ensureContrast(color: Rgb, background: Rgb, minRatio = 3): Rgb {
  if (contrastRatio(color, background) >= minRatio) {
    return color;
  }
  const target: Rgb =
    relativeLuminance(background) > 0.5 ? { r: 0, g: 0, b: 0 } : { r: 255, g: 255, b: 255 };

  for (let step = 1; step <= 20; step += 1) {
    const t = step / 20;
    const candidate: Rgb = {
      r: color.r + (target.r - color.r) * t,
      g: color.g + (target.g - color.g) * t,
      b: color.b + (target.b - color.b) * t,
    };
    if (contrastRatio(candidate, background) >= minRatio) {
      return { r: Math.round(candidate.r), g: Math.round(candidate.g), b: Math.round(candidate.b) };
    }
  }
  return target;
}
