import type { Schemas } from '../api/client';

export type Timeline = Pick<Schemas['PartyState'], 'playing' | 'waiting' | 'position_ms' | 'since_ms'>;

/** Further off than this, only jumping helps. Everything here is in seconds. */
const JUMP = 0.2;
/** Differences nobody hears */
const NOTICED = 0.03;
const SETTLED = 0.01;
/** Changes of speed stay below what sounds odd. */
const MOST = 0.05;

/** Where in the song everyone should be at a moment of the server's clock. */
export function positionAt({ playing, waiting, position_ms, since_ms }: Timeline, time: number) {
	const passed = playing && !waiting ? Math.max(0, time - since_ms) : 0;
	return (position_ms + passed) / 1000;
}

/** What to do when this far ahead (or behind, if negative): a playback speed, or a jump. */
export function correct(drift: number, speed: number): number | 'jump' {
	const off = Math.abs(drift);
	if (off > JUMP) return 'jump';
	// Once at it, it goes on until it is right, instead of switching to and fro.
	if (off < (speed === 1 ? NOTICED : SETTLED)) return 1;
	const change = Math.min(MOST, Math.max(0.01, off / 2));
	return Math.round((1 - Math.sign(drift) * change) * 100) / 100;
}
