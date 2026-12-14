export type DropPosition = 'before' | 'after';

/**
 * Converts a drop indicator between rows into the final index for
 * `queue.move(from, to)` (which removes first, then inserts).
 */
export function computeDropIndex(
  from: number,
  target: number,
  position: DropPosition,
  length: number,
): number {
  if (length <= 0 || from < 0 || from >= length) {
    return from;
  }
  const clampedTarget = Math.min(Math.max(target, 0), length - 1);
  const insertion = clampedTarget + (position === 'after' ? 1 : 0);
  const to = from < insertion ? insertion - 1 : insertion;
  return Math.min(Math.max(to, 0), length - 1);
}
