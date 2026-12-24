import { media } from '../media.svelte';
import type { SavedServer } from '../servers/db';
import type { QueueItem } from './items';
import { player } from './player.svelte';
import { quality } from './quality.svelte';

const SECONDS = 30;

/** Plays a part of a song without touching the queue. The music waits meanwhile. */
class Preview {
	/** Recording ID */
	current = $state<string>();
	private audio?: HTMLAudioElement;
	private resume = false;
	private end = 0;

	/** Not where others hear the same, or where the music comes from another device. */
	get possible() {
		return player.independent;
	}

	async toggle(server: SavedServer, item: QueueItem) {
		if (this.current === item.recordingId) return this.stop();
		const audio = (this.audio ??= this.create());
		if (!this.current) this.resume = player.playing;
		if (player.playing) player.toggle();
		this.current = item.recordingId;
		await media.prepare(server).catch(() => {});
		if (this.current !== item.recordingId) return;
		// Songs often start quietly.
		const start = item.duration > SECONDS * 2 ? item.duration * 0.3 : 0;
		this.end = start + SECONDS;
		audio.src = quality.url(item);
		audio.currentTime = start;
		audio.volume = player.volume ** 2;
		await audio.play().catch(() => this.current === item.recordingId && this.stop());
	}

	stop() {
		if (!this.current) return;
		this.current = undefined;
		this.audio?.pause();
		this.audio?.removeAttribute('src');
		// Unless someone started something else
		if (this.resume && !player.playing) player.toggle();
		this.resume = false;
	}

	private create() {
		const audio = new Audio();
		audio.addEventListener('ended', () => this.stop());
		audio.addEventListener('timeupdate', () => audio.currentTime > this.end && this.stop());
		return audio;
	}
}

export const preview = new Preview();
