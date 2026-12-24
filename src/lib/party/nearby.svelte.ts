import { unwrap, type Schemas } from '../api/client';
import { app } from '../app.svelte';
import { party } from './party.svelte';

const EVERY = 10_000;

/** The parties and screens that this person can join, for every part of the app that shows them. */
class Nearby {
	/** Nothing until the first answer */
	all = $state.raw<Schemas['PartySummary'][]>();
	private dismissed = $state.raw<string[]>([]);

	readonly parties = $derived((this.all ?? []).filter(({ id, kind }) => kind === 'party' && id !== party.id));
	readonly screens = $derived((this.all ?? []).filter(({ id, kind }) => kind === 'screen' && id !== party.id));
	/** Invitations that nobody has answered yet */
	readonly invitations = $derived(
		(this.all ?? []).filter(({ id, invited }) => invited && id !== party.id && !this.dismissed.includes(id))
	);

	/** Asks regularly while the app is visible. Returns how to stop. */
	watch() {
		void this.load();
		const timer = setInterval(this.load, EVERY);
		document.addEventListener('visibilitychange', this.load);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', this.load);
			this.all = undefined;
			this.dismissed = [];
		};
	}

	/** Nobody is told about a failure: the next try follows soon. */
	load = async () => {
		if (document.hidden || !app.server || !app.user) return;
		const user = app.user.id;
		const all = await unwrap(app.api.GET('/api/v1/parties')).catch(() => []);
		if (app.user?.id === user) this.all = all;
	};

	dismiss(id: string) {
		this.dismissed = [...this.dismissed, id];
	}
}

export const nearby = new Nearby();
