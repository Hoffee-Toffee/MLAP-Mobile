import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { loadPlaylists, savePlaylists, Playlist } from '../utils/playlistStorage';
import { parseM3u } from '../utils/m3uParser';
import type { ScannedTrack } from '../utils/musicScanner';

interface PlaylistContextProps {
  playlists: Playlist[];
  /** Parse an M3U file and add it as a new playlist. Returns the created playlist. */
  importM3u: (m3uPath: string, allTracks: ScannedTrack[]) => Promise<Playlist>;
  createPlaylist: (name: string, tracks: ScannedTrack[]) => Promise<Playlist>;
  addToPlaylist: (id: string, tracks: ScannedTrack[]) => Promise<void>;
  renamePlaylist: (id: string, name: string) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  /** Resolve a playlist's trackIds back to ScannedTrack objects in order. */
  getPlaylistTracks: (id: string, allTracks: ScannedTrack[]) => ScannedTrack[];
}

const PlaylistContext = createContext<PlaylistContextProps | undefined>(undefined);

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);

export const PlaylistProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  // Always-current copy, so quick successive changes don't overwrite each other.
  const ref = useRef<Playlist[]>([]);

  useEffect(() => {
    loadPlaylists().then(loaded => {
      ref.current = loaded;
      setPlaylists(loaded);
    });
  }, []);

  const change = useCallback(async (fn: (prev: Playlist[]) => Playlist[]) => {
    ref.current = fn(ref.current);
    setPlaylists(ref.current);
    await savePlaylists(ref.current);
  }, []);

  const createPlaylist = useCallback(
    async (name: string, tracks: ScannedTrack[]) => {
      const playlist: Playlist = {
        id: newId(),
        name: name.trim() || 'New playlist',
        trackIds: tracks.map(t => t.id),
        createdAt: Date.now(),
      };
      await change(prev => [...prev, playlist]);
      return playlist;
    },
    [change],
  );

  const importM3u = useCallback(
    async (m3uPath: string, allTracks: ScannedTrack[]) => {
      const tracks = await parseM3u(m3uPath, allTracks);
      const rawName = m3uPath.replace(/\\/g, '/').split('/').pop() ?? 'Playlist';
      return createPlaylist(rawName.replace(/\.m3u8?$/i, ''), tracks);
    },
    [createPlaylist],
  );

  const addToPlaylist = useCallback(
    (id: string, tracks: ScannedTrack[]) =>
      change(prev => prev.map(p => (p.id === id ? { ...p, trackIds: [...p.trackIds, ...tracks.map(t => t.id)] } : p))),
    [change],
  );

  const renamePlaylist = useCallback(
    (id: string, name: string) => change(prev => prev.map(p => (p.id === id ? { ...p, name: name.trim() } : p))),
    [change],
  );

  const deletePlaylist = useCallback((id: string) => change(prev => prev.filter(p => p.id !== id)), [change]);

  const getPlaylistTracks = useCallback(
    (id: string, allTracks: ScannedTrack[]): ScannedTrack[] => {
      const playlist = playlists.find(p => p.id === id);
      if (!playlist) return [];
      const byId = new Map(allTracks.map(t => [t.id, t]));
      return playlist.trackIds.map(tid => byId.get(tid)).filter(Boolean) as ScannedTrack[];
    },
    [playlists],
  );

  return (
    <PlaylistContext.Provider
      value={{ playlists, importM3u, createPlaylist, addToPlaylist, renamePlaylist, deletePlaylist, getPlaylistTracks }}
    >
      {children}
    </PlaylistContext.Provider>
  );
};

export function usePlaylist() {
  const ctx = useContext(PlaylistContext);
  if (!ctx) throw new Error('usePlaylist must be used within PlaylistProvider');
  return ctx;
}
