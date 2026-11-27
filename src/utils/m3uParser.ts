import RNFS from 'react-native-fs';
import { Platform } from 'react-native';
import type { ScannedTrack } from './musicScanner';

const SKIP_NAMES = ['Android', 'obb', 'cache', 'System Volume Information'];

/** Recursively scan directories (same set as musicScanner) for .m3u / .m3u8 files. */
async function scanDirForM3u(path: string, visited: Set<string>): Promise<string[]> {
  if (visited.has(path)) return [];
  visited.add(path);
  const results: string[] = [];
  try {
    if (!(await RNFS.exists(path))) return [];
    for (const it of await RNFS.readDir(path)) {
      if (it.name.startsWith('.')) continue;
      if (it.isFile()) {
        const lower = it.name.toLowerCase();
        if (lower.endsWith('.m3u') || lower.endsWith('.m3u8')) results.push(it.path);
      } else if (it.isDirectory()) {
        if (SKIP_NAMES.some(n => it.name.includes(n))) continue;
        results.push(...(await scanDirForM3u(it.path, visited)));
      }
    }
  } catch {}
  return results;
}

/** Returns absolute paths to every .m3u/.m3u8 found in common music directories. */
export async function findM3uFiles(): Promise<string[]> {
  const dirs: string[] = [];
  if (Platform.OS === 'android') {
    if (RNFS.ExternalStorageDirectoryPath) {
      dirs.push(RNFS.ExternalStorageDirectoryPath + '/Music');
      dirs.push(RNFS.ExternalStorageDirectoryPath + '/Download');
      dirs.push(RNFS.ExternalStorageDirectoryPath);
    }
  } else if (Platform.OS === 'ios') {
    dirs.push(RNFS.DocumentDirectoryPath);
  }
  const visited = new Set<string>();
  const all: string[] = [];
  for (const d of dirs) all.push(...(await scanDirForM3u(d, visited)));
  return [...new Set(all)];
}

const norm = (p: string) => p.replace(/\\/g, '/');

/** Resolves "." and ".." segments. */
export function normalizePath(p: string): string {
  const absolute = p.startsWith('/');
  const out: string[] = [];
  for (const seg of norm(p).split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') out.pop();
    else out.push(seg);
  }
  return (absolute ? '/' : '') + out.join('/');
}

/** An M3U line as a path: strips file:// and decodes %20 etc. */
export function lineToPath(line: string): string {
  let p = line.trim();
  if (/^file:\/\//i.test(p)) p = p.replace(/^file:\/\//i, '');
  if (/%[0-9a-f]{2}/i.test(p)) {
    try {
      p = decodeURIComponent(p);
    } catch {}
  }
  return norm(p);
}

/**
 * Matches M3U lines to library tracks, in order. Repeated entries are kept.
 *
 * Matching (first hit wins):
 *   1. exact absolute path
 *   2. path relative to the playlist's folder (resolving ../)
 *   3. the longest trailing part of the path that matches a library file
 *      (so ".../Album A/01 Intro.mp3" isn't confused with "Album B/01 Intro.mp3")
 */
export function matchM3uLines(lines: string[], m3uPath: string, allTracks: ScannedTrack[]): ScannedTrack[] {
  const withPath = allTracks.filter(t => t.path);
  const byPath = new Map(withPath.map(t => [norm(t.path!).toLowerCase(), t]));
  const baseDir = norm(m3uPath).substring(0, norm(m3uPath).lastIndexOf('/'));

  const matched: ScannedTrack[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const p = lineToPath(line);
    const candidates = [p.startsWith('/') ? normalizePath(p) : normalizePath(`${baseDir}/${p}`), normalizePath(p)];
    let track = candidates.map(c => byPath.get(c.toLowerCase())).find(Boolean);
    if (!track) {
      // Longest matching suffix: "a/b/c.mp3" → "b/c.mp3" → "c.mp3"
      const segs = normalizePath(p).split('/').filter(Boolean);
      for (let i = 0; i < segs.length && !track; i++) {
        const suffix = '/' + segs.slice(i).join('/').toLowerCase();
        track = withPath.find(t => norm(t.path!).toLowerCase().endsWith(suffix));
      }
    }
    if (track) matched.push(track);
  }
  return matched;
}

export async function parseM3u(m3uPath: string, allTracks: ScannedTrack[]): Promise<ScannedTrack[]> {
  let content = await RNFS.readFile(m3uPath, 'utf8');
  // Plain .m3u files are often Latin-1 rather than UTF-8; re-read if decoding failed.
  if (!m3uPath.toLowerCase().endsWith('.m3u8') && content.includes('�')) {
    content = atob(await RNFS.readFile(m3uPath, 'base64')); // bytes as Latin-1 characters
  }
  return matchM3uLines(content.split(/\r?\n/), m3uPath, allTracks);
}
