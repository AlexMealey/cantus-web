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

/** Something else that decides what plays, such as a listening party. */
export interface Remote {
	readonly shuffle: boolean;
	readonly loop: Loop;
	readonly canControl: boolean;
	toggle(): void;
	play(items: QueueItem[], index?: number): void;
	/** Returns whether it was allowed. */
	enqueue(items: QueueItem[], where: 'next' | 'end'): boolean;
	jump(index: number): void;
	move(from: number, to: number): void;
	remove(unwanted: (item: QueueItem) => boolean): void;
	skip(back: boolean): void;
	seek(seconds: number): void;
	setShuffle(on: boolean): void;
	setLoop(mode: Loop): void;
	/** The audio element is ready for more. */
	sync(): void;
	/** It stopped without being told to. */
	interrupted(): void;
}

class Player {
	queue = $state.raw<Queue<QueueItem>>(queues.emptyQueue());
	playing = $state(false);
	position = $state(0);
	error = $state('');
	private preferences = $state.raw(load<Preferences>(PREFERENCES, { shuffle: false, loop: 'off', volume: 1, muted: false }));
	private remote = $state.raw<Remote>();
	/** Finding out where the current song is stored */
	loading = false;
	private server?: SavedServer;
	private audio?: HTMLAudioElement;
	private preload?: HTMLAudioElement;
	private recovered = false;

	get current(): QueueItem | undefined {
		return this.queue.items[this.queue.index];
	}

	get shuffle() {
		return this.remote?.shuffle ?? this.preferences.shuffle;
	}

	get loop() {
		return this.remote?.loop ?? this.preferences.loop;
	}

	/** Whether the queue and position are this person's to change */
	get canControl() {
		return this.remote?.canControl ?? true;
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
		if (this.remote) return this.remote.play(items, index);
		this.server = server;
		// Copies, because the same song can be queued twice.
		await this.open(queues.startQueue(items.map((item) => ({ ...item })), index, this.shuffle));
	}

	/** Adds songs after the current one, or at the end. Starts playing if nothing was queued. Returns whether it worked. */
	enqueue(server: SavedServer, items: QueueItem[], where: 'next' | 'end') {
		if (this.remote) return this.remote.enqueue(items, where);
		if (!this.current) void this.play(server, items, 0);
		else this.queue = queues.insert(this.queue, items.map((item) => ({ ...item })), where);
		return true;
	}

	jump(index: number) {
		if (this.remote) return this.remote.jump(index);
		void this.open({ ...this.queue, index });
	}

	move(from: number, to: number) {
		if (this.remote) return this.remote.move(from, to);
		this.queue = queues.moveInQueue(this.queue, from, to, this.shuffle);
	}

	/** Takes songs off the queue. Stops if the current one is among them. */
	remove(unwanted: (item: QueueItem) => boolean) {
		if (this.remote) return this.remote.remove(unwanted);
		if (this.current && unwanted(this.current)) this.stop();
		else this.queue = queues.discard(this.queue, unwanted);
	}

	toggleShuffle() {
		if (this.remote) return this.remote.setShuffle(!this.shuffle);
		this.prefer({ shuffle: !this.shuffle });
		this.queue = queues.reorder(this.queue, this.shuffle);
	}

	/** Off, all songs, this song, and round again. */
	cycleLoop() {
		const loop = loops[(loops.indexOf(this.loop) + 1) % loops.length];
		if (this.remote) this.remote.setLoop(loop);
		else this.prefer({ loop });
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
		this.audio.loop = !this.remote && this.loop === 'one';
		this.audio.muted = this.muted;
		this.audio.volume = this.volume ** 2; // Closer to how loudness is heard.
	}

	toggle() {
		if (this.remote) return this.remote.toggle();
		if (!this.audio) return;
		if (this.playing) this.audio.pause();
		else if (this.error) void this.open(this.queue, this.position);
		else void this.begin();
	}

	next() {
		if (this.remote) return this.remote.skip(false);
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
		if (this.remote) return this.remote.skip(true);
		const { items, index } = this.queue;
		if (this.position > 3) this.seek(0);
		else if (index > 0) this.jump(index - 1);
		else if (this.loop !== 'off') this.jump(items.length - 1);
		else this.seek(0);
	}

	seek(seconds: number) {
		if (this.remote) return this.remote.seek(seconds);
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

	/** Hands the decisions to someone else, until `unfollow`. */
	follow(server: SavedServer, remote: Remote) {
		this.server = server;
		this.remote = remote;
		this.audio ??= this.createAudio();
		this.applyPreferences();
	}

	unfollow() {
		this.remote = undefined;
		this.loading = false;
		this.stop();
		if (this.audio) this.audio.playbackRate = 1;
		this.applyPreferences();
	}

	/** For whoever is followed */
	get element() {
		return this.audio;
	}

	/** Gets the current song ready without starting it. */
	async load(item: QueueItem) {
		const audio = this.audio!;
		this.error = '';
		this.recovered = false;
		this.loading = true;
		// Usually ready at once: a delay here could make a locked phone stop playback.
		const saved = downloads.has(item.audioId) ? await downloads.source(item.audioId) : undefined;
		if (!saved && !media.url('audio', item.audioId)) await media.prepare(this.server!).catch(() => {});
		if (this.current !== item) return false;
		this.loading = false;
		audio.src = saved ?? media.url('audio', item.audioId);
		this.describe(item);
		return true;
	}

	private async open(queue: Queue<QueueItem>, position = 0) {
		const item = queue.items[queue.index];
		if (!item || !this.server) return;
		const audio = (this.audio ??= this.createAudio());
		this.applyPreferences();
		this.queue = queue;
		this.position = position;
		if (!(await this.load(item))) return;
		if (position) audio.currentTime = position;
		await this.begin();
		void media.prepare(this.server).catch(() => {});
	}

	async begin() {
		try {
			await this.audio!.play();
		} catch (error) {
			// Another song was chosen, or the browser wants a tap first. Loading problems raise an "error" event.
			if ((error as Error).name !== 'NotAllowedError') return;
			if (this.remote) this.remote.interrupted();
			else this.playing = false;
		}
	}

	private createAudio() {
		const audio = new Audio();
		audio.addEventListener('play', () => !this.remote && (this.playing = true));
		audio.addEventListener('pause', () => {
			if (!this.remote) this.playing = false;
			// Songs also pause when they end.
			else if (audio.paused && !audio.ended) this.remote.interrupted();
		});
		audio.addEventListener('ended', () => !this.remote && this.next());
		for (const event of ['loadedmetadata', 'canplay', 'seeked', 'suspend']) {
			audio.addEventListener(event, () => this.remote?.sync());
		}
		audio.addEventListener('timeupdate', () => {
			if (!audio.seeking && !this.error) this.position = audio.currentTime;
			this.preloadNext(audio);
		});
		audio.addEventListener('error', () => void this.recover());
		if ('mediaSession' in navigator) {
			const session = navigator.mediaSession;
			session.setActionHandler('play', () => (this.remote ? this.playing || this.toggle() : void this.begin()));
			session.setActionHandler('pause', () => (this.remote ? this.playing && this.toggle() : audio.pause()));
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
				if (this.remote) return;
				audio.currentTime = position;
				await this.begin();
				return;
			} catch {
				// Explained below.
			}
		}
		if (this.current !== item) return;
		if (!this.remote) this.playing = false;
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
