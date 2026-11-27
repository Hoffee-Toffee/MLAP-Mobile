jest.mock('react-native-fs', () => ({}));

import { matchM3uLines, normalizePath, lineToPath } from '../src/utils/m3uParser';

const t = (path: string) => ({ id: path, path, title: path.split('/').pop() });
const lib = [
  t('/storage/emulated/0/Music/Album A/01 Intro.mp3'),
  t('/storage/emulated/0/Music/Album B/01 Intro.mp3'),
  t('/storage/emulated/0/Music/Album B/02 Song.mp3'),
  t('/storage/emulated/0/Music/Café/03 Été.mp3'),
];
const m3u = '/storage/emulated/0/Music/Playlists/mix.m3u';
const titles = (lines: string[]) => matchM3uLines(lines, m3u, lib).map(x => x.path);

describe('m3u matching', () => {
  it('resolves ../ relative paths (was: fell back to filename and could pick the wrong album)', () => {
    expect(titles(['../Album B/01 Intro.mp3'])).toEqual(['/storage/emulated/0/Music/Album B/01 Intro.mp3']);
  });

  it('prefers the most specific matching suffix for foreign absolute paths', () => {
    expect(titles(['C:\\Users\\me\\Music\\Album B\\01 Intro.mp3'])).toEqual([
      '/storage/emulated/0/Music/Album B/01 Intro.mp3',
    ]);
  });

  it('handles file:// URIs and %-encoding', () => {
    expect(titles(['file:///storage/emulated/0/Music/Caf%C3%A9/03%20%C3%89t%C3%A9.mp3'])).toEqual([
      '/storage/emulated/0/Music/Café/03 Été.mp3',
    ]);
  });

  it('keeps repeated entries and skips comments', () => {
    expect(titles(['#EXTM3U', '#EXTINF:1,x', '../Album B/02 Song.mp3', '../Album B/02 Song.mp3'])).toHaveLength(2);
  });

  it('normalises paths', () => {
    expect(normalizePath('/a/b/../c/./d.mp3')).toBe('/a/c/d.mp3');
    expect(lineToPath('file:///x%20y.mp3')).toBe('/x y.mp3');
  });
});
