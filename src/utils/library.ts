import type { ScannedTrack } from './musicScanner';

export const UNKNOWN_ALBUM = 'Unknown album';
export const UNKNOWN_ARTIST = 'Unknown artist';
export const VARIOUS_ARTISTS = 'Various artists';

/** Groups by MediaStore album id when known, so different albums with the same name stay separate. */
export const albumKeyOf = (t: ScannedTrack) => (t.album ? `${t.albumId ?? ''}|${t.album}` : '|');
export const artistKeyOf = (t: ScannedTrack) => t.artist ?? '';

/** Album order: disc, then track number, then title. */
export const compareAlbumOrder = (a: ScannedTrack, b: ScannedTrack) =>
  (a.discNumber ?? 1) - (b.discNumber ?? 1) ||
  (a.trackNumber ?? 9999) - (b.trackNumber ?? 9999) ||
  (a.title ?? '').localeCompare(b.title ?? '');

export const compareTitle = (a: ScannedTrack, b: ScannedTrack) => (a.title ?? '').localeCompare(b.title ?? '');

export type AlbumGroup = { key: string; name: string; artist?: string; tracks: ScannedTrack[] };
export type ArtistGroup = { key: string; name: string; albums: number; tracks: ScannedTrack[] };

export function groupAlbums(tracks: ScannedTrack[]): AlbumGroup[] {
  const map = new Map<string, AlbumGroup>();
  for (const t of tracks) {
    const key = albumKeyOf(t);
    let g = map.get(key);
    if (!g) map.set(key, (g = { key, name: t.album ?? UNKNOWN_ALBUM, artist: t.artist, tracks: [] }));
    if (!g.artist && t.artist) g.artist = t.artist;
    else if (t.artist && g.artist !== t.artist) g.artist = VARIOUS_ARTISTS;
    g.tracks.push(t);
  }
  const groups = [...map.values()];
  groups.forEach(g => g.tracks.sort(compareAlbumOrder));
  // Known albums alphabetically, "Unknown album" last.
  return groups.sort((a, b) => Number(a.key === '|') - Number(b.key === '|') || a.name.localeCompare(b.name));
}

export function groupArtists(tracks: ScannedTrack[]): ArtistGroup[] {
  const map = new Map<string, { key: string; name: string; albums: Set<string>; tracks: ScannedTrack[] }>();
  for (const t of tracks) {
    const key = artistKeyOf(t);
    let g = map.get(key);
    if (!g) map.set(key, (g = { key, name: t.artist ?? UNKNOWN_ARTIST, albums: new Set(), tracks: [] }));
    if (t.album) g.albums.add(albumKeyOf(t));
    g.tracks.push(t);
  }
  return [...map.values()]
    .map(g => ({
      key: g.key,
      name: g.name,
      albums: g.albums.size,
      // By album, then album order.
      tracks: g.tracks.sort((a, b) => (a.album ?? '￿').localeCompare(b.album ?? '￿') || compareAlbumOrder(a, b)),
    }))
    .sort((a, b) => Number(a.key === '') - Number(b.key === '') || a.name.localeCompare(b.name));
}
