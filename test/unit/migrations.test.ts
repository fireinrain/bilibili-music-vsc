import { describe, expect, it } from 'vitest';
import { migratePersistedState } from '../../src/storage/migrations';
import { PLAYER_STATE_SCHEMA_VERSION } from '../../src/storage/schema';
import { makeItem } from '../fixtures/factories';

const item = makeItem({ id: 'track-1', canonicalUrl: 'https://www.bilibili.com/video/BV1' });

describe('migratePersistedState', () => {
  it('returns defaults for missing data', () => {
    const outcome = migratePersistedState(undefined);
    expect(outcome.migrated).toBe(false);
    expect(outcome.state.queue).toEqual([]);
  });

  it('backs up data with an unknown shape', () => {
    const outcome = migratePersistedState('garbage');
    expect(outcome.backup).toBe('garbage');
    expect(outcome.reason).toBe('invalid-shape');
  });

  it('backs up data from a future schema', () => {
    const raw = { schemaVersion: 99, queue: [] };
    const outcome = migratePersistedState(raw);
    expect(outcome.backup).toBe(raw);
    expect(outcome.reason).toBe('future-version');
  });

  it('upgrades an unversioned legacy payload', () => {
    const outcome = migratePersistedState({ queue: [item], volume: 0.2 });
    expect(outcome.migrated).toBe(true);
    expect(outcome.state.schemaVersion).toBe(PLAYER_STATE_SCHEMA_VERSION);
    expect(outcome.state.queue).toHaveLength(1);
    expect(outcome.state.volume).toBe(0.2);
  });

  it('keeps a valid current payload', () => {
    const outcome = migratePersistedState({
      schemaVersion: PLAYER_STATE_SCHEMA_VERSION,
      queue: [item],
      currentIndex: 0,
    });
    expect(outcome.migrated).toBe(false);
    expect(outcome.state.queue).toHaveLength(1);
  });
});
