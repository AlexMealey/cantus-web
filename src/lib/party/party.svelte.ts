import { ApiError, unwrap, type Schemas } from '../api/client';
import { accessToken, authorizedApi } from '../auth/session';
import { fromSongs, type QueueItem } from '../player/items';
import { player, type Remote } from '../player/player.svelte';
import { emptyQueue, type Loop } from '../player/queue';
import type { Account, SavedServer } from '../servers/db';
import { menu } from '../ui/menu.svelte';
import { Clock } from './clock';
import { correct, positionAt } from './sync';

type Command = Schemas['PartyCommand'];
type Message = Schemas['PartyMessage'];
type State = Extract<Message, { type: 'state' }>;

/** The server's limit */
const MOST_SONGS = 1000;
const CHECK = 250;
const PING = 5000;
/** Without an answer for this long, the connection is dead even if the browser has not noticed. */
const SILENCE = 15_000;

/** Songs around the chosen one, if there are too many. */
function fitting(items: QueueItem[], index = 0) {
	const start = Math.max(0, Math.min(index, items.length - MOST_SONGS));
	return { ids: items.slice(start, start + MOST_SONGS).map((item) => item.recordingId), start };
}

/** The listening party that this device takes part in. While it does, the player follows the party. */
class Party implements Remote {
	id = $state<string>();
	state = $state.raw<State>();
	connected = $state(false);
	/** Not playing along on this device, while the party goes on */
	away = $state(false);

	private me?: { server: SavedServer; user: Account };
	private socket?: WebSocket;
	private clock = new Clock();
	private entries: { id: number; item: QueueItem }[] = [];
	/** Sent once connected */
	private first: Command[] = [];
	private timers: ReturnType<typeof setInterval>[] = [];
	private starting?: ReturnType<typeof setTimeout>;
	private retry?: ReturnType<typeof setTimeout>;
	private failures = 0;
	private heard = 0;
	private rejected?: string;

	/** The place in the queue that the audio element holds */
	private loaded?: number;
	private readyFor = 0;
	/** Whether this class started the audio, so that a pause is someone else's doing */
	private started = false;
	/** How long this device needs to start and to jump, in seconds. Learned from the last times. */
	private startTime = 0.08;
	private jumpTime = 0.1;
	private jumpedAt = 0;
	/** The last start or jump, until its result has been compared with where the song should be */
	private begun?: { from: number; how: 'start' | 'jump' };

	get isHost() {
		return !!this.state && this.state.host.id === this.me?.user.id;
	}

	get canControl() {
		return !!this.state?.members.find((member) => member.id === this.me?.user.id)?.can_control;
	}

	get shuffle() {
		return !!this.state?.shuffle;
	}

	get loop(): Loop {
		return this.state?.loop ?? 'off';
	}

	/** Starts a party with what is playing now. */
	async start(server: SavedServer, user: Account) {
		const { items, index } = player.queue;
		const { ids, start } = fitting(items, index);
		const { id } = await unwrap(authorizedApi(server).POST('/api/v1/parties'));
		const first: Command[] = [];
		if (ids.length) {
			first.push({ type: 'play', recording_ids: ids, index: index - start, position_ms: Math.round(player.position * 1000) });
			if (!player.playing) first.push({ type: 'pause' });
		}
		if (player.loop !== 'off') first.push({ type: 'loop', mode: player.loop });
		this.join(server, user, id, first);
	}

	/** Must follow a click, or the browser refuses to play. */
	join(server: SavedServer, user: Account, id: string, first: Command[] = []) {
		if (this.id === id) return;
		this.leave();
		player.stop();
		this.me = { server, user };
		this.id = id;
		this.first = first;
		player.follow(server, this);
		this.timers = [setInterval(() => this.sync(), CHECK), setInterval(() => this.ping(), PING)];
		addEventListener('online', this.connect);
		void this.connect();
	}

	leave() {
		if (!this.id) return;
		this.send({ type: 'leave' });
		this.close();
	}

	private close() {
		removeEventListener('online', this.connect);
		for (const timer of this.timers) clearInterval(timer);
		clearTimeout(this.starting);
		clearTimeout(this.retry);
		const { socket } = this;
		this.socket = undefined;
		socket?.close();
		this.id = this.state = this.loaded = this.rejected = this.me = undefined;
		this.connected = this.away = this.started = false;
		this.entries = [];
		this.first = [];
		this.failures = this.readyFor = 0;
		this.clock.reset();
		player.unfollow();
	}

