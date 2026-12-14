export interface LyricLine {
  timeMs: number;
  text: string;
}

const TIME_TAG = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

/** Parses LRC lines. Lines without timestamps are returned with timeMs = -1. */
export function parseLrc(lines: readonly string[]): LyricLine[] {
  const result: LyricLine[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      continue;
    }
    const matches = [...line.matchAll(TIME_TAG)];
    const text = line.replace(TIME_TAG, '').trim();
    if (matches.length === 0) {
      if (text) {
        result.push({ timeMs: -1, text });
      }
      continue;
    }
    for (const match of matches) {
      const minutes = Number(match[1] ?? 0);
      const seconds = Number(match[2] ?? 0);
      const fraction = match[3] ?? '0';
      const milliseconds = Number(fraction.padEnd(3, '0').slice(0, 3));
      result.push({ timeMs: minutes * 60_000 + seconds * 1000 + milliseconds, text });
    }
  }
  const timed = result.filter((line) => line.timeMs >= 0).sort((a, b) => a.timeMs - b.timeMs);
  const untimed = result.filter((line) => line.timeMs < 0);
  return [...timed, ...untimed];
}

export function activeLyricIndex(lines: readonly LyricLine[], positionSeconds: number): number {
  const positionMs = Math.max(0, positionSeconds * 1000);
  let active = -1;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line || line.timeMs < 0) {
      continue;
    }
    if (line.timeMs <= positionMs) {
      active = index;
      continue;
    }
    break;
  }
  return active;
}
