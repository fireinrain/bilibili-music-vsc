import {
  PLAYER_STATE_SCHEMA_VERSION,
  defaultPlayerState,
  type PersistedPlayerState,
} from './schema';
import { isRecord, parsePersistedPlayerState } from './validation';

export interface MigrationOutcome {
  state: PersistedPlayerState;
  migrated: boolean;
  /** Raw data that could not be migrated. Callers may persist it for recovery. */
  backup?: unknown;
  reason?: string;
}

export function migratePersistedState(raw: unknown): MigrationOutcome {
  if (raw === undefined || raw === null) {
    return { state: defaultPlayerState(), migrated: false };
  }

  if (!isRecord(raw)) {
    return {
      state: defaultPlayerState(),
      migrated: false,
      backup: raw,
      reason: 'invalid-shape',
    };
  }

  const rawVersion = raw.schemaVersion;
  const version = typeof rawVersion === 'number' && Number.isFinite(rawVersion) ? rawVersion : 0;

  if (version > PLAYER_STATE_SCHEMA_VERSION) {
    return {
      state: defaultPlayerState(),
      migrated: false,
      backup: raw,
      reason: 'future-version',
    };
  }

  if (version < PLAYER_STATE_SCHEMA_VERSION) {
    const upgraded = parsePersistedPlayerState({
      ...defaultPlayerState(),
      ...raw,
      schemaVersion: PLAYER_STATE_SCHEMA_VERSION,
    });
    if (upgraded) {
      return { state: upgraded, migrated: true };
    }
    return {
      state: defaultPlayerState(),
      migrated: false,
      backup: raw,
      reason: 'migration-failed',
    };
  }

  const parsed = parsePersistedPlayerState(raw);
  if (parsed) {
    return { state: parsed, migrated: false };
  }
  return {
    state: defaultPlayerState(),
    migrated: false,
    backup: raw,
    reason: 'validation-failed',
  };
}
