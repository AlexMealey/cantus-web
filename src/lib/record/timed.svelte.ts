import { fetched } from '../fetched.svelte';
import { lineAt, parseLrc } from '../lyrics/lrc';
import { getLyrics } from '../offline/library';
import { player } from '../player/player.svelte';

/** Only lyrics with times fit on a screen across the room, since nobody scrolls there. */
export function timedLyrics(id: () => string) {
	const loaded = fetched(() => getLyrics(id()));
	const lines = $derived(parseLrc(loaded.data?.text ?? ''));
	const at = $derived(lines ? lineAt(lines, player.position) : -1);
	return {
		get lines() {
			return lines;
		},
		/** Why there are none, once that is known */
		get missing() {
			if (lines || !(loaded.data || loaded.error)) return '';
			return loaded.data?.text ? 'The lyrics of this song have no times.' : 'No lyrics';
		},
		/** The current line and those around it */
		around(steps: number[]) {
			return steps.map((step) => ({ step, index: at + step, text: lines?.[at + step]?.text })).filter(({ text }) => text !== undefined);
		}
	};
}
