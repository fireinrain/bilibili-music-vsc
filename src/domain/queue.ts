import type { PlayableItem, QueueMode } from './models';

export interface QueueState {
  readonly items: readonly PlayableItem[];
  readonly currentIndex: number | null;
}

export const EMPTY_QUEUE: QueueState = { items: [], currentIndex: null };

export type InsertPosition = 'end' | 'next' | 'start';

function clampIndex(index: number, length: number): number | null {
  if (length === 0) {
    return null;
  }
  return Math.min(Math.max(index, 0), length - 1);
}

export function currentItem(queue: QueueState): PlayableItem | null {
  if (queue.currentIndex === null) {
    return null;
  }
  return queue.items[queue.currentIndex] ?? null;
}

export function addToQueue(
  queue: QueueState,
  item: PlayableItem,
  position: InsertPosition = 'end',
): QueueState {
  const items = [...queue.items];
  if (position === 'start') {
    items.unshift(item);
    return {
      items,
      currentIndex: queue.currentIndex === null ? null : queue.currentIndex + 1,
    };
  }

  if (position === 'next' && queue.currentIndex !== null) {
    const insertAt = queue.currentIndex + 1;
    items.splice(insertAt, 0, item);
    return { items, currentIndex: queue.currentIndex };
  }

  items.push(item);
  return { items, currentIndex: queue.currentIndex };
}

export function removeAt(queue: QueueState, index: number): QueueState {
  if (index < 0 || index >= queue.items.length) {
    return queue;
  }

  const items = queue.items.filter((_, itemIndex) => itemIndex !== index);
  if (items.length === 0) {
    return EMPTY_QUEUE;
  }
  if (queue.currentIndex === null) {
    return { items, currentIndex: null };
  }
  if (index < queue.currentIndex) {
    return { items, currentIndex: queue.currentIndex - 1 };
  }
  if (index === queue.currentIndex) {
    return { items, currentIndex: Math.min(index, items.length - 1) };
  }
  return { items, currentIndex: queue.currentIndex };
}

export function move(queue: QueueState, from: number, to: number): QueueState {
  if (
    from < 0 ||
    from >= queue.items.length ||
    to < 0 ||
    to >= queue.items.length ||
    from === to
  ) {
    return queue;
  }

  const currentId =
    queue.currentIndex === null ? null : (queue.items[queue.currentIndex]?.id ?? null);
  const items = [...queue.items];
  const [moved] = items.splice(from, 1);
  if (!moved) {
    return queue;
  }
  items.splice(to, 0, moved);

  const nextCurrent =
    currentId === null ? null : items.findIndex((item) => item.id === currentId);
  return {
    items,
    currentIndex: nextCurrent !== null && nextCurrent >= 0 ? nextCurrent : queue.currentIndex,
  };
}

export function playAt(queue: QueueState, index: number): QueueState {
  const currentIndex = clampIndex(index, queue.items.length);
  if (currentIndex === null || currentIndex === queue.currentIndex) {
    return queue;
  }
  return { items: queue.items, currentIndex };
}

/** Inserts an item at an arbitrary position, keeping the current item selected. */
export function insertAt(queue: QueueState, index: number, item: PlayableItem): QueueState {
  const at = Math.min(Math.max(index, 0), queue.items.length);
  const items = [...queue.items];
  items.splice(at, 0, item);
  return {
    items,
    currentIndex:
      queue.currentIndex === null
        ? null
        : queue.currentIndex >= at
          ? queue.currentIndex + 1
          : queue.currentIndex,
  };
}

export function clearQueue(): QueueState {
  return EMPTY_QUEUE;
}

export function replaceQueue(
  items: readonly PlayableItem[],
  currentIndex: number | null = null,
): QueueState {
  return {
    items: [...items],
    currentIndex: items.length === 0 ? null : clampIndex(currentIndex ?? 0, items.length),
  };
}

/**
 * Sequential and single-repeat navigation wraps around. In shuffle mode the
 * navigator keeps a no-repeat permutation plus a visit history for "previous".
 */
export class QueueNavigator {
  private order: string[] = [];
  private visited: string[] = [];
  private readonly random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  reset(): void {
    this.order = [];
    this.visited = [];
  }

  /** Index to use when the current track ends on its own. */
  autoNext(
    items: readonly PlayableItem[],
    currentIndex: number | null,
    mode: QueueMode,
  ): number | null {
    if (mode === 'singleRepeat' && currentIndex !== null) {
      return currentIndex;
    }
    return this.next(items, currentIndex, mode);
  }

  /** Index to use for an explicit "next" command. */
  next(items: readonly PlayableItem[], currentIndex: number | null, mode: QueueMode): number | null {
    if (items.length === 0) {
      return null;
    }
    if (mode === 'shuffle') {
      return this.nextShuffle(items, currentIndex);
    }
    if (currentIndex === null) {
      return 0;
    }
    return (currentIndex + 1) % items.length;
  }

  previous(
    items: readonly PlayableItem[],
    currentIndex: number | null,
    mode: QueueMode,
  ): number | null {
    if (items.length === 0) {
      return null;
    }
    if (mode === 'shuffle') {
      return this.previousShuffle(items, currentIndex);
    }
    if (currentIndex === null) {
      return 0;
    }
    return (currentIndex - 1 + items.length) % items.length;
  }

  private nextShuffle(items: readonly PlayableItem[], currentIndex: number | null): number | null {
    this.syncOrder(items);
    const currentId = currentIndex === null ? null : (items[currentIndex]?.id ?? null);
    if (currentId && this.visited[this.visited.length - 1] !== currentId) {
      this.visited.push(currentId);
    }

    let remaining = this.order.filter((id) => !this.visited.includes(id));
    if (remaining.length === 0) {
      this.visited = currentId ? [currentId] : [];
      this.order = this.shuffle(items.map((item) => item.id));
      remaining = this.order.filter((id) => id !== currentId);
      if (remaining.length === 0) {
        remaining = [...this.order];
      }
    }

    const nextId = remaining[0];
    return nextId ? this.indexOf(items, nextId) : null;
  }

  private previousShuffle(
    items: readonly PlayableItem[],
    currentIndex: number | null,
  ): number | null {
    const currentId = currentIndex === null ? null : (items[currentIndex]?.id ?? null);
    const lastVisited = this.visited.pop();
    if (lastVisited && lastVisited !== currentId) {
      const index = this.indexOf(items, lastVisited);
      if (index !== null) {
        return index;
      }
    }
    if (currentIndex === null) {
      return 0;
    }
    return (currentIndex - 1 + items.length) % items.length;
  }

  private syncOrder(items: readonly PlayableItem[]): void {
    const ids = items.map((item) => item.id);
    const same =
      ids.length === this.order.length && ids.every((id) => this.order.includes(id));
    if (!same) {
      this.order = this.shuffle(ids);
      this.visited = [];
    }
  }

  private indexOf(items: readonly PlayableItem[], id: string): number | null {
    const index = items.findIndex((item) => item.id === id);
    return index >= 0 ? index : null;
  }

  private shuffle(values: readonly string[]): string[] {
    const result = [...values];
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.random() * (i + 1));
      const left = result[i];
      const right = result[j];
      if (left === undefined || right === undefined) {
        continue;
      }
      result[i] = right;
      result[j] = left;
    }
    return result;
  }
}
