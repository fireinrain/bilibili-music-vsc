import { describe, expect, it } from 'vitest';
import { nextQueueMode } from '../../src/domain/models';

describe('nextQueueMode', () => {
  it('cycles sequence → singleRepeat → shuffle', () => {
    expect(nextQueueMode('sequence')).toBe('singleRepeat');
    expect(nextQueueMode('singleRepeat')).toBe('shuffle');
    expect(nextQueueMode('shuffle')).toBe('sequence');
  });
});
