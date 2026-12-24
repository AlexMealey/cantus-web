import { createHash } from 'node:crypto';

function crc(bytes: Uint8Array, width: 8 | 16, polynomial: number) {
	const [top, mask] = [1 << (width - 1), (1 << width) - 1];
	let value = 0;
	for (const byte of bytes) {
		value ^= byte << (width - 8);
		for (let bit = 0; bit < 8; bit++) value = (value & top ? (value << 1) ^ polynomial : value << 1) & mask;
	}
	return value;
}

/** Writes 16-bit mono FLAC without compressing it, so that tests can make their own music. */
export function flac(samples: Float32Array, rate: 44100 | 48000, tags: Record<string, string> = {}): Buffer {
	const SIZE = 4096;
	const pcm = Buffer.alloc(samples.length * 2);
	samples.forEach((sample, i) => pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32767), i * 2));

	const info = Buffer.alloc(34);
	info.writeUInt16BE(SIZE, 0);
	info.writeUInt16BE(SIZE, 2);
	// 20 bits rate, 3 bits channels - 1, 5 bits depth - 1, 36 bits length
	info.writeBigUInt64BE((BigInt(rate) << 44n) | (15n << 36n) | BigInt(samples.length), 10);
	createHash('md5').update(pcm).digest().copy(info, 18);

	const sized = (text: string) => {
		const bytes = Buffer.from(text);
		const size = Buffer.alloc(4);
		size.writeUInt32LE(bytes.length);
		return Buffer.concat([size, bytes]);
	};
	const count = Buffer.alloc(4);
	count.writeUInt32LE(Object.keys(tags).length);
	const comments = Buffer.concat([sized('test'), count, ...Object.entries(tags).map(([name, value]) => sized(`${name}=${value}`))]);
	const head = Buffer.from([0x84, 0, comments.length >> 8, comments.length & 255]);
	const parts = [Buffer.from('fLaC'), Buffer.from([0, 0, 0, 34]), info, head, comments];
	for (let start = 0, number = 0; start < samples.length; start += SIZE, number++) {
		const length = Math.min(SIZE, samples.length - start);
		// The frame number is written like a character in UTF-8.
		const coded = Buffer.from(String.fromCodePoint(number));
		const header = Buffer.from([0xff, 0xf8, 0x70 | (rate === 44100 ? 9 : 10), 0x08, ...coded, (length - 1) >> 8, (length - 1) & 255]);
		const body = Buffer.alloc(length * 2);
		for (let i = 0; i < length; i++) body.writeInt16BE(pcm.readInt16LE((start + i) * 2), i * 2);
		const frame = Buffer.concat([header, Buffer.from([crc(header, 8, 0x07), 0x02]), body]);
		const check = Buffer.alloc(2);
		check.writeUInt16BE(crc(frame, 16, 0x8005));
		parts.push(frame, check);
	}
	return Buffer.concat(parts);
}

/** Made-up music that depends only on the seed, whatever the rate and volume. */
export function melody(seed: number, rate: number, { seconds = 14, volume = 1, noise = 0 } = {}): Float32Array {
	const next = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
	const samples = new Float32Array(seconds * rate);
	for (let start = 0; start < seconds; start += 0.15 + next() * 0.3) {
		const [pitch, loud] = [110 * 2 ** (Math.floor(next() * 36) / 12), 0.05 + next() * 0.1];
		const from = Math.floor(start * rate);
		for (let i = 0; i < rate && from + i < samples.length; i++) {
			const t = i / rate;
			for (let n = 1; n < 6; n++) samples[from + i] += (loud / n) * Math.exp(-4 * t) * Math.sin(2 * Math.PI * pitch * n * t);
		}
	}
	return samples.map((sample) => sample * volume + (Math.random() - 0.5) * noise);
}
