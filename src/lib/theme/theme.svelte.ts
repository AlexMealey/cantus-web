import { media } from '../media.svelte';
import { player } from '../player/player.svelte';
import { load, save } from '../preferences';
import { readable, striking } from './colour';

export type AccentSource = 'colour' | 'artwork' | 'playlist';
const KEY = 'cantus.theme';
export const LIME = '#c8dc55';

/** This device's accent colour. */
class Theme {
	private saved = $state.raw(load(KEY, { source: 'colour' as AccentSource, colour: LIME }));
	private artwork = $state.raw<{ coverId: string; colour?: string }>();

	get source() {
		return this.saved.source;
	}

	get colour() {
		return this.saved.colour;
	}

	set(change: Partial<{ source: AccentSource; colour: string }>) {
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
		const coverId = $derived(this.source === 'artwork' ? player.current?.coverId : undefined);
		$effect(() => {
			const url = coverId && media.url('images', coverId);
			if (url) void this.readArtwork(coverId, url).catch(() => {}); // The chosen colour stays.
		});
	}

	private async readArtwork(coverId: string, url: string) {
		const response = await fetch(url);
		if (!response.ok) return;
		const size = 32;
		const bitmap = await createImageBitmap(await response.blob());
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = size;
		const context = canvas.getContext('2d')!;
		context.drawImage(bitmap, 0, 0, size, size);
		bitmap.close();
		const colour = striking(context.getImageData(0, 0, size, size).data);
		if (player.current?.coverId === coverId) this.artwork = { coverId, colour };
	}
}

export const theme = new Theme();
