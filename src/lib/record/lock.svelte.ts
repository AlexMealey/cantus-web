import { load, save } from '../preferences';

const KEY = 'cantus.lock';
const TRIES = 5;
const PAUSE = 30_000;

async function hashed(pin: string, salt: string) {
	const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt} ${pin}`));
	return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Keeps passers-by from touching a screen in a public place. It only guards
 * this app: anyone who can use the browser itself can close it.
 */
class Lock {
	private saved = $state.raw(load(KEY, { salt: '', hash: '' }));
	private wrong = 0;
	private until = 0;

	/** Browsers offer the needed functions only to pages with a safe connection. */
	readonly possible = globalThis.isSecureContext ?? false;

	get on() {
		return !!this.saved.hash;
	}

	async close(pin: string) {
		const salt = crypto.randomUUID();
		this.store({ salt, hash: await hashed(pin, salt) });
	}

	/** Returns what is wrong, if anything. */
	async open(pin: string): Promise<string | undefined> {
		const wait = Math.ceil((this.until - Date.now()) / 1000);
		if (wait > 0) return `Too many tries. Wait ${wait} seconds.`;
		if ((await hashed(pin, this.saved.salt)) !== this.saved.hash) {
			if (++this.wrong % TRIES === 0) this.until = Date.now() + PAUSE;
			return 'That is not the PIN.';
		}
		this.clear();
	}

	/** Also for signing out, which is the way out for whoever forgot the PIN */
	clear() {
		this.wrong = 0;
		if (this.on) this.store({ salt: '', hash: '' });
	}

	private store(value: { salt: string; hash: string }) {
		this.saved = value;
		save(KEY, value);
	}
}

export const lock = new Lock();
