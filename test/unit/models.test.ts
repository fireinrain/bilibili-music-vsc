import { describe, expect, it } from 'vitest';
import { toggleRepeatMode, toggleShuffleMode } from '../../src/domain/models';

describe('queue mode toggles', () => {
  it('toggles shuffle on and off', () => {
    expect(toggleShuffleMode('sequence')).toBe('shuffle');
    expect(toggleShuffleMode('singleRepeat')).toBe('shuffle');
    expect(toggleShuffleMode('shuffle')).toBe('sequence');
  });

  it('toggles single repeat on and off', () => {
    expect(toggleRepeatMode('sequence')).toBe('singleRepeat');
    expect(toggleRepeatMode('shuffle')).toBe('singleRepeat');
    expect(toggleRepeatMode('singleRepeat')).toBe('sequence');
  });
});
