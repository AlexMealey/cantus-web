import type { QueueItem } from '#lib/player/items.js';
import type { Pressing } from '../change.svelte.js';
import type { Settings, Shown } from '../settings.js';

export type SceneProps = {
	song?: QueueItem;
	/** The record of that song */
	pressing: Pressing;
	/** The most striking colour of the cover, if it has any */
	colour?: string;
	playing: boolean;
	/** From 0 to 1 */
	progress: number;
	settings: Settings;
	shown: Shown;
	/** Whether there is anything to write */
	words: boolean;
};
