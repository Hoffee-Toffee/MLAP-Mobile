import {
  QueueState,
  append,
  currentIndex,
  currentItem,
  emptyQueue,
  insertNext,
  jumpTo,
  move,
  next,
  previous,
  removeAt,
  repair,
  setQueue,
  setShuffle,
} from '../src/player/queueModel';

// Deterministic "random" for shuffle tests.
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

const q = (items: string[], start = 0, extra: Partial<QueueState<string>> = {}) =>
  setQueue({ ...emptyQueue<string>(), ...extra }, items, start);

const playOrder = (s: QueueState<string>) => s.order.map(i => s.queue[i]);

describe('queue model', () => {
  it('plays through and stops at the end with loop off', () => {
    let s: QueueState<string> | null = q(['a', 'b', 'c']);
    const played = [currentItem(s!)];
    while ((s = next(s!))) played.push(currentItem(s));
    expect(played).toEqual(['a', 'b', 'c']);
  });

  it('wraps with loop all', () => {
    const s = next(next(q(['a', 'b'], 0, { loopMode: 'all' }))!)!;
    expect(currentItem(s)).toBe('a');
  });

  it('tapping a song in the queue keeps the whole queue (was: replaced by it + 4)', () => {
    const s = jumpTo(q(['a', 'b', 'c', 'd', 'e', 'f', 'g']), 6);
    expect(s.queue).toHaveLength(7);
    expect(currentItem(s)).toBe('g');
  });

  it('handles the same track twice', () => {
    let s: QueueState<string> | null = q(['x', 'y', 'x']);
    const played = [currentItem(s!)];
    while ((s = next(s!))) played.push(currentItem(s));
    expect(played).toEqual(['x', 'y', 'x']);
  });

  it('shuffle keeps the current track first and includes added tracks (was: stale order)', () => {
    let s = setShuffle(q(['a', 'b', 'c', 'd'], 2), true, seq(0.1, 0.9, 0.5));
    expect(currentItem(s)).toBe('c');
    expect(playOrder(s)[0]).toBe('c');
    s = append(s, ['e'], seq(0.99));
    expect(new Set(playOrder(s))).toEqual(new Set(['a', 'b', 'c', 'd', 'e']));
    expect(currentItem(s)).toBe('c');
  });

  it('removed tracks never play, even when shuffled', () => {
    let s = setShuffle(q(['a', 'b', 'c', 'd']), true, seq(0.3));
    s = removeAt(s, 3).state;
    expect(playOrder(s)).not.toContain('d');
    expect(s.order.slice().sort()).toEqual([0, 1, 2]);
  });

  it('replacing the queue while shuffled uses only the new tracks', () => {
    let s = setShuffle(q(['a', 'b']), true);
    s = setQueue(s, ['x', 'y', 'z'], 1);
    expect(currentItem(s)).toBe('y');
    expect(new Set(playOrder(s))).toEqual(new Set(['x', 'y', 'z']));
  });

  it('turning shuffle off returns to queue order at the current track', () => {
    let s = setShuffle(q(['a', 'b', 'c', 'd'], 1), true, seq(0.7, 0.2));
    s = setShuffle(s, false);
    expect(playOrder(s)).toEqual(['a', 'b', 'c', 'd']);
    expect(currentItem(s)).toBe('b');
  });

  it('removing the current track selects the next one', () => {
    const { state, removedCurrent } = removeAt(q(['a', 'b', 'c'], 1), 1);
    expect(removedCurrent).toBe(true);
    expect(currentItem(state)).toBe('c');
  });

  it('removing an earlier track keeps the current one', () => {
    const { state } = removeAt(q(['a', 'b', 'c'], 2), 0);
    expect(currentItem(state)).toBe('c');
  });

  it('play next inserts straight after the current track', () => {
    let s = insertNext(q(['a', 'b', 'c'], 0), ['x', 'y']);
    expect(s.queue).toEqual(['a', 'x', 'y', 'b', 'c']);
    s = next(s)!;
    expect(currentItem(s)).toBe('x');
  });

  it('play next works while shuffled', () => {
    let s = setShuffle(q(['a', 'b', 'c'], 0), true, seq(0.5));
    s = insertNext(s, ['x']);
    expect(currentItem(next(s)!)).toBe('x');
  });

  it('moving entries keeps the current one selected', () => {
    const s = move(q(['a', 'b', 'c', 'd'], 1), 1, 3);
    expect(s.queue).toEqual(['a', 'c', 'd', 'b']);
    expect(currentItem(s)).toBe('b');
    expect(currentIndex(s)).toBe(3);
  });

  it('previous stays on the first track without loop', () => {
    expect(currentItem(previous(q(['a', 'b'])))).toBe('a');
    expect(currentItem(previous(q(['a', 'b'], 0, { loopMode: 'all' })))).toBe('b');
  });

  it('repairs old saved state that had shuffle on but no order', () => {
    const s = repair({ queue: ['a', 'b', 'c'], shuffle: true, pos: 0 });
    expect(s.order.slice().sort()).toEqual([0, 1, 2]);
    expect(s.shuffle).toBe(true);
  });
});
