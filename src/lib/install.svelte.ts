import { load, save } from './preferences';

type InstallEvent = Event & { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
const KEY = 'cantus.install';

/** Installing as an app. Only some browsers let a page offer it. */
class Install {
	private event = $state.raw<InstallEvent>();
	private dismissed = $state(load(KEY, { dismissed: false }).dismissed);

	/** Listens for the browser's offer, which comes once, early. */
	listen() {
		addEventListener('beforeinstallprompt', (event) => {
			event.preventDefault();
			this.event = event as InstallEvent;
		});
		addEventListener('appinstalled', () => (this.event = undefined));
	}

	get possible() {
		return !!this.event;
	}

	/** Whether to mention it without being asked */
	get suggested() {
		return this.possible && !this.dismissed;
	}

	async start() {
		const { event } = this;
		if (!event) return;
		await event.prompt();
		// The browser allows one use of each offer.
		this.event = undefined;
		if ((await event.userChoice).outcome === 'dismissed') this.dismiss();
	}

	dismiss() {
		this.dismissed = true;
		save(KEY, { dismissed: true });
	}
}

export const install = new Install();
