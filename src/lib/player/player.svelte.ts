import { names } from '../format';
import { media } from '../media.svelte';
import { downloads } from '../offline/downloads.svelte';
import { load, save } from '../preferences';
import type { SavedServer } from '../servers/db';
import type { QueueItem } from './items';
import * as queues from './queue';
import type { Loop, Queue } from './queue';

/** What a device remembers between visits. */
type Preferences = { shuffle: boolean; loop: Loop; volume: number; muted: boolean };
const PREFERENCES = 'cantus.player';
const loops: Loop[] = ['off', 'all', 'one'];

class Player {
	queue = $state.raw<Queue<QueueItem>>(queues.emptyQueue());
	playing = $state(false);
	position = $state(0);
	error = $state('');
	private preferences = $state.raw(load<Preferences>(PREFERENCES, { shuffle: false, loop: 'off', volume: 1, muted: false }));
	private server?: SavedServer;
	private audio?: HTMLAudioElement;
	private preload?: HTMLAudioElement;
	private recovered = false;

	get current(): QueueItem | undefined {
		return this.queue.items[this.queue.index];
	}

	get shuffle() {
		return this.preferences.shuffle;
	}

	get loop() {
		return this.preferences.loop;
	}

	get volume() {
		return this.preferences.volume;
	}

	get muted() {
		return this.preferences.muted;
	}

	get hasNext() {
		return this.loop !== 'off' || this.queue.index + 1 < this.queue.items.length;
	}

	/** Without an index it starts at the beginning, or anywhere when shuffling. */
	async play(server: SavedServer, items: QueueItem[], index?: number) {
		if (!items.length) return;
		this.server = server;
		// Copies, because the same song can be queued twice.
		await this.open(queues.startQueue(items.map((item) => ({ ...item })), index, this.shuffle));
	}

	/** Adds songs after the current one, or at the end. Starts playing if nothing was queued. */
	enqueue(server: SavedServer, items: QueueItem[], where: 'next' | 'end') {
		if (!this.current) return void this.play(server, items, 0);
		this.queue = queues.insert(this.queue, items.map((item) => ({ ...item })), where);
	}

	jump(index: number) {
		void this.open({ ...this.queue, index });
	}

	move(from: number, to: number) {
		this.queue = queues.moveInQueue(this.queue, from, to, this.shuffle);
	}

	/** Takes songs off the queue. Stops if the current one is among them. */
	remove(unwanted: (item: QueueItem) => boolean) {
		if (this.current && unwanted(this.current)) this.stop();
		else this.queue = queues.discard(this.queue, unwanted);
	}

	toggleShuffle() {
		this.prefer({ shuffle: !this.shuffle });
		this.queue = queues.reorder(this.queue, this.shuffle);
	}

	/** Off, all songs, this song, and round again. */
	cycleLoop() {
		this.prefer({ loop: loops[(loops.indexOf(this.loop) + 1) % loops.length] });
	}

	setVolume(volume: number) {
		this.prefer({ volume, muted: false });
	}

	toggleMuted() {
		// Unmuting at zero would change nothing anyone can hear.
		this.prefer(this.muted || this.volume > 0 ? { muted: !this.muted } : { volume: 0.5, muted: false });
	}

	private prefer(change: Partial<Preferences>) {
		this.preferences = { ...this.preferences, ...change };
		save(PREFERENCES, this.preferences);
		this.applyPreferences();
	}

	private applyPreferences() {
		if (!this.audio) return;
		// The browser repeats one song without a gap, also on a locked phone.
		this.audio.loop = this.loop === 'one';
		this.audio.muted = this.muted;
		this.audio.volume = this.volume ** 2; // Closer to how loudness is heard.
	}

	toggle() {
		if (!this.audio) return;
		if (this.playing) this.audio.pause();
		else if (this.error) void this.open(this.queue, this.position);
		else void this.start();
	}

	next() {
		let queue = queues.following(this.queue, this.loop, this.shuffle);
		// Without a connection, only downloaded songs can follow.
		for (let tries = this.queue.items.length; queue && tries && !navigator.onLine; tries--) {
			if (downloads.has(queue.items[queue.index].audioId)) break;
			queue = queues.following(queue, this.loop, this.shuffle);
		}
		if (queue) void this.open(queue);
	}

	/** Goes back to the start of the song first, like most players. */
	previous() {
		const { items, index } = this.queue;
		if (this.position > 3) this.seek(0);
		else if (index > 0) this.jump(index - 1);
		else if (this.loop !== 'off') this.jump(items.length - 1);
		else this.seek(0);
	}

	seek(seconds: number) {
		if (!this.audio) return;
		this.position = seconds;
		this.audio.currentTime = seconds;
	}

	stop() {
		this.queue = queues.emptyQueue();
		this.position = 0;
		this.playing = false;
		this.error = '';
		this.server = undefined;
		for (const element of [this.audio, this.preload]) {
			element?.pause();
			element?.removeAttribute('src');
		}
		if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
	}

	private async open(queue: Queue<QueueItem>, position = 0) {
		const item = queue.items[queue.index];
		if (!item || !this.server) return;
		const audio = this.audio ?? this.createAudio();
		this.queue = queue;
		this.position = position;
		this.error = '';
		this.recovered = false;
		// Usually ready at once: a delay here could make a locked phone stop playback.
		const saved = downloads.has(item.audioId) ? await downloads.source(item.audioId) : undefined;
		if (!saved && !media.url('audio', item.audioId)) await media.prepare(this.server).catch(() => {});
		if (this.current !== item) return;
		audio.src = saved ?? media.url('audio', item.audioId);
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
		const audio = (this.audio = new Audio());
		this.applyPreferences();
		audio.addEventListener('play', () => (this.playing = true));
		audio.addEventListener('pause', () => (this.playing = false));
		audio.addEventListener('ended', () => this.next());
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
		const next = this.queue.items[this.queue.index + 1];
		if (!next || this.loop === 'one' || audio.duration - audio.currentTime > 20) return;
		if (downloads.has(next.audioId)) return void downloads.source(next.audioId);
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
		this.error = navigator.onLine ? 'This song could not be played.' : 'You are offline, and this song is not downloaded.';
	}

	private describe(item: QueueItem) {
		if (!('mediaSession' in navigator)) return;
		const cover = item.coverId && media.url('images', item.coverId);
		navigator.mediaSession.metadata = new MediaMetadata({
			title: item.title,
			artist: names(item.artists),
			album: item.album,
			artwork: cover ? [{ src: cover }] : []
		});
	}
}

export const player = new Player();
