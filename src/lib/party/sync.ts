import type { Schemas } from '../api/client';

export type Timeline = Pick<Schemas['PartyState'], 'playing' | 'waiting' | 'position_ms' | 'since_ms'>;

/**
 * How far apart devices may be, in seconds. Every correction can be heard, so music that
 * plays is left alone within this. Devices line up while they are silent instead.
 */
export const SLACK = 1;
/** Someone who listens along only hears of a song once it has started elsewhere. */
export const SLACK_ALONG = 3;
/** Close enough for a start */
export const ON_TIME = 0.1;

/** Where in the song everyone should be at a moment of the server's clock. */
export function positionAt({ playing, waiting, position_ms, since_ms }: Timeline, time: number) {
	const passed = playing && !waiting ? Math.max(0, time - since_ms) : 0;
	return (position_ms + passed) / 1000;
}

/** Where to go before starting, or nothing to start from here. A late start plays the beginning instead of skipping it. */
export function startFrom(at: number, target: number, { slack, along, lead }: { slack: number; along: boolean; lead: number }) {
	const enough = along || at < 0.05 ? slack : ON_TIME;
	if (Math.abs(at - target) <= enough) return;
	return target <= slack ? 0 : target + lead;
}

/** Whether a song that plays here is about to end, while the others have gone on to another one or to its start. */
export function isFinishing(at: number, duration: number, target: number, { slack, same }: { slack: number; same: boolean }) {
	if (!(duration - at <= slack)) return false;
	return !same || (at - target > slack && target < 2 * slack);
}
