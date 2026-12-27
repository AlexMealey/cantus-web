import { ApiError, unwrap, type Schemas } from '../api/client';
import { accessToken, authorizedApi } from '../auth/session';
import { fromSongs, type QueueItem } from '../player/items';
import { findRelated } from '../player/related';
import { player, type Remote } from '../player/player.svelte';
import { emptyQueue, type Loop } from '../player/queue';
import type { Account, SavedServer } from '../servers/db';
import { menu } from '../ui/menu.svelte';
import { Clock } from './clock';
import { rememberedScreen, rememberScreen } from './screen';
import { isFinishing, ON_TIME, positionAt, SLACK, SLACK_ALONG, startFrom } from './sync';

type Command = Schemas['PartyCommand'];
type Message = Schemas['PartyMessage'];
type State = Extract<Message, { type: 'state' }>;

/** The server's limit */
const MOST_SONGS = 1000;
const CHECK = 250;
const PING = 5000;
/** Without an answer for this long, the connection is dead even if the browser has not noticed. */
const SILENCE = 15_000;
/** Between two jumps. It doubles, because a slow connection must get the chance to load something. */
const PAUSE = 2000;
const LONGEST_PAUSE = 30_000;
/** After this long without a jump, the connection counts as good again. */
const CALM = 60_000;

/** Songs around the chosen one, if there are too many. */
function fitting(items: QueueItem[], index = 0) {
	const start = Math.max(0, Math.min(index, items.length - MOST_SONGS));
	return { ids: items.slice(start, start + MOST_SONGS).map((item) => item.recordingId), start };
}

/**
 * A `listener` plays along with a party. A screen has one `speaker`, and every
 * `remote` only steers it and stays silent.
 */
type Role = 'listener' | 'speaker' | 'remote';

/** The listening party or screen that this device takes part in. While it does, the player follows it. */
class Party implements Remote {
	id = $state<string>();
	state = $state.raw<State>();
	connected = $state(false);
	/** Not playing along on this device, while the party goes on */
	away = $state(false);

	role = $state<Role>('listener');
	/** The browser wants a click before it lets a screen play. */
	blocked = $state(false);
	private level = $state<number>();
	private levelSet = 0;
	private growing = false;
	private asked = '';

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
	/** The party has gone on, but the last moments of the song before still play here. */
	private finishing = false;
	private readyFor = 0;
	/** Whether this class started the audio, so that a pause is someone else's doing */
	private started = false;
	/** How long this device needs to start and to jump, in seconds. Learned from the last times. */
	private startTime = 0.08;
	private jumpTime = 0.1;
	private jumpedAt = 0;
	private pause = PAUSE;
	/** The last start or jump, until its result has been compared with where the song should be */
	private begun?: { from: number; how: 'start' | 'jump' };

	get isHost() {
		return !!this.state && this.state.host.id === this.me?.user.id;
	}

	get canControl() {
		return !!this.state?.members.find((member) => member.id === this.me?.user.id)?.can_control;
	}

	/** Following what a friend plays on their own */
	get along() {
		return this.state?.kind === 'along';
	}

	/** Playing something else is how to stop listening along. */
	get yields() {
		return this.along;
	}

	private get slack() {
		return this.along ? SLACK_ALONG : SLACK;
	}

	/** What to call it in messages */
	private get place() {
		if (this.along) return 'server';
		return this.role === 'listener' ? 'party' : 'screen';
	}

	/** Whether this person may add songs to the end of the queue */
	get canAdd() {
		return this.canControl || this.state?.kind === 'screen';
	}

	/** How loud the screen is. Everyone in a party has their own volume. */
	get volume() {
		return this.role === 'listener' ? undefined : (this.level ?? 1);
	}

	setVolume(level: number) {
		if (!this.control({ type: 'volume', level })) return;
		// The slider must not jump back while the answer is on its way.
		this.level = level;
		this.levelSet = performance.now();
	}

	get shuffle() {
		return !!this.state?.shuffle;
	}

	get loop(): Loop {
		return this.state?.loop ?? 'off';
	}

	/** Starts a party with what is playing now. */
	start(server: SavedServer, user: Account, options: Partial<Schemas['PartyOptions']> = {}) {
		return this.create(server, user, options, 'listener');
	}

	/** Lets this person and those they invite choose the music on this device from others. */
	async share(server: SavedServer, user: Account, name: string, invited: string[]) {
		const id = await this.create(server, user, { kind: 'screen', name, invited }, 'speaker');
		rememberScreen({ name, id, user: user.id });
	}

