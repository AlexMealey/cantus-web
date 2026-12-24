import { load, save } from '../preferences';

export type Background = 'cover' | 'lamp' | 'drift' | 'plain';
export type Vinyl = 'black' | 'cover' | 'coloured' | 'clear';

const defaults = {
	background: 'cover' as Background,
	backgroundColour: '#2a1c16',
	vinyl: 'black' as Vinyl,
	vinylColour: '#b0413e',
	rpm: 33 as 33 | 45,
	title: true,
	clock: false,
	progress: true,
	next: false,
	lyrics: false,
	grain: true,
	dust: true,
	flicker: false,
	crackle: false
};
export type Settings = typeof defaults;
const KEY = 'cantus.record';

/** How the record view looks on this device. */
class Look {
	private saved = $state.raw<Settings>(load(KEY, defaults));

	get now() {
		return this.saved;
	}

	set(change: Partial<Settings>) {
		this.saved = { ...this.saved, ...change };
		save(KEY, this.saved);
	}

	reset() {
		this.set(defaults);
	}
}

export const look = new Look();
