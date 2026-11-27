import { useEffect, useState } from 'react';
import { NativeModules, Platform } from 'react-native';
import type { ScannedTrack } from './musicScanner';

const { MediaScanner } = NativeModules;

// One lookup per album (or per file when the album is unknown).
const cache = new Map<string, Promise<string | null>>();

const keyFor = (t: ScannedTrack) => (t.album && t.albumId ? `album_${t.albumId}` : `file_${t.path}`);

/** Path to a cached JPEG of the track's embedded artwork, or null. */
export function getArtworkPath(track: ScannedTrack | null | undefined): Promise<string | null> {
  if (!track?.path || Platform.OS !== 'android' || !MediaScanner?.getArtwork) return Promise.resolve(null);
  const key = keyFor(track);
  let p = cache.get(key);
  if (!p) {
    p = MediaScanner.getArtwork(track.path, key).catch(() => null) as Promise<string | null>;
    cache.set(key, p);
  }
  return p;
}

/** `file://` URI of the track's artwork for <Image>, or null while loading / when there is none. */
export function useArtwork(track: ScannedTrack | null | undefined): string | null {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    setUri(null);
    getArtworkPath(track).then(path => {
      if (!cancelled) setUri(path ? `file://${path}` : null);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track?.path, track?.albumId]);
  return uri;
}
