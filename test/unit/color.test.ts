import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  ensureContrast,
  parseCssRgb,
  parseHexColor,
  pickAccentColor,
  relativeLuminance,
  toHex,
} from '../../shared/color';

describe('color utilities', () => {
  it('computes luminance and contrast', () => {
    expect(relativeLuminance({ r: 0, g: 0, b: 0 })).toBeCloseTo(0, 5);
    expect(relativeLuminance({ r: 255, g: 255, b: 255 })).toBeCloseTo(1, 5);
    expect(contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })).toBeCloseTo(21, 1);
    expect(contrastRatio({ r: 0, g: 0, b: 0 }, { r: 0, g: 0, b: 0 })).toBeCloseTo(1, 1);
  });

  it('formats hex colors', () => {
    expect(toHex({ r: 0, g: 0, b: 0 })).toBe('#000000');
    expect(toHex({ r: 255, g: 128, b: 16 })).toBe('#ff8010');
    expect(toHex({ r: 300, g: -5, b: 16.6 })).toBe('#ff0011');
  });

  it('parses css rgb values', () => {
    expect(parseCssRgb('rgb(30, 30, 30)')).toEqual({ r: 30, g: 30, b: 30 });
    expect(parseCssRgb('rgba(1 2 3 / 50%)')).toEqual({ r: 1, g: 2, b: 3 });
    expect(parseCssRgb('transparent')).toBeNull();
  });

  it('parses hex colors', () => {
    expect(parseHexColor('#4EA6EA')).toEqual({ r: 78, g: 166, b: 234 });
    expect(parseHexColor('4ea6ea')).toEqual({ r: 78, g: 166, b: 234 });
    expect(parseHexColor('#fff')).toBeNull();
    expect(parseHexColor('nope')).toBeNull();
  });

  it('picks the most saturated frequent color', () => {
    const pixels = new Uint8ClampedArray([
      128, 128, 128, 255, 128, 128, 128, 255, 128, 128, 128, 255, 255, 0, 0, 255,
    ]);
    const accent = pickAccentColor(pixels);
    expect(accent).not.toBeNull();
    expect(accent?.r).toBeGreaterThan(accent?.g ?? 0);
    expect(accent?.r).toBeGreaterThan(accent?.b ?? 0);
  });

  it('ignores transparent and extreme pixels', () => {
    expect(pickAccentColor(new Uint8ClampedArray([]))).toBeNull();
    expect(
      pickAccentColor(new Uint8ClampedArray([255, 0, 0, 0, 0, 0, 0, 255, 255, 255, 255, 255])),
    ).toBeNull();
  });

  it('raises contrast against the background', () => {
    const background = { r: 20, g: 20, b: 20 };
    const adjusted = ensureContrast({ r: 30, g: 25, b: 25 }, background, 3);
    expect(contrastRatio(adjusted, background)).toBeGreaterThanOrEqual(3);
    expect(ensureContrast({ r: 255, g: 0, b: 0 }, background, 3)).toEqual({ r: 255, g: 0, b: 0 });
  });
});
