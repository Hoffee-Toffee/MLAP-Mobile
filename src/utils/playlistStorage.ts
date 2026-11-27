import AsyncStorage from '@react-native-async-storage/async-storage';

const PLAYLISTS_KEY = 'mlap_playlists_v1';

export interface Playlist {
  id: string;
  name: string;
  /** ScannedTrack ids, in order */
  trackIds: string[];
  createdAt: number;
}

export async function loadPlaylists(): Promise<Playlist[]> {
  try {
    const raw = await AsyncStorage.getItem(PLAYLISTS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as Playlist[];
  } catch {
    return [];
  }
}

export async function savePlaylists(playlists: Playlist[]): Promise<void> {
  await AsyncStorage.setItem(PLAYLISTS_KEY, JSON.stringify(playlists));
}
