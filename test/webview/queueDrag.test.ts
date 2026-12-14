import { describe, expect, it } from 'vitest';
import { computeDropIndex } from '../../webview-ui/src/store/queueDrag';

describe('computeDropIndex', () => {
  it('moves an item down', () => {
    // [A,B,C]: drag A after C → [B,C,A]
    expect(computeDropIndex(0, 2, 'after', 3)).toBe(2);
  });

  it('moves an item up', () => {
    // [A,B,C]: drag C before A → [C,A,B]
    expect(computeDropIndex(2, 0, 'before', 3)).toBe(0);
  });

  it('is a no-op when the position does not change', () => {
    expect(computeDropIndex(1, 0, 'after', 3)).toBe(1);
    expect(computeDropIndex(1, 2, 'before', 3)).toBe(1);
    expect(computeDropIndex(1, 1, 'before', 3)).toBe(1);
    expect(computeDropIndex(1, 1, 'after', 3)).toBe(1);
  });

  it('supports dropping at the end', () => {
    expect(computeDropIndex(0, 2, 'after', 3)).toBe(2);
    expect(computeDropIndex(2, 2, 'after', 3)).toBe(2);
  });

  it('clamps invalid input', () => {
    expect(computeDropIndex(5, 1, 'after', 3)).toBe(5);
    expect(computeDropIndex(0, 99, 'before', 3)).toBe(1);
    expect(computeDropIndex(0, -5, 'before', 3)).toBe(0);
    expect(computeDropIndex(0, 0, 'after', 0)).toBe(0);
  });
});