	// The connection

	private connect = async () => {
		clearTimeout(this.retry);
		const { id, me } = this;
		if (!id || !me) return;
		// Replacing the old one makes its late messages count for nothing.
		this.socket?.close();
		this.socket = undefined;
		this.connected = false;
		let token: string;
		try {
			token = await accessToken(me.server, this.rejected);
		} catch (error) {
			// Signed out: the app closes the party.
			if (!(error instanceof ApiError && error.code === 'unauthorized')) this.retryLater();
			return;
		}
		if (this.id !== id || this.socket) return;
		const socket = (this.socket = new WebSocket(`${me.server.origin.replace(/^http/, 'ws')}/api/v1/parties/${id}/socket`));
		socket.onopen = () => {
			this.heard = performance.now();
			this.clock.reset();
			socket.send(JSON.stringify({ type: 'hello', token } satisfies Command));
			// Several, because one answer can be slow by chance.
			for (let n = 0; n < 5; n++) setTimeout(() => this.socket === socket && this.ping(), n * 80);
		};
		socket.onmessage = ({ data }) => {
			if (this.socket !== socket) return;
			this.heard = performance.now();
			this.receive(JSON.parse(data) as Message, token);
		};
		socket.onclose = () => {
			if (this.socket !== socket) return;
			this.socket = undefined;
			this.connected = false;
			this.retryLater();
		};
	};

	private retryLater() {
		clearTimeout(this.retry);
		this.retry = setTimeout(this.connect, Math.min(15_000, 500 * 2 ** this.failures++));
	}

