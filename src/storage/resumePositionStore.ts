import type * as vscode from 'vscode';

export const RESUME_POSITIONS_KEY = 'bilibiliAudio.resumePositions';

type Positions = Record<string, number>;

function sanitize(value: unknown): Positions {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }
  const result: Positions = {};
  for (const [key, raw] of Object.entries(value)) {
    if (
      key &&
      typeof raw === 'number' &&
      Number.isFinite(raw) &&
      raw > 0 &&
      raw < 24 * 3600
    ) {
      result[key] = Math.round(raw);
    }
  }
  return result;
}

/** Remembers the last position per track so playback can resume later. */
export class ResumePositionStore {
  private readonly globalState: vscode.Memento;
  private readonly maxEntries: number;
  private positions: Positions;

  constructor(globalState: vscode.Memento, maxEntries = 500) {
    this.globalState = globalState;
    this.maxEntries = Math.max(1, maxEntries);
    this.positions = sanitize(globalState.get<unknown>(RESUME_POSITIONS_KEY, {}));
  }

  get(itemId: string): number | undefined {
    const value = this.positions[itemId];
    return value !== undefined && value > 0 ? value : undefined;
  }

  set(itemId: string, seconds: number): void {
    if (!itemId || !Number.isFinite(seconds) || seconds <= 0) {
      return;
    }
    this.positions[itemId] = Math.round(seconds);
    const keys = Object.keys(this.positions);
    if (keys.length > this.maxEntries) {
      for (const key of keys.slice(0, keys.length - this.maxEntries)) {
        delete this.positions[key];
      }
    }
    void this.globalState.update(RESUME_POSITIONS_KEY, this.positions);
  }

  clear(itemId: string): void {
    if (!(itemId in this.positions)) {
      return;
    }
    delete this.positions[itemId];
    void this.globalState.update(RESUME_POSITIONS_KEY, this.positions);
  }
}
