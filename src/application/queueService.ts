import type { PlayableItem, QueueMode } from '../domain/models';
import {
  QueueNavigator,
  addToQueue,
  clearQueue,
  insertAt,
  move,
  playAt,
  removeAt,
  replaceQueue,
  type InsertPosition,
  type QueueState,
} from '../domain/queue';
import type { PersistedPlayerState } from '../storage/schema';

export interface QueueStateSource {
  snapshot: PersistedPlayerState;
  update(mutator: (current: PersistedPlayerState) => PersistedPlayerState): PersistedPlayerState;
}

export interface QueueView {
  items: readonly PlayableItem[];
  currentIndex: number | null;
  currentItem: PlayableItem | null;
  mode: QueueMode;
}

/** Applies pure queue operations, persists the result and notifies the UI. */
export class QueueService {
  private readonly source: QueueStateSource;
  private readonly onChange: ((view: QueueView) => void) | undefined;
  private readonly navigator: QueueNavigator;

  constructor(
    source: QueueStateSource,
    onChange?: (view: QueueView) => void,
    navigator: QueueNavigator = new QueueNavigator(),
  ) {
    this.source = source;
    this.onChange = onChange;
    this.navigator = navigator;
  }

  get view(): QueueView {
    const state = this.source.snapshot;
    return {
      items: state.queue,
      currentIndex: state.currentIndex,
      currentItem:
        state.currentIndex === null ? null : (state.queue[state.currentIndex] ?? null),
      mode: state.queueMode,
    };
  }

  add(item: PlayableItem, position: InsertPosition = 'end'): QueueView {
    return this.commitQueue(addToQueue(this.queueState(), item, position));
  }

  remove(index: number): QueueView {
    return this.commitQueue(removeAt(this.queueState(), index));
  }

  move(from: number, to: number): QueueView {
    const before = this.queueState();
    const next = move(before, from, to);
    if (next === before) {
      return this.view;
    }
    this.navigator.reset();
    return this.commitQueue(next);
  }

  insert(index: number, item: PlayableItem): QueueView {
    return this.commitQueue(insertAt(this.queueState(), index, item));
  }

  clear(): QueueView {
    this.navigator.reset();
    return this.commitQueue(clearQueue());
  }

  play(index: number): QueueView {
    return this.commitQueue(playAt(this.queueState(), index));
  }

  setMode(mode: QueueMode): QueueView {
    this.navigator.reset();
    return this.save({ ...this.source.snapshot, queueMode: mode });
  }

  next(): number | null {
    return this.navigate((items, index, mode) => this.navigator.next(items, index, mode));
  }

  previous(): number | null {
    return this.navigate((items, index, mode) => this.navigator.previous(items, index, mode));
  }

  autoNext(): number | null {
    return this.navigate((items, index, mode) => this.navigator.autoNext(items, index, mode));
  }

  restore(items: readonly PlayableItem[], currentIndex: number | null): QueueView {
    this.navigator.reset();
    return this.commitQueue(replaceQueue(items, currentIndex));
  }

  private navigate(
    resolve: (
      items: readonly PlayableItem[],
      index: number | null,
      mode: QueueMode,
    ) => number | null,
  ): number | null {
    const state = this.queueState();
    const index = resolve(state.items, state.currentIndex, this.source.snapshot.queueMode);
    if (index === null) {
      return null;
    }
    this.commitQueue({ items: state.items, currentIndex: index });
    return index;
  }

  private queueState(): QueueState {
    const state = this.source.snapshot;
    return { items: state.queue, currentIndex: state.currentIndex };
  }

  private commitQueue(next: QueueState): QueueView {
    return this.save({
      ...this.source.snapshot,
      queue: [...next.items],
      currentIndex: next.currentIndex,
    });
  }

  private save(next: PersistedPlayerState): QueueView {
    this.source.update(() => next);
    const view = this.view;
    this.onChange?.(view);
    return view;
  }
}
