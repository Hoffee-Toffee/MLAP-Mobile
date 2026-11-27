import RNFS from 'react-native-fs';

const MAX_TAG_BYTES = 8 * 1024 * 1024;

const synchsafe = (b: string, at: number) =>
  (b.charCodeAt(at) & 0x7f) * 2097152 +
  (b.charCodeAt(at + 1) & 0x7f) * 16384 +
  (b.charCodeAt(at + 2) & 0x7f) * 128 +
  (b.charCodeAt(at + 3) & 0x7f);

const be32 = (b: string, at: number) =>
  b.charCodeAt(at) * 16777216 + b.charCodeAt(at + 1) * 65536 + b.charCodeAt(at + 2) * 256 + b.charCodeAt(at + 3);

const be24 = (b: string, at: number) => b.charCodeAt(at) * 65536 + b.charCodeAt(at + 1) * 256 + b.charCodeAt(at + 2);

/**
 * Reads REPLAYGAIN_TRACK_GAIN (dB) from a file's ID3v2 tag, or null if absent.
 *
 * Reads the whole tag (its size is in the header). The previous version read
 * only the first 16 KB, so embedded album art — usually larger than that and
 * stored before the ReplayGain frame — made it stop early and return null.
 * Handles ID3v2.2 (3-char frames), v2.3 and v2.4 (synchsafe sizes), and skips
 * the extended header.
 */
export async function readReplayGainDb(path: string): Promise<number | null> {
  try {
    const head = atob(await RNFS.read(path, 10, 0, 'base64'));
    if (head.length < 10 || head.slice(0, 3) !== 'ID3') return null;
    const major = head.charCodeAt(3);
    const flags = head.charCodeAt(5);
    const tagSize = synchsafe(head, 6);
    const bin = atob(await RNFS.read(path, Math.min(10 + tagSize, MAX_TAG_BYTES), 0, 'base64'));
    const tagEnd = Math.min(10 + tagSize, bin.length);

    let offset = 10;
    if (flags & 0x40 && major >= 3) {
      // Extended header: v2.4 size includes itself (synchsafe); v2.3 excludes its 4 size bytes.
      offset += major >= 4 ? synchsafe(bin, 10) : be32(bin, 10) + 4;
    }

    const idLen = major === 2 ? 3 : 4;
    const headerLen = major === 2 ? 6 : 10;
    const txxx = major === 2 ? 'TXX' : 'TXXX';

    while (offset + headerLen <= tagEnd) {
      const frameId = bin.slice(offset, offset + idLen);
      if (frameId.charCodeAt(0) === 0) break; // padding
      const frameSize =
        major === 2 ? be24(bin, offset + 3) : major >= 4 ? synchsafe(bin, offset + 4) : be32(bin, offset + 4);
      const frameStart = offset + headerLen;
      if (frameSize <= 0 || frameStart + frameSize > tagEnd) break;

      if (frameId === txxx && frameSize >= 2) {
        const value = parseTxxx(bin, frameStart, frameSize);
        if (value && value.desc.toUpperCase() === 'REPLAYGAIN_TRACK_GAIN') {
          const match = value.text.match(/([+-]?\d+(?:\.\d+)?)/);
          if (match) return parseFloat(match[1]);
        }
      }
      offset = frameStart + frameSize;
    }
    return null;
  } catch {
    return null;
  }
}

function parseTxxx(bin: string, start: number, size: number): { desc: string; text: string } | null {
  const encoding = bin.charCodeAt(start);
  const wide = encoding === 1 || encoding === 2; // UTF-16: 2-byte null terminator
  const end = start + size;
  let i = start + 1;
  while (i < end) {
    if (!wide && bin.charCodeAt(i) === 0) break;
    if (wide && i + 1 < end && bin.charCodeAt(i) === 0 && bin.charCodeAt(i + 1) === 0) break;
    i += wide ? 2 : 1;
  }
  const strip = (s: string) => s.replace(/\x00/g, '').replace(/^﻿|^\xFF\xFE|^\xFE\xFF/, '').trim();
  const desc = strip(bin.slice(start + 1, i));
  const text = strip(bin.slice(i + (wide ? 2 : 1), end));
  return { desc, text };
}

/**
 * Converts a ReplayGain dB offset to a linear volume multiplier.
 * Boosts are capped (default 6 dB) to avoid clipping. Note playback volume
 * can't exceed 100%, so boosts only take effect below full volume.
 */
export function replayGainToMultiplier(gainDb: number, maxBoostDb = 6): number {
  const clamped = Math.min(gainDb, maxBoostDb);
  return Math.pow(10, clamped / 20);
}
