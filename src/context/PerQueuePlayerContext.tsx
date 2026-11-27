import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, NativeModules, Platform } from 'react-native';
import { useSettings } from './SettingsContext';
import { readReplayGainDb, replayGainToMultiplier } from '../utils/replayGain';
import { getArtworkPath } from '../utils/artwork';
import type { ScannedTrack } from '../utils/musicScanner';
import { QueueEngine } from '../player/engine';
import * as Q from '../player/queueModel';
import { loadPlayerState, savePlayerState, PersistedQueue } from '../utils/playerPersistence';

export type QueueId = 'queue1' | 'queue2' | 'queue3';
export const QUEUE_IDS: QueueId[] = ['queue1', 'queue2', 'queue3'];
export type LoopMode = Q.LoopMode;

export type PlayerState = Q.QueueState<ScannedTrack> & {
  /** Derived: the current entry's track, and its index in `queue`. */
  currentTrack: ScannedTrack | null;
  currentIndex: number;
  isPlaying: boolean;
  duration: number; // ms
  volume: number; // user volume 0..1
  /** Where to start when the current track hasn't been loaded yet (restored sessions). */
  resumeAt: number;
  /** Bumped on seeks/track changes so position displays refresh immediately. */
  seekVersion: number;
};

interface PerQueuePlayerContextProps {
  players: Record<QueueId, PlayerState>;
  /** Replace the queue with `tracks` and play from `startIndex`. */
  playQueue: (queueId: QueueId, tracks: ScannedTrack[], startIndex?: number) => void;
  /** Play an entry already in the queue. */
  playAt: (queueId: QueueId, queueIndex: number) => void;
  play: (queueId: QueueId) => void;
  pause: (queueId: QueueId) => void;
  togglePlay: (queueId: QueueId) => void;
  seekTo: (queueId: QueueId, ms: number) => void;
  playNext: (queueId: QueueId) => void;
  playPrevious: (queueId: QueueId) => void;
  enqueue: (queueId: QueueId, tracks: ScannedTrack[]) => void;
  enqueueNext: (queueId: QueueId, tracks: ScannedTrack[]) => void;
  removeAt: (queueId: QueueId, queueIndex: number) => void;
  move: (queueId: QueueId, from: number, to: number) => void;
  clearQueue: (queueId: QueueId) => void;
  setVolume: (queueId: QueueId, volume: number) => void;
  toggleShuffle: (queueId: QueueId) => void;
  toggleLoopMode: (queueId: QueueId) => void;
  getPosition: (queueId: QueueId) => Promise<number>;
  /** Headset / audio-focus handling across all queues. */
  handleGlobalAction: (action: string) => void;
}

const NOTIFICATION_IDS: Record<QueueId, number> = { queue1: 1001, queue2: 1002, queue3: 1003 };
const { NowPlayingNotification, MediaButton } = NativeModules;
const DUCK_LEVEL = 0.3;

const withDerived = (s: Omit<PlayerState, 'currentTrack' | 'currentIndex'>): PlayerState => {
  const idx = Q.currentIndex(s);
  return { ...s, currentIndex: idx, currentTrack: idx >= 0 ? s.queue[idx] ?? null : null };
};

const initialPlayer = (): PlayerState =>
  withDerived({ ...Q.emptyQueue<ScannedTrack>(), isPlaying: false, duration: 0, volume: 1, resumeAt: 0, seekVersion: 0 });

const slimTrack = (t: ScannedTrack): ScannedTrack => ({
  id: t.id,
  title: t.title,
  artist: t.artist,
  album: t.album,
  albumId: t.albumId,
  duration: t.duration,
  path: t.path,
  trackNumber: t.trackNumber,
  discNumber: t.discNumber,
});

export const PerQueuePlayerContext = createContext<PerQueuePlayerContextProps | undefined>(undefined);

