import { unwrap, type Schemas } from '../api/client';
import { accessToken, authorizedApi } from '../auth/session';
import { player } from '../player/player.svelte';
import type { SavedServer } from '../servers/db';

/** How often to look for jumps, and for a song that got stuck */
const LOOK = 1000;
/** The server hears at least this often that a song goes on. */
const REMIND = 30_000;
/** Smaller differences are only the browser reporting the position late. */
const JUMPED = 1000;
const RETRY = 10_000;
/** Between two songs the player is silent for a moment, which is not a pause. */
const PATIENCE = 400;

type Report = Schemas['Listening'];

/**
 * Tells the server what this device plays on its own, so that friends can see it and listen along.
 * The server drops it if this person does not share it. Parties and screens speak for themselves.
 */
class Presence {
	private server?: SavedServer;
	private last?: { report: Report; at: number };
	private busy = false;
	private notBefore = 0;
	private quietSince?: number;
	/** The page cannot wait for one when it closes. */
	private token = '';

	/** Returns how to stop. */
	watch(server: SavedServer) {
		this.server = server;
		const timer = setInterval(this.check, LOOK);
		addEventListener('pagehide', this.goodbye);
		return () => {
			clearInterval(timer);
			removeEventListener('pagehide', this.goodbye);
			if (this.last) void this.send({ recording_id: null, position_ms: 0, playing: false });
			this.server = this.last = undefined;
			this.token = '';
			this.notBefore = 0;
		};
	}

	/** Says it again, such as after sharing was turned on. */
	repeat() {
		this.last = undefined;
		this.notBefore = 0;
		this.check();
	}

	check = () => {
		const now = performance.now();
		if (!this.server || this.busy || now < this.notBefore) return;
		const report = this.now();
		const { last } = this;
		if (report?.playing) this.quietSince = undefined;
		else if (last?.report.playing) {
			if (this.quietSince === undefined) setTimeout(this.check, PATIENCE + 10);
			this.quietSince ??= now;
			if (now - this.quietSince < PATIENCE) return;
		}
		if (!report) {
			if (last) void this.send({ recording_id: null, position_ms: 0, playing: false });
			return;
		}
		if (last) {
			const expected = last.report.position_ms! + (last.report.playing ? now - last.at : 0);
			const same = report.recording_id === last.report.recording_id && report.next_id === last.report.next_id && report.playing === last.report.playing;
			const reminded = !report.playing || now - last.at < REMIND;
			if (same && reminded && Math.abs(report.position_ms! - expected) < JUMPED) return;
		}
		void this.send(report);
	};

	private now(): Report | undefined {
		const { current, element, queue } = player;
		if (!current || !player.independent || player.error) return;
		// The queue has come to its end.
		if (element?.ended && !player.playing) return;
		const position = element && !player.loading && !element.seeking ? element.currentTime : player.position;
		const next = player.loop === 'one' ? current : queue.items[queue.index + 1];
		return {
			recording_id: current.recordingId,
			next_id: next?.recordingId ?? null,
			position_ms: Math.round(position * 1000),
			playing: player.playing
		};
	}

	/** One at a time, so that they arrive in order. */
	private async send(report: Report) {
		const server = this.server!;
		this.busy = true;
		this.last = report.recording_id ? { report, at: performance.now() } : undefined;
		try {
			await unwrap(authorizedApi(server).PUT('/api/v1/me/listening', { body: report }));
			const token = await accessToken(server);
			if (this.server === server) this.token = token;
		} catch {
			// Nobody needs to know: this only informs others.
			if (this.server === server) {
				this.last = undefined;
				this.notBefore = performance.now() + RETRY;
			}
		}
		this.busy = false;
		this.check();
	}

	private goodbye = () => {
		if (!this.last || !this.server || !this.token) return;
		// Said again if the browser brings the page back.
		this.last = undefined;
		void fetch(`${this.server.origin}/api/v1/me/listening`, {
			method: 'PUT',
			keepalive: true,
			headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({ recording_id: null })
		}).catch(() => {});
	};
}

export const presence = new Presence();
