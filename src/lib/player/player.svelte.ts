import { media } from '../media.svelte';
import type { SavedServer } from '../servers/db';

export type QueueItem = {
	/** Place on an album */
	id: string;
	audioId: string;
	title: string;
	artists: string;
	album: string;
	albumId: string;
	coverId?: string | null;
	duration: number;
};

class Player {
	queue = $state.raw<QueueItem[]>([]);
	index = $state(0);
	playing = $state(false);
	position = $state(0);
	error = $state('');
	private server?: SavedServer;
	private audio?: HTMLAudioElement;
	private preload?: HTMLAudioElement;
	private recovered = false;

	get current(): QueueItem | undefined {
		return this.queue[this.index];
	}

	async play(server: SavedServer, queue: QueueItem[], index = 0) {
		this.server = server;
		this.queue = queue;
		await this.open(index);
	}

	toggle() {
		if (!this.audio) return;
		if (this.playing) this.audio.pause();
		else if (this.error) void this.open(this.index, this.position);
		else void this.start();
	}

	next() {
		if (this.index + 1 < this.queue.length) void this.open(this.index + 1);
	}

	/** Goes back to the start of the song first, like most players. */
	previous() {
		if (this.position > 3 || this.index === 0) this.seek(0);
		else void this.open(this.index - 1);
	}

	seek(seconds: number) {
		if (!this.audio) return;
		this.position = seconds;
		this.audio.currentTime = seconds;
	}

	stop() {
		this.queue = [];
		this.index = this.position = 0;
		this.playing = false;
		this.error = '';
		this.server = undefined;
		for (const element of [this.audio, this.preload]) {
			element?.pause();
			element?.removeAttribute('src');
		}
		if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
	}

	private async open(index: number, position = 0) {
		const item = this.queue[index];
		if (!item || !this.server) return;
		const audio = (this.audio ??= this.createAudio());
		this.index = index;
		this.position = position;
		this.error = '';
		this.recovered = false;
		// Usually ready at once: a delay here could make a locked phone stop playback.
		if (!media.url('audio', item.audioId)) await media.prepare(this.server).catch(() => {});
		if (this.current !== item) return;
		audio.src = media.url('audio', item.audioId);
		if (position) audio.currentTime = position;
		this.describe(item);
		await this.start();
		void media.prepare(this.server).catch(() => {});
	}

	private async start() {
		try {
			await this.audio!.play();
		} catch (error) {
			// Another song was chosen, or the browser wants a tap first. Loading problems raise an "error" event.
			if ((error as Error).name === 'NotAllowedError') this.playing = false;
		}
	}

	private createAudio() {
		const audio = new Audio();
		audio.addEventListener('play', () => (this.playing = true));
		audio.addEventListener('pause', () => (this.playing = false));
		audio.addEventListener('ended', () => {
			this.next();
		});
		audio.addEventListener('timeupdate', () => {
			if (!audio.seeking && !this.error) this.position = audio.currentTime;
			this.preloadNext(audio);
		});
		audio.addEventListener('error', () => void this.recover());
		if ('mediaSession' in navigator) {
			const session = navigator.mediaSession;
			session.setActionHandler('play', () => void this.start());
			session.setActionHandler('pause', () => audio.pause());
			session.setActionHandler('nexttrack', () => this.next());
			session.setActionHandler('previoustrack', () => this.previous());
			session.setActionHandler('seekto', ({ seekTime }) => this.seek(seekTime ?? 0));
		}
		return audio;
	}

	/** Loads the next song into the browser's cache shortly before it is needed. */
	private preloadNext(audio: HTMLAudioElement) {
		const next = this.queue[this.index + 1];
		if (!next || audio.duration - audio.currentTime > 20) return;
		const url = media.url('audio', next.audioId);
		this.preload ??= new Audio();
		if (this.preload.src === url) return;
		this.preload.preload = 'auto';
		this.preload.src = url;
	}

	/** After a long pause the address may have expired, or the server restarted. Tries once with a new one. */
	private async recover() {
		const item = this.current;
		const audio = this.audio!;
		if (!item || !this.server || !audio.getAttribute('src')) return;
		const position = this.position;
		if (!this.recovered) {
			this.recovered = true;
			try {
				await media.prepare(this.server, true);
				if (this.current !== item) return;
				audio.src = media.url('audio', item.audioId);
				audio.currentTime = position;
				await this.start();
				return;
			} catch {
				// Explained below.
			}
		}
		if (this.current !== item) return;
		this.playing = false;
		this.error = navigator.onLine ? 'This song could not be played.' : 'You are offline.';
	}

	private describe(item: QueueItem) {
		if (!('mediaSession' in navigator)) return;
		const cover = item.coverId && media.url('images', item.coverId);
		navigator.mediaSession.metadata = new MediaMetadata({
			title: item.title,
			artist: item.artists,
			album: item.album,
			artwork: cover ? [{ src: cover }] : []
		});
	}
}

export const player = new Player();