export const PerQueuePlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings } = useSettings();
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // State lives in a ref (always current, readable from audio callbacks) and is
  // mirrored into React state for rendering.
  const stateRef = useRef<Record<QueueId, PlayerState>>({
    queue1: initialPlayer(),
    queue2: initialPlayer(),
    queue3: initialPlayer(),
  });
  const [players, setPlayers] = useState(stateRef.current);
  const update = useCallback((queueId: QueueId, fn: (p: PlayerState) => Partial<PlayerState>) => {
    const prev = stateRef.current[queueId];
    const next = withDerived({ ...prev, ...fn(prev) });
    stateRef.current = { ...stateRef.current, [queueId]: next };
    setPlayers(stateRef.current);
  }, []);

  const replayGain = useRef<Record<QueueId, number>>({ queue1: 1, queue2: 1, queue3: 1 });
  const ducked = useRef(false);
  const pausedByFocusLoss = useRef<QueueId[]>([]);

  const effectiveGain = (queueId: QueueId) =>
    stateRef.current[queueId].volume *
    (settingsRef.current.agcEnabled ? replayGain.current[queueId] : 1) *
    (ducked.current ? DUCK_LEVEL : 1);

  // ── engines ────────────────────────────────────────────────────────────────
  const actionsRef = useRef<{
    onEnded: (q: QueueId) => void;
    onError: (q: QueueId, m: string) => void;
    getPosition: (q: QueueId) => Promise<number>;
  } | null>(null);
  const engines = useMemo(() => {
    const make = (q: QueueId) =>
      new QueueEngine({
        onEnded: () => actionsRef.current?.onEnded(q),
        onError: m => actionsRef.current?.onError(q, m),
      });
    return { queue1: make('queue1'), queue2: make('queue2'), queue3: make('queue3') } as Record<QueueId, QueueEngine>;
  }, []);

  const syncAudioFocus = () => {
    if (Platform.OS !== 'android' || !MediaButton) return;
    const anyPlaying = QUEUE_IDS.some(q => stateRef.current[q].isPlaying);
    if (anyPlaying) MediaButton.requestAudioFocus?.();
    else if (pausedByFocusLoss.current.length === 0) MediaButton.abandonAudioFocus?.();
  };

  /** Loads the current entry and (optionally) starts playing it. */
  const loadCurrent = useCallback(
    (queueId: QueueId, opts: { autoplay: boolean; startMs?: number }) => {
      const track = stateRef.current[queueId].currentTrack;
      const engine = engines[queueId];
      if (!track?.path) {
        engine.release();
        update(queueId, () => ({ isPlaying: false, duration: 0, resumeAt: 0 }));
        syncAudioFocus();
        return;
      }
      const startMs = opts.startMs ?? 0;
      update(queueId, p => ({
        isPlaying: opts.autoplay,
        duration: track.duration ?? 0,
        resumeAt: startMs,
        seekVersion: p.seekVersion + 1,
      }));
      replayGain.current[queueId] = 1;
      engine
        .load(track.path, startMs, effectiveGain(queueId))
        .then(durationMs => {
          const p = stateRef.current[queueId];
          if (p.currentTrack?.path !== track.path) return;
          update(queueId, () => ({ duration: durationMs || track.duration || 0 }));
          if (p.isPlaying) engine.play();
          syncAudioFocus();
        })
        .catch(e => {
          if (e?.message === 'superseded') return;
          console.warn(`[player] ${queueId}: could not load ${track.path}`, e?.message);
          update(queueId, () => ({ isPlaying: false }));
          syncAudioFocus();
        });
      if (settingsRef.current.agcEnabled) {
        readReplayGainDb(track.path).then(db => {
          if (stateRef.current[queueId].currentTrack?.path !== track.path) return;
          replayGain.current[queueId] = db === null ? 1 : replayGainToMultiplier(db);
          engine.setGain(effectiveGain(queueId));
        });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [engines, update],
  );

  // ── actions ───────────────────────────────────────────────────────────────
  const actions = useMemo(() => {
    const setQueueState = (queueId: QueueId, s: Q.QueueState<ScannedTrack>) =>
      update(queueId, () => ({ queue: s.queue, order: s.order, pos: s.pos, shuffle: s.shuffle, loopMode: s.loopMode }));

    const play = (queueId: QueueId) => {
      const p = stateRef.current[queueId];
      if (!p.currentTrack) {
        if (p.queue.length === 0) return;
        setQueueState(queueId, Q.jumpTo(p, p.order[0]));
        loadCurrent(queueId, { autoplay: true });
        return;
      }
      const engine = engines[queueId];
      if (engine.isLoadedFor(p.currentTrack.path)) {
        engine.setGain(effectiveGain(queueId));
        engine.play();
        update(queueId, () => ({ isPlaying: true }));
        syncAudioFocus();
      } else {
        // A position saved at (or within a second of) the end would finish instantly.
        const atEnd = p.duration > 0 && p.resumeAt >= p.duration - 1000;
        loadCurrent(queueId, { autoplay: true, startMs: atEnd ? 0 : p.resumeAt });
      }
    };

    const pause = (queueId: QueueId) => {
      engines[queueId].pause();
      update(queueId, () => ({ isPlaying: false }));
      syncAudioFocus();
    };

    const playNext = (queueId: QueueId) => {
      const n = Q.next(stateRef.current[queueId]);
      if (!n) return;
      setQueueState(queueId, n);
      loadCurrent(queueId, { autoplay: true });
    };

    const playPrevious = async (queueId: QueueId) => {
      const pos = await engines[queueId].getPosition();
      if (pos > 3000) {
        actions.seekTo(queueId, 0);
        return;
      }
      setQueueState(queueId, Q.previous(stateRef.current[queueId]));
      loadCurrent(queueId, { autoplay: true });
    };

    const seekTo = (queueId: QueueId, ms: number) => {
      const p = stateRef.current[queueId];
      if (engines[queueId].isLoadedFor(p.currentTrack?.path)) engines[queueId].seek(ms);
      update(queueId, q => ({ resumeAt: ms, seekVersion: q.seekVersion + 1 }));
    };

    const removeAt = (queueId: QueueId, queueIndex: number) => {
      const p = stateRef.current[queueId];
      const { state, removedCurrent } = Q.removeAt(p, queueIndex);
      setQueueState(queueId, state);
      if (removedCurrent) {
        engines[queueId].release();
        if (state.pos >= 0 && p.isPlaying) loadCurrent(queueId, { autoplay: true });
        else update(queueId, () => ({ isPlaying: false, duration: 0, resumeAt: 0 }));
      }
    };

    return {
      playQueue: (queueId: QueueId, tracks: ScannedTrack[], startIndex = 0) => {
        setQueueState(queueId, Q.setQueue(stateRef.current[queueId], tracks, startIndex));
        loadCurrent(queueId, { autoplay: true });
      },
      playAt: (queueId: QueueId, queueIndex: number) => {
        setQueueState(queueId, Q.jumpTo(stateRef.current[queueId], queueIndex));
        loadCurrent(queueId, { autoplay: true });
      },
      play,
      pause,
      togglePlay: (queueId: QueueId) => (stateRef.current[queueId].isPlaying ? pause(queueId) : play(queueId)),
      seekTo,
      playNext,
      playPrevious: (queueId: QueueId) => {
        playPrevious(queueId);
      },
      enqueue: (queueId: QueueId, tracks: ScannedTrack[]) =>
        setQueueState(queueId, Q.append(stateRef.current[queueId], tracks)),
      enqueueNext: (queueId: QueueId, tracks: ScannedTrack[]) =>
        setQueueState(queueId, Q.insertNext(stateRef.current[queueId], tracks)),
      removeAt,
      move: (queueId: QueueId, from: number, to: number) =>
        setQueueState(queueId, Q.move(stateRef.current[queueId], from, to)),
      clearQueue: (queueId: QueueId) => {
        engines[queueId].release();
        setQueueState(queueId, Q.setQueue(stateRef.current[queueId], [], 0));
        update(queueId, () => ({ isPlaying: false, duration: 0, resumeAt: 0 }));
        syncAudioFocus();
      },
      setVolume: (queueId: QueueId, volume: number) => {
        update(queueId, () => ({ volume: Math.min(1, Math.max(0, volume)) }));
        engines[queueId].setGain(effectiveGain(queueId));
      },
      toggleShuffle: (queueId: QueueId) => {
        const p = stateRef.current[queueId];
        setQueueState(queueId, Q.setShuffle(p, !p.shuffle));
      },
      toggleLoopMode: (queueId: QueueId) =>
        update(queueId, p => ({ loopMode: Q.nextLoopMode(p.loopMode) })),
      getPosition: (queueId: QueueId) => {
        const p = stateRef.current[queueId];
        return engines[queueId].isLoadedFor(p.currentTrack?.path)
          ? engines[queueId].getPosition()
          : Promise.resolve(p.resumeAt);
      },
      handleGlobalAction: (action: string) => {
        const state = stateRef.current;
        const playing = QUEUE_IDS.filter(q => state[q].isPlaying);
        const withTracks = QUEUE_IDS.filter(q => state[q].queue.length > 0);
        switch (action) {
          case 'playpause':
            if (playing.length) playing.forEach(pause);
            else withTracks.forEach(play);
            break;
          case 'play':
            withTracks.forEach(play);
            break;
          case 'pause':
            playing.forEach(pause);
            break;
          case 'next':
          case 'previous': {
            const target = playing[0] ?? withTracks[0];
            if (target) (action === 'next' ? playNext : playPrevious)(target);
            break;
          }
          case 'focus_loss':
            pausedByFocusLoss.current = [];
            playing.forEach(pause);
            break;
          case 'focus_loss_transient':
            pausedByFocusLoss.current = playing;
            playing.forEach(pause);
            break;
          case 'focus_duck':
            ducked.current = true;
            QUEUE_IDS.forEach(q => engines[q].setGain(effectiveGain(q)));
            break;
          case 'focus_gain': {
            ducked.current = false;
            QUEUE_IDS.forEach(q => engines[q].setGain(effectiveGain(q)));
            const resume = pausedByFocusLoss.current;
            pausedByFocusLoss.current = [];
            resume.forEach(play);
            break;
          }
        }
      },
      // Used by the engines' callbacks.
      onEnded: (queueId: QueueId) => {
        const p = stateRef.current[queueId];
        if (p.loopMode === 'one') {
          engines[queueId].seek(0);
          engines[queueId].play();
          return;
        }
        const n = Q.next(p);
        if (n) {
          setQueueState(queueId, n);
          loadCurrent(queueId, { autoplay: true });
        } else {
          // End of the queue: stop on the last track, ready to replay from the start.
          update(queueId, () => ({ isPlaying: false, resumeAt: 0 }));
          syncAudioFocus();
        }
      },
      onError: (queueId: QueueId, message: string) => {
        console.warn(`[player] ${queueId}: ${message}`);
        update(queueId, () => ({ isPlaying: false }));
        syncAudioFocus();
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engines, loadCurrent, update]);
  actionsRef.current = actions;

  // AGC toggled: re-read / reset gains for loaded tracks.
  useEffect(() => {
    QUEUE_IDS.forEach(q => {
      const path = stateRef.current[q].currentTrack?.path;
      if (!settings.agcEnabled || !path) {
        replayGain.current[q] = 1;
        engines[q].setGain(effectiveGain(q));
        return;
      }
      readReplayGainDb(path).then(db => {
        replayGain.current[q] = db === null ? 1 : replayGainToMultiplier(db);
        engines[q].setGain(effectiveGain(q));
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.agcEnabled, engines]);

  // ── persistence ───────────────────────────────────────────────────────────
  // Saved when the queue state changes (debounced), every 15 s while playing,
  // and when the app goes to the background — not on every position tick.
  const restored = useRef(false);
  const save = useCallback(async () => {
    if (!restored.current) return;
    const out: Record<string, PersistedQueue> = {};
    for (const q of QUEUE_IDS) {
      const p = stateRef.current[q];
      out[q] = {
        queue: p.queue.map(slimTrack),
        order: p.order,
        pos: p.pos,
        shuffle: p.shuffle,
        loopMode: p.loopMode,
        volume: p.volume,
        positionMs: await actionsRef.current!.getPosition(q),
      };
    }
    await savePlayerState(out);
  }, []);

  useEffect(() => {
    (async () => {
      const saved = await loadPlayerState();
      if (saved) {
        for (const q of QUEUE_IDS) {
          const s = saved[q];
          if (!s) continue;
          const queueState = Q.repair<ScannedTrack>(s);
          const current = Q.currentItem(queueState);
          update(q, () => ({
            ...queueState,
            volume: s.volume ?? 1,
            resumeAt: s.positionMs ?? 0,
            duration: current?.duration ?? 0, // until the track is loaded
            isPlaying: false,
          }));
        }
      }
      restored.current = true;
    })();
  }, [update]);

  const queueSignature = QUEUE_IDS.map(q => {
    const p = players[q];
    return `${p.queue.length}:${p.order.join(',')}:${p.pos}:${p.shuffle}:${p.loopMode}:${p.volume}:${p.currentTrack?.id}`;
  }).join('|');
  useEffect(() => {
    const t = setTimeout(save, 800);
    return () => clearTimeout(t);
  }, [queueSignature, save]);

  const anyPlaying = QUEUE_IDS.some(q => players[q].isPlaying);
  useEffect(() => {
    if (!anyPlaying) return;
    const t = setInterval(save, 15000);
    return () => clearInterval(t);
  }, [anyPlaying, save]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (s !== 'active') save();
    });
    return () => sub.remove();
  }, [save]);

  // ── now-playing notifications (Android) ───────────────────────────────────
  const lastNotification = useRef<Record<QueueId, string>>({ queue1: '', queue2: '', queue3: '' });
  useEffect(() => {
    if (Platform.OS !== 'android' || !NowPlayingNotification) return;
    QUEUE_IDS.forEach(async q => {
      const p = players[q];
      const id = NOTIFICATION_IDS[q];
      if (!p.currentTrack) {
        if (lastNotification.current[q]) {
          lastNotification.current[q] = '';
          NowPlayingNotification.dismissNotification(id);
        }
        return;
      }
      // Re-sent when the track, play state, length (known after loading) or position (seek) changes.
      const key = `${p.currentTrack.id}|${p.isPlaying}|${Math.round(p.duration)}|${p.seekVersion}`;
      if (lastNotification.current[q] === key) return;
      lastNotification.current[q] = key;
      const [position, artwork] = await Promise.all([actions.getPosition(q), getArtworkPath(p.currentTrack)]);
      try {
        NowPlayingNotification.showNotification(
          { title: p.currentTrack.title ?? 'Unknown', artist: p.currentTrack.artist ?? 'Unknown artist', artwork },
          p.isPlaying,
          id,
          position,
          p.duration,
        );
      } catch {}
    });
  }, [players, actions]);

  // Release audio on unmount.
  useEffect(() => () => QUEUE_IDS.forEach(q => engines[q].release()), [engines]);

  const value = useMemo(() => ({ players, ...actions }), [players, actions]);
  return <PerQueuePlayerContext.Provider value={value}>{children}</PerQueuePlayerContext.Provider>;
};

export const usePerQueuePlayer = () => {
  const ctx = useContext(PerQueuePlayerContext);
  if (!ctx) throw new Error('usePerQueuePlayer must be used within PerQueuePlayerProvider');
  return ctx;
};

/**
 * Current position of a queue in ms, refreshed every 500 ms while playing.
 * Kept out of the shared player state so position updates don't re-render
 * the whole app (or trigger saves) several times a second.
 */
export const usePlaybackPosition = (queueId: QueueId): number => {
  const { players, getPosition } = usePerQueuePlayer();
  const p = players[queueId];
  const [position, setPosition] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const tick = () => getPosition(queueId).then(ms => !cancelled && setPosition(ms));
    tick();
    if (!p.isPlaying) return () => { cancelled = true; };
    const t = setInterval(tick, 500);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [queueId, p.isPlaying, p.seekVersion, p.currentTrack?.id, getPosition]);
  return position;
};
