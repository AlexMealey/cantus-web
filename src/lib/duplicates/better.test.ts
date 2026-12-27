import { expect, it } from 'vitest';
import { better, worthReplacing } from './better';

const flac = (bit_depth: number) => ({ format: 'flac', bitrate: 700, bit_depth, sample_rate: 44100 });
const mp3 = (bitrate: number) => ({ format: 'mp3', bitrate, sample_rate: 44100 });

it('prefers lossless copies, then more detail, then the first', () => {
	expect(better(mp3(320), flac(16))).toBe(1);
	expect(better(flac(16), flac(24))).toBe(1);
	expect(better(mp3(320), mp3(128))).toBe(0);
	expect(better(mp3(320), mp3(320))).toBe(0);
});

it('replaces files only for a clear gain', () => {
	const opus = { format: 'opus', bitrate: 160, sample_rate: 48000 };
	expect(worthReplacing(flac(16), opus)).toBe(true);
	expect(worthReplacing(flac(24), flac(16))).toBe(true);
	expect(worthReplacing(flac(16), flac(16))).toBe(false);
	expect(worthReplacing(mp3(320), flac(16))).toBe(false);
	expect(worthReplacing(mp3(320), opus)).toBe(false);
	expect(worthReplacing(mp3(320), mp3(128))).toBe(true);
	expect(worthReplacing(mp3(256), mp3(245))).toBe(false);
});
