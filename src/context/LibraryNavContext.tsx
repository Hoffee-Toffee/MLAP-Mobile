import React, { createContext, useContext, useMemo, useState } from 'react';
import type { ScannedTrack } from '../utils/musicScanner';
import { albumKeyOf, artistKeyOf } from '../utils/library';

export type LibraryTab = 'Songs' | 'Albums' | 'Artists' | 'Playlists' | 'Folders';

interface LibraryNav {
  tab: LibraryTab;
  setTab: (tab: LibraryTab) => void;
  /** Open album (key from albumKeyOf) or null for the album list. */
  album: string | null;
  setAlbum: (key: string | null) => void;
  artist: string | null;
  setArtist: (key: string | null) => void;
  goToAlbum: (track: ScannedTrack) => void;
  goToArtist: (track: ScannedTrack) => void;
}

const LibraryNavContext = createContext<LibraryNav | undefined>(undefined);

/** Home screen tab + open album/artist, shared so song menus can "Go to Album/Artist". */
export const LibraryNavProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tab, setTab] = useState<LibraryTab>('Songs');
  const [album, setAlbum] = useState<string | null>(null);
  const [artist, setArtist] = useState<string | null>(null);
  const value = useMemo(
    () => ({
      tab,
      setTab,
      album,
      setAlbum,
      artist,
      setArtist,
      goToAlbum: (t: ScannedTrack) => {
        setAlbum(albumKeyOf(t));
        setTab('Albums');
      },
      goToArtist: (t: ScannedTrack) => {
        setArtist(artistKeyOf(t));
        setTab('Artists');
      },
    }),
    [tab, album, artist],
  );
  return <LibraryNavContext.Provider value={value}>{children}</LibraryNavContext.Provider>;
};

export const useLibraryNav = () => {
  const ctx = useContext(LibraryNavContext);
  if (!ctx) throw new Error('useLibraryNav must be used within LibraryNavProvider');
  return ctx;
};
