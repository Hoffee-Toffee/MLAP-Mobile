/// <reference types="node" />
// A fake file system that serves a generated ID3 tag.
let mockFile: Buffer = Buffer.alloc(0);
jest.mock('react-native-fs', () => ({
  read: async (_path: string, length: number, position: number) =>
    mockFile.subarray(position, position + length).toString('base64'),
}));
(global as any).atob = (b64: string) => Buffer.from(b64, 'base64').toString('latin1');

import { readReplayGainDb } from '../src/utils/replayGain';

const synchsafe = (n: number) => Buffer.from([(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f]);
const frame = (id: string, body: Buffer, v4: boolean) => {
  const h = Buffer.alloc(10);
  h.write(id, 0, 'latin1');
  if (v4) synchsafe(body.length).copy(h, 4);
  else h.writeUInt32BE(body.length, 4);
  return Buffer.concat([h, body]);
};
const tag = (frames: Buffer[], version: number) => {
  const body = Buffer.concat(frames);
  return Buffer.concat([Buffer.from('ID3'), Buffer.from([version, 0, 0]), synchsafe(body.length), body, Buffer.alloc(2000)]);
};
const txxx = (desc: string, value: string) => Buffer.from(`\x00${desc}\x00${value}`, 'latin1');
const bigArt = Buffer.concat([Buffer.from('\x00image/jpeg\x00\x03\x00', 'latin1'), Buffer.alloc(50_000, 7)]);

describe('readReplayGainDb', () => {
  it('finds the gain after large embedded artwork (was: gave up after 16 KB)', async () => {
    for (const v4 of [false, true]) {
      mockFile = tag([frame('APIC', bigArt, v4), frame('TXXX', txxx('REPLAYGAIN_TRACK_GAIN', '-7.25 dB'), v4)], v4 ? 4 : 3);
      await expect(readReplayGainDb('x.mp3')).resolves.toBe(-7.25);
    }
  });

  it('returns null without a tag or without the frame', async () => {
    mockFile = Buffer.from('not an mp3 at all');
    await expect(readReplayGainDb('x.mp3')).resolves.toBeNull();
    mockFile = tag([frame('TXXX', txxx('SOMETHING_ELSE', '1'), false)], 3);
    await expect(readReplayGainDb('x.mp3')).resolves.toBeNull();
  });
});
