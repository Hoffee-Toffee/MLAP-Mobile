import Sound from 'react-native-sound';

// mixWithOthers = true: react-native-sound must NOT manage audio focus itself.
// Its focus handling tracks a single player, so with several queues each new
// play() would "lose focus" for (and pause) the others, and it fights our
// app-wide focus handling in MediaButtonModule.
Sound.setCategory('Playback', true);

type Callbacks = {
  /** The track finished playing on its own. */
  onEnded: () => void;
  /** Loading or playback failed. */
  onError: (message: string) => void;
};

/**
 * Owns one queue's react-native-sound instance, outside React so callbacks
 * never see stale state.
 *
 * Every `play()` passes the end-of-track callback. react-native-sound replaces
 * its completion listener on each play() call, so the old code (which called
 * sound.play() with no callback when resuming) stopped advancing after any
 * pause, and never advanced after a restored session.
 */
export class QueueEngine {
  private sound: Sound | null = null;
  private loadedPath: string | null = null;
  private loadToken = 0;
  private gain = 1;

  constructor(private callbacks: Callbacks) {}

  get isLoaded() {
    return this.sound !== null;
  }

  isLoadedFor(path: string | undefined) {
    return !!path && this.sound !== null && this.loadedPath === path;
  }

  /** Loads a track (replacing any current one). Resolves with its duration in ms. */
  load(path: string, startMs: number, gain: number): Promise<number> {
    this.release();
    const token = ++this.loadToken;
    this.gain = gain;
    return new Promise((resolve, reject) => {
      const sound: Sound = new Sound(path, '', error => {
        if (token !== this.loadToken) {
          // A newer load replaced this one while it was loading.
          sound.release();
          reject(new Error('superseded'));
          return;
        }
        if (error) {
          this.sound = null;
          this.loadedPath = null;
          reject(new Error(typeof error === 'string' ? error : JSON.stringify(error)));
          return;
        }
        sound.setVolume(Math.min(1, this.gain));
        if (startMs > 0) sound.setCurrentTime(startMs / 1000);
        this.sound = sound;
        this.loadedPath = path;
        resolve(sound.getDuration() * 1000);
      });
    });
  }

  play() {
    const sound = this.sound;
    if (!sound) return;
    sound.play(success => {
      if (sound !== this.sound) return; // replaced meanwhile
      if (success) this.callbacks.onEnded();
      else this.callbacks.onError('Playback failed');
    });
  }

  pause() {
    this.sound?.pause();
  }

  seek(ms: number) {
    this.sound?.setCurrentTime(Math.max(0, ms) / 1000);
  }

  /** Effective volume 0..1 (user volume × ReplayGain × ducking), capped at 1. */
  setGain(gain: number) {
    this.gain = gain;
    this.sound?.setVolume(Math.min(1, Math.max(0, gain)));
  }

  getPosition(): Promise<number> {
    const sound = this.sound;
    if (!sound) return Promise.resolve(0);
    return new Promise(resolve => sound.getCurrentTime(seconds => resolve(seconds * 1000)));
  }

  release() {
    this.loadToken++;
    if (this.sound) {
      try {
        this.sound.stop();
        this.sound.release();
      } catch {}
    }
    this.sound = null;
    this.loadedPath = null;
  }
}
