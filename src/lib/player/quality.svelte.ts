import { media } from '../media.svelte';
import { load, save } from '../preferences';
import type { QueueItem } from './items';

/** What a device plays in its original quality. A song's own choice counts more than its album's. */
export type Choices = { always: boolean; songs: Record<string, boolean>; albums: string[] };
type Item = Pick<QueueItem, 'recordingId' | 'albumId'>;

const PREFERENCES = 'cantus.quality';

export const wantsOriginal = ({ always, songs, albums }: Choices, { recordingId, albumId }: Item) =>
	always || (songs[recordingId] ?? albums.includes(albumId));

/** Some browsers, such as Safari on older iPhones, cannot. */
const playsOpus = () => typeof document !== 'undefined' && !!document.createElement('audio').canPlayType('audio/ogg; codecs=opus');

class Quality {
	private choices = $state.raw(load<Choices>(PREFERENCES, { always: false, songs: {}, albums: [] }));
	/** Whether smaller files are of any use here */
	readonly supported = playsOpus();

	get always() {
		return this.choices.always;
	}

	original(item: Item) {
		return wantsOriginal(this.choices, item);
	}

	/** Whether the smaller file is streamed */
	small(item: QueueItem) {
		return this.supported && !!item.audio.small_size && !this.original(item);
	}

	url(item: QueueItem) {
		return media.url(this.small(item) ? 'small' : 'audio', item.audioId);
	}

	setAlways(always: boolean) {
		this.set({ always });
	}

	setSong(id: string, original: boolean) {
		this.set({ songs: { ...this.choices.songs, [id]: original } });
	}

	hasAlbum(id: string) {
		return this.choices.albums.includes(id);
	}

	/** The songs forget their own choices, so that all of them follow. */
	setAlbum(id: string, original: boolean, songIds: string[]) {
		const songs = Object.fromEntries(Object.entries(this.choices.songs).filter(([song]) => !songIds.includes(song)));
		const others = this.choices.albums.filter((other) => other !== id);
		this.set({ songs, albums: original ? [...others, id] : others });
	}

	private set(change: Partial<Choices>) {
		this.choices = { ...this.choices, ...change };
		save(PREFERENCES, this.choices);
	}
}

export const quality = new Quality();