	/** Goes on being the screen that this device was before the page loaded again. */
	resumeSharing(server: SavedServer, user: Account) {
		const id = rememberedScreen(user.id);
		if (id && !this.id && !player.current) this.join(server, user, id, [], 'speaker');
	}

	/** The music goes on, only for this device again. */
	stopSharing() {
		const { queue, position, playing } = player;
		const server = this.me?.server;
		this.send({ type: 'end' });
		this.close();
		rememberScreen({ id: '' });
		if (server) void player.takeOver(server, queue, position, playing);
	}

	private async create(server: SavedServer, user: Account, options: Partial<Schemas['PartyOptions']>, role: Role) {
		const { items, index } = player.queue;
		const { ids, start } = fitting(items, index);
		const body = { kind: 'party' as const, name: '', private: false, invited: [], ...options };
		const { id } = await unwrap(authorizedApi(server).POST('/api/v1/parties', { body }));
		const first: Command[] = role === 'speaker' ? [{ type: 'volume', level: player.muted ? 0 : player.volume }] : [];
		if (ids.length) {
			first.push({ type: 'play', recording_ids: ids, index: index - start, position_ms: Math.round(player.position * 1000) });
			if (!player.playing) first.push({ type: 'pause' });
		}
		if (player.loop !== 'off') first.push({ type: 'loop', mode: player.loop });
		this.join(server, user, id, first, role);
		return id;
	}

	/** Must follow a click, or the browser refuses to play. Whether it is a screen shows with the first answer. */
	join(server: SavedServer, user: Account, id: string, first: Command[] = [], role: Role = 'listener') {
		if (this.id === id) return;
		this.leave();
		player.stop();
		this.me = { server, user };
		this.id = id;
		this.role = role;
		this.first = first;
		player.follow(server, this);
		this.timers = [setInterval(() => this.sync(), CHECK), setInterval(() => this.ping(), PING)];
		addEventListener('online', this.connect);
		void this.connect();
	}

