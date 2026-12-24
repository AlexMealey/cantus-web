import { MediaQuery } from 'svelte/reactivity';
import { media } from '../media.svelte';
import { player } from '../player/player.svelte';
import { load, save } from '../preferences';
import { pixelsOf, readable, striking } from './colour';

export type AccentSource = 'colour' | 'artwork' | 'playlist';
const KEY = 'cantus.theme';
export const DEFAULT_ACCENT = '#ff7d5c';
/** The default before `version` 1, which was saved along with other choices */
const OLD_DEFAULT = '#c8dc55';

function restore() {
	const saved = load(KEY, { source: 'colour' as AccentSource, colour: DEFAULT_ACCENT, glass: null as boolean | null, version: 0 });
	return { ...saved, colour: !saved.version && saved.colour === OLD_DEFAULT ? DEFAULT_ACCENT : saved.colour, version: 1 };
}

/** This device's accent colour. */
class Theme {
	private saved = $state.raw(restore());
	private opaque = new MediaQuery('prefers-reduced-transparency: reduce');
	private artwork = $state.raw<{ coverId: string; colour?: string }>();

	get source() {
		return this.saved.source;
	}

	get colour() {
		return this.saved.colour;
	}

	/** Whether bars and pills are see-through. Follows the device until someone chooses. */
	get glass() {
		return this.saved.glass ?? !this.opaque.current;
	}

	set(change: Partial<{ source: AccentSource; colour: string; glass: boolean }>) {
		this.saved = { ...this.saved, ...change };
		save(KEY, this.saved);
	}

	/** Falls back to the chosen colour when the song offers none. */
	get accent() {
		const song = player.current;
		let colour: string | null | undefined;
		if (this.source === 'playlist') colour = song?.accent;
		if (this.source === 'artwork' && song && this.artwork?.coverId === song.coverId) colour = this.artwork?.colour;
		return readable(colour ?? this.colour);
	}

	/** Call from one component; keeps the page in the current colour. */
	follow() {
		$effect(() => document.documentElement.style.setProperty('--accent', this.accent));
		$effect(() => void document.documentElement.toggleAttribute('data-glass', this.glass));
		const coverId = $derived(this.source === 'artwork' ? player.current?.coverId : undefined);
		$effect(() => {
			const url = coverId && media.url('images', coverId);
			if (url) void this.readArtwork(coverId, url).catch(() => {}); // The chosen colour stays.
		});
	}

	private async readArtwork(coverId: string, url: string) {
		const colour = striking(await pixelsOf(url));
		if (player.current?.coverId === coverId) this.artwork = { coverId, colour };
	}
}

export const theme = new Theme();
