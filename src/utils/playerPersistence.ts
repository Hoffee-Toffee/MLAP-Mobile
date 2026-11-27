import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ScannedTrack } from './musicScanner';
import type { LoopMode } from '../player/queueModel';

const KEY_V2 = 'mlap_player_state_v2';
const KEY_V1 = 'mlap_player_state_v1';

export interface PersistedQueue {
  queue: ScannedTrack[];
  order?: number[];
  pos?: number;
  shuffle?: boolean;
  loopMode?: LoopMode;
  volume?: number;
  positionMs?: number;
}

export type PersistedState = Record<string, PersistedQueue>;

export async function savePlayerState(state: PersistedState) {
  try {
    await AsyncStorage.setItem(KEY_V2, JSON.stringify(state));
  } catch (e) {
    console.warn('[persistence] save failed', e);
  }
}

/** Loads saved queues, upgrading the v1 format (which identified the current track by id). */
export async function loadPlayerState(): Promise<PersistedState | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY_V2);
    if (raw) return JSON.parse(raw);
    const v1 = await AsyncStorage.getItem(KEY_V1);
    if (!v1) return null;
    const old = JSON.parse(v1) as Record<
      string,
      { queue: ScannedTrack[]; currentTrackId: string | null; position?: number; volume?: number; shuffle?: boolean; loopMode?: LoopMode }
    >;
    const upgraded: PersistedState = {};
    for (const [q, s] of Object.entries(old)) {
      if (!s || !Array.isArray(s.queue)) continue;
      const idx = s.currentTrackId ? s.queue.findIndex(t => t.id === s.currentTrackId) : -1;
      upgraded[q] = {
        queue: s.queue,
        pos: idx, // identity order (rebuilt on load), so position == queue index
        shuffle: false, // the old shuffle order wasn't saved; start unshuffled
        loopMode: s.loopMode ?? 'off',
        volume: s.volume ?? 1,
        positionMs: idx >= 0 ? s.position ?? 0 : 0,
      };
    }
    return upgraded;
  } catch {
    return null;
  }
}