	private send(command: Command) {
		if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(command));
	}

	private ping() {
		if (this.socket?.readyState !== WebSocket.OPEN) return;
		const now = performance.now();
		if (now - this.heard > SILENCE + PING) return void this.connect();
		this.send({ type: 'ping', sent: now });
	}

	private receive(message: Message, token: string) {
		switch (message.type) {
			case 'pong':
				this.clock.add(message.sent, message.time_ms);
				return this.sync();
			case 'queue': {
				// Keeping the objects lets lists stay as they are.
				const known = new Map(this.entries.map((entry) => [entry.id, entry]));
				this.entries = message.entries.map(({ id, song }) => known.get(id) ?? { id, item: fromSongs([song])[0] });
				return;
			}
			case 'state':
				this.connected = true;
				this.failures = 0;
				this.rejected = undefined;
				this.follow(message);
				for (const command of this.first.splice(0)) this.send(command);
				return;
			case 'refused':
				return menu.say(message.message);
			case 'unauthorized':
				// Usually the token has just expired. Connects again with a new one.
				this.rejected = token;
				return;
			case 'ended':
				this.close();
				menu.say('The party is over');
		}
	}

	// Playing along

	private follow(state: State) {
		const turned = state.turn !== this.state?.turn;
		this.state = state;
		const items = this.entries.map((entry) => entry.item);
		const index = this.entries.findIndex((entry) => entry.id === state.entry);
		player.queue = index < 0 ? emptyQueue() : { items, original: items, index };
		if (turned) this.jumpedAt = 0;
		if (state.entry !== this.loaded) {
			this.loaded = state.entry ?? undefined;
			this.started = false;
			if (index >= 0) void player.load(items[index]).then(() => this.sync());
		}
		this.sync();
	}

	/** Brings the audio in line with the party. Called often, and whenever something changes. */
	sync = () => {
		clearTimeout(this.starting);
		const { state } = this;
		if (!state || !this.clock.known) return;
		player.playing = state.playing && !this.away;
		const audio = player.element;
		if (!audio || player.loading || state.entry !== this.loaded) return;

		const now = this.clock.now();
		const target = positionAt(state, now);
		const early = state.since_ms - now - this.startTime * 1000;
		if (!state.playing || state.waiting || this.away || early > 5) {
			this.hold(audio);
			if (this.away) return this.sayReady();
			if (audio.readyState > 0 && !audio.seeking && Math.abs(audio.currentTime - target) > 0.02) audio.currentTime = target;
			player.position = target;
			if (state.waiting) {
				const stopped = audio.readyState > 0 && audio.networkState === audio.NETWORK_IDLE;
				if (audio.error || (!audio.seeking && (audio.readyState > 2 || stopped))) this.sayReady();
			} else if (state.playing) {
				this.starting = setTimeout(this.sync, early);
			}
			return;
		}

		if (audio.error || audio.seeking || !audio.readyState) return;
		if (target >= audio.duration - 0.1) return; // It ends by itself.
		if (audio.paused) {
			if (Math.abs(audio.currentTime - target) > 0.1) audio.currentTime = target + this.startTime;
			this.begun = { from: audio.currentTime, how: 'start' };
			this.started = true;
			void player.begin();
			return;
		}
		if (audio.readyState < 3) return;
		const drift = audio.currentTime - target;
		const { begun } = this;
		if (begun) {
			if (audio.currentTime < begun.from + 0.05) return;
			this.begun = undefined;
			// Half of it, because one start can be slow by chance.
			const learn = (time: number) => Math.min(1, Math.max(0, time - Math.min(1, Math.max(-1, drift)) / 2));
			if (begun.how === 'start') this.startTime = Math.min(0.3, learn(this.startTime));
			else this.jumpTime = learn(this.jumpTime);
		}
		// Right after a start, a small jump is less noticeable than seconds of being apart.
		const late = begun?.how === 'start' && Math.abs(drift) > 0.06;
		const speed = late ? 'jump' : correct(drift, audio.playbackRate);
		if (speed !== 'jump') {
			if (audio.playbackRate !== speed) audio.playbackRate = speed;
			return;
		}
		// A slow connection must get the chance to load something in between.
		const since = performance.now() - this.jumpedAt;
		if (this.jumpedAt && since < 2000) return;
		this.jumpedAt = performance.now();
		audio.playbackRate = 1;
		audio.currentTime = target + this.jumpTime;
		this.begun = { from: audio.currentTime, how: 'jump' };
	};

	private hold(audio: HTMLAudioElement) {
		this.begun = undefined;
		this.started = false;
		if (!audio.paused) audio.pause();
		if (audio.playbackRate !== 1) audio.playbackRate = 1;
	}

	private sayReady() {
		const { state } = this;
		if (!state?.waiting || this.readyFor === state.turn || !this.connected) return;
		this.readyFor = state.turn;
		this.send({ type: 'ready', turn: state.turn });
	}

	/** The browser or the system paused it: a call, unplugged headphones, or playing is not allowed yet. */
	interrupted() {
		if (!this.started) return;
		this.away = true;
		this.sync();
	}

	comeBack() {
		this.away = false;
		this.sync();
	}

	// What the player's buttons do

	/** Sends a command, or explains why not. */
	private control(command: Command) {
		if (!this.connected) menu.say('Reconnecting to the party. Try again in a moment.');
		else if (!this.canControl) menu.say(`${this.state?.host.username} decides who can control this party.`);
		else {
			this.send(command);
			return true;
		}
		return false;
	}

	private get entry() {
		return this.state?.entry ?? 0;
	}

	toggle() {
		if (this.away) this.comeBack();
		else if (this.canControl) this.control({ type: this.state?.playing ? 'pause' : 'resume' });
		else if (this.state?.playing) {
			this.away = true;
			this.sync();
		} else menu.say('The music is paused for everyone.');
	}

	play(items: QueueItem[], index?: number) {
		const { ids, start } = fitting(items, index);
		if (this.control({ type: 'play', recording_ids: ids, index: index === undefined ? null : index - start })) this.away = false;
	}

	enqueue(items: QueueItem[], where: 'next' | 'end') {
		return this.control({ type: 'enqueue', recording_ids: items.map((item) => item.recordingId), next: where === 'next' });
	}

	jump(index: number) {
		this.control({ type: 'jump', entry: this.entries[index].id });
	}

	move(from: number, to: number) {
		this.control({ type: 'move', entry: this.entries[from].id, to });
	}

	remove(unwanted: (item: QueueItem) => boolean) {
		const entries = this.entries.filter(({ item }) => unwanted(item)).map(({ id }) => id);
		if (entries.length) this.control({ type: 'remove', entries });
	}

	skip(back: boolean) {
		this.control({ type: 'skip', entry: this.entry, back });
	}

	seek(seconds: number) {
		this.control({ type: 'seek', entry: this.entry, position_ms: Math.round(seconds * 1000) });
	}

	setShuffle(on: boolean) {
		this.control({ type: 'shuffle', on });
	}

	setLoop(mode: Loop) {
		this.control({ type: 'loop', mode });
	}

	/** For the host */
	manage(command: Schemas['PartyHostControl']) {
		this.control(command);
	}
}

export const party = new Party();
