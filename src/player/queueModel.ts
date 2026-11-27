/**
 * Pure queue logic (no React, no audio), so it can be unit-tested.
 *
 * `queue` is the list in the order the user sees it. `order` is the play order:
 * a permutation of queue indexes (identity when not shuffled). `pos` is the
 * position in `order` of the current entry, or -1 when nothing is selected.
 *
 * Entries are identified by index, not track id, so the same track can appear
 * twice and removing/reordering never confuses "which entry is playing".
 */
export type LoopMode = 'off' | 'all' | 'one';

export type QueueState<T> = {
  queue: T[];
  order: number[];
  pos: number;
  shuffle: boolean;
  loopMode: LoopMode;
};

export const emptyQueue = <T>(): QueueState<T> => ({
  queue: [],
  order: [],
  pos: -1,
  shuffle: false,
  loopMode: 'off',
});

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

export const shuffled = <T>(items: T[], random: () => number = Math.random): T[] => {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

/** Play order: identity, or `first` followed by the rest shuffled. */
export const buildOrder = (length: number, shuffle: boolean, first: number, random?: () => number): number[] => {
  if (!shuffle) return range(length);
  const rest = range(length).filter(i => i !== first);
  return first >= 0 && first < length ? [first, ...shuffled(rest, random)] : shuffled(range(length), random);
};

/** Queue index of the current entry, or -1. */
export const currentIndex = <T>(s: QueueState<T>): number => (s.pos >= 0 ? s.order[s.pos] ?? -1 : -1);

export const currentItem = <T>(s: QueueState<T>): T | undefined => {
  const i = currentIndex(s);
  return i >= 0 ? s.queue[i] : undefined;
};

/** Replace the queue and select `startIndex`. */
export const setQueue = <T>(s: QueueState<T>, items: T[], startIndex = 0, random?: () => number): QueueState<T> => {
  if (items.length === 0) return { ...s, queue: [], order: [], pos: -1 };
  const start = Math.min(Math.max(startIndex, 0), items.length - 1);
  const order = buildOrder(items.length, s.shuffle, start, random);
  return { ...s, queue: items, order, pos: order.indexOf(start) };
};

/** Select an existing queue entry. */
export const jumpTo = <T>(s: QueueState<T>, queueIndex: number): QueueState<T> => {
  const pos = s.order.indexOf(queueIndex);
  return pos < 0 ? s : { ...s, pos };
};

/**
 * The entry to play after the current one finishes or "next" is pressed.
 * Returns null at the end of the queue when not looping. ('one' only repeats
 * on natural track end, which the player handles; "next" still advances.)
 */
export const next = <T>(s: QueueState<T>): QueueState<T> | null => {
  if (s.queue.length === 0) return null;
  if (s.pos + 1 < s.order.length) return { ...s, pos: s.pos + 1 };
  if (s.loopMode === 'off') return null;
  // Looping: start again (a fresh shuffle each time round when shuffling).
  const order = s.shuffle ? buildOrder(s.queue.length, true, -1) : s.order;
  return { ...s, order, pos: 0 };
};

export const previous = <T>(s: QueueState<T>): QueueState<T> => {
  if (s.queue.length === 0) return s;
  if (s.pos > 0) return { ...s, pos: s.pos - 1 };
  return s.loopMode === 'all' ? { ...s, pos: s.order.length - 1 } : { ...s, pos: 0 };
};

/** Add to the end of the queue (or at random upcoming positions when shuffling). */
export const append = <T>(s: QueueState<T>, items: T[], random: () => number = Math.random): QueueState<T> => {
  if (items.length === 0) return s;
  const base = s.queue.length;
  const added = items.map((_, i) => base + i);
  let order: number[];
  if (s.shuffle) {
    order = [...s.order];
    for (const idx of added) {
      const from = s.pos + 1;
      const at = from + Math.floor(random() * (order.length - from + 1));
      order.splice(at, 0, idx);
    }
  } else {
    order = [...s.order, ...added];
  }
  return { ...s, queue: [...s.queue, ...items], order, pos: s.pos < 0 ? s.order.length : s.pos };
};

/** Insert so the items play straight after the current entry (in the given order). */
export const insertNext = <T>(s: QueueState<T>, items: T[]): QueueState<T> => {
  if (items.length === 0) return s;
  const cur = currentIndex(s);
  const at = cur + 1; // queue position to insert at (0 when nothing selected)
  const queue = [...s.queue.slice(0, at), ...items, ...s.queue.slice(at)];
  const shift = (i: number) => (i >= at ? i + items.length : i);
  const shiftedOrder = s.order.map(shift);
  const insertedIdx = items.map((_, k) => at + k);
  const orderAt = s.pos + 1;
  const order = [...shiftedOrder.slice(0, orderAt), ...insertedIdx, ...shiftedOrder.slice(orderAt)];
  return { ...s, queue, order, pos: s.pos < 0 ? 0 : s.pos };
};

/**
 * Remove a queue entry. If it was the current one, the selection moves to the
 * entry that would have played next (`removedCurrent` tells the caller).
 */
export const removeAt = <T>(s: QueueState<T>, queueIndex: number): { state: QueueState<T>; removedCurrent: boolean } => {
  if (queueIndex < 0 || queueIndex >= s.queue.length) return { state: s, removedCurrent: false };
  const removedCurrent = currentIndex(s) === queueIndex;
  const orderPos = s.order.indexOf(queueIndex);
  const queue = s.queue.filter((_, i) => i !== queueIndex);
  const order = s.order.filter(i => i !== queueIndex).map(i => (i > queueIndex ? i - 1 : i));
  let pos = s.pos;
  if (orderPos < s.pos) pos -= 1;
  if (queue.length === 0) pos = -1;
  else if (pos >= order.length) pos = removedCurrent ? -1 : order.length - 1;
  return { state: { ...s, queue, order, pos }, removedCurrent };
};

/** Move a queue entry (visible order). Play order follows when not shuffling. */
export const move = <T>(s: QueueState<T>, from: number, to: number): QueueState<T> => {
  const n = s.queue.length;
  if (from === to || from < 0 || to < 0 || from >= n || to >= n) return s;
  const indexes = range(n);
  const [moved] = indexes.splice(from, 1);
  indexes.splice(to, 0, moved);
  // indexes[newPos] = oldIndex → invert to map old → new
  const newIndexOf = new Array<number>(n);
  indexes.forEach((oldIdx, newIdx) => (newIndexOf[oldIdx] = newIdx));
  const queue = indexes.map(i => s.queue[i]);
  const cur = currentIndex(s);
  if (!s.shuffle) {
    const order = range(n);
    return { ...s, queue, order, pos: cur >= 0 ? newIndexOf[cur] : -1 };
  }
  return { ...s, queue, order: s.order.map(i => newIndexOf[i]) };
};

/** Turning shuffle on keeps the current entry first; off returns to queue order. */
export const setShuffle = <T>(s: QueueState<T>, on: boolean, random?: () => number): QueueState<T> => {
  if (on === s.shuffle) return s;
  const cur = currentIndex(s);
  const order = buildOrder(s.queue.length, on, cur, random);
  return { ...s, shuffle: on, order, pos: cur >= 0 ? order.indexOf(cur) : -1 };
};

export const nextLoopMode = (m: LoopMode): LoopMode => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off');

/** Rebuilds missing/invalid play order (e.g. from older saved state). */
export const repair = <T>(s: Partial<QueueState<T>> & { queue: T[] }): QueueState<T> => {
  const n = s.queue.length;
  const shuffle = !!s.shuffle;
  const valid =
    Array.isArray(s.order) &&
    s.order.length === n &&
    new Set(s.order).size === n &&
    s.order.every(i => Number.isInteger(i) && i >= 0 && i < n);
  const order = valid ? s.order! : buildOrder(n, shuffle, -1);
  const pos = typeof s.pos === 'number' && s.pos >= -1 && s.pos < n ? s.pos : n ? 0 : -1;
  return { queue: s.queue, order, pos, shuffle, loopMode: s.loopMode ?? 'off' };
};
