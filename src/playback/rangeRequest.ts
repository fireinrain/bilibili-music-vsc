export interface ByteRange {
  start: number;
  end: number;
}

/**
 * Parses a single-range `Range` header.
 * Returns null when there is no range, and 'invalid' for unsatisfiable input.
 */
export function parseByteRange(
  header: string | undefined,
  size: number,
): ByteRange | 'invalid' | null {
  if (!header || size <= 0) {
    return null;
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) {
    return 'invalid';
  }
  const rawStart = match[1] ?? '';
  const rawEnd = match[2] ?? '';
  if (rawStart === '' && rawEnd === '') {
    return 'invalid';
  }

  if (rawStart === '') {
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) {
      return 'invalid';
    }
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }

  const start = Number(rawStart);
  const end = rawEnd === '' ? size - 1 : Number(rawEnd);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
    return 'invalid';
  }
  return { start, end: Math.min(end, size - 1) };
}