	leave() {
		if (!this.id) return;
		// A screen that just goes away can come back.
		if (this.role !== 'speaker') this.send({ type: 'leave' });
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
		this.connected = this.away = this.started = this.blocked = this.finishing = false;
		this.level = undefined;
		this.asked = '';
		this.role = 'listener';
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
			socket.send(JSON.stringify({ type: 'hello', token, speaker: this.role === 'speaker' } satisfies Command));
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
				if (this.role === 'speaker') {
					rememberScreen({ id: '' });
					// Remembered from an earlier visit, which nobody needs to hear about
					if (!this.state) return this.close();
				}
				if (this.along) menu.say(`${this.state!.host.username} stopped listening`);
				else menu.say(this.role === 'listener' ? 'The party is over' : 'The screen is no longer shared');
				return this.close();
		}
	}

	// Playing along

	private follow(state: State) {
		const turned = state.turn !== this.state?.turn;
		this.state = state;
		if (state.kind === 'screen' && this.role === 'listener') this.role = 'remote';
		if (performance.now() - this.levelSet > 700) this.level = state.volume;
		if (this.role === 'speaker') player.applyVolume();
		if (turned) this.jumpedAt = 0;
		this.arrange();
		this.sync();
	}

	/** Shows the queue and loads the current song, once the one before has ended here too. */
	private arrange() {
		const state = this.state!;
		this.finishing = this.isFinishing(state);
		if (this.finishing) return;
		const items = this.entries.map((entry) => entry.item);
		const index = this.entries.findIndex((entry) => entry.id === state.entry);
		player.queue = index < 0 ? emptyQueue() : { items, original: items, index };
		if (state.entry !== this.loaded) {
			this.loaded = state.entry ?? undefined;
			this.started = false;
			this.begun = undefined;
			if (index >= 0 && this.role !== 'remote') void player.load(items[index]).then(() => this.sync());
		}
		void this.grow();
	}

	private isFinishing(state: State) {
		const audio = player.element;
		if (!audio || player.loading || this.role === 'remote' || this.away || this.loaded === undefined || !this.clock.known) return false;
		// If it is stuck, waiting for its end makes no sense.
		if (audio.paused || audio.ended || audio.error || audio.seeking || audio.readyState < 3) return false;
		const same = state.entry === this.loaded;
		if (!same && !state.playing) return false;
		return isFinishing(audio.currentTime, audio.duration, positionAt(state, this.clock.now()), { slack: this.slack, same });
	}

	/** The screen itself adds related songs before its queue ends, if its owner wants that. */
	private async grow() {
		const { state, me, id } = this;
		const { items, index } = player.queue;
		if (this.role !== 'speaker' || !player.autoplay || this.growing || !me || !state?.playing || state.loop !== 'off') return;
		if (!items.length || items.length - index > 3) return;
		const known = items.map((item) => item.recordingId);
		// The same queue would only bring the same answer.
		const asked = known.join();
		if (asked === this.asked) return;
		this.asked = asked;
		this.growing = true;
		try {
			const more = await findRelated(me.server, { songs: known.slice(-20), exclude: known, limit: 20, fill: true });
			if (this.id === id && more.length) this.enqueue(more, 'end');
		} catch {
			setTimeout(() => {
				this.asked = '';
				void this.grow();
			}, 5000);
		}
		this.growing = false;
		// The queue may have changed meanwhile.
		void this.grow();
	}

	/** Brings the audio in line with the party. Called often, and whenever something changes. */
	sync = () => {
		clearTimeout(this.starting);
		const { state } = this;
		if (!state || !this.clock.known) return;
		if (this.finishing) this.arrange();
		if (this.finishing) return;
		player.playing = state.playing && !this.away;
		if (this.role === 'remote') return void (player.position = positionAt(state, this.clock.now()));
		const audio = player.element;
		if (!audio || player.loading || state.entry !== this.loaded) return;

		const now = this.clock.now();
		const target = positionAt(state, now);
		const early = state.since_ms - now - this.startTime * 1000;
		// Music that plays has started, whatever a new estimate of the clock says.
		if (!state.playing || state.waiting || this.away || (early > 5 && audio.paused)) {
			this.hold(audio);
			if (this.away) return this.sayReady();
			// Listening along, it goes on later from where it stopped, without missing anything.
			const off = Math.abs(audio.currentTime - target) > (this.along ? this.slack : 0.02);
			if (audio.readyState > 0 && !audio.seeking && off) audio.currentTime = target;
			player.position = this.along && audio.readyState > 0 ? audio.currentTime : target;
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
			const from = startFrom(audio.currentTime, target, { slack: this.slack, along: this.along, lead: this.startTime });
			if (from !== undefined) audio.currentTime = from;
			// A late start says nothing about how long starting takes.
			const onTime = Math.abs(audio.currentTime - target) <= ON_TIME + this.startTime;
			this.begun = onTime ? { from: audio.currentTime, how: 'start' } : undefined;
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
		if (Math.abs(drift) <= this.slack) return;
		const moment = performance.now();
		const since = this.jumpedAt ? moment - this.jumpedAt : Infinity;
		if (since > CALM) this.pause = PAUSE;
		if (since < this.pause) return;
		if (since <= CALM) this.pause = Math.min(LONGEST_PAUSE, this.pause * 2);
		this.jumpedAt = moment;
		audio.currentTime = target + this.jumpTime;
		this.begun = { from: audio.currentTime, how: 'jump' };
	};

	private hold(audio: HTMLAudioElement) {
		this.begun = undefined;
		this.started = false;
		if (!audio.paused) audio.pause();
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
		if (this.role === 'speaker') {
			// Phones should see that it is silent.
			this.started = false;
			this.blocked = true;
			return void this.control({ type: 'pause' });
		}
		this.away = true;
		this.sync();
	}

	/** After a click on a screen that was not allowed to play */
	unblock() {
		if (!this.blocked) return;
		this.blocked = false;
		this.control({ type: 'resume' });
	}

	comeBack() {
		this.away = false;
		this.sync();
	}

	// What the player's buttons do

	/** Sends a command, or explains why not. */
	private control(command: Command) {
		if (!this.connected) menu.say(`Reconnecting to the ${this.place}. Try again in a moment.`);
		else if (command.type === 'enqueue' && !command.next && this.canAdd) {
			this.send(command);
			return true;
		} else if (!this.canControl) {
			const { host, kind } = this.state!;
			if (kind === 'along') menu.say(`You are listening along with ${host.username}. Play a song to choose your own music.`);
			else 			menu.say(kind === 'screen' ? `You can add songs to the queue. ${host.username} decides the rest.` : `${host.username} decides who can control this party.`);
		}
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
		this.blocked = false;
		if (this.away) this.comeBack();
		else if (this.canControl) this.control({ type: this.state?.playing ? 'pause' : 'resume' });
		else if (this.role === 'remote') this.control({ type: 'pause' });
		else if (this.state?.playing) {
			this.away = true;
			this.sync();
		} else menu.say(this.along ? `${this.state?.host.username} has paused the music.` : 'The music is paused for everyone.');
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
	invite(user_id: string, invited: boolean) {
		this.control(invited ? { type: 'invite', user_ids: [user_id] } : { type: 'uninvite', user_id });
	}

	/** For the host */
	manage(command: Schemas['PartyHostControl']) {
		this.control(command);
	}
}

export const party = new Party();
