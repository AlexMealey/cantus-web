const HOUR = 3_600_000;

/** New versions of this app. The service worker fetches one in the background; it takes over when someone asks for it. */
class Update {
	private registration = $state.raw<ServiceWorkerRegistration>();
	/** Whether a new version is stored on this device and only needs a restart */
	ready = $state(false);
	/** Whether someone's own check is running, and what came of it */
	checking = $state(false);
	result = $state('');
	applying = $state(false);

	/** There is no service worker during development. */
	get supported() {
		return !!this.registration;
	}

	/** Browsers look for a new version when an app opens, but an installed app can stay open for days. */
	watch() {
		const container = navigator.serviceWorker;
		if (!container) return;
		let stopped = false;
		// The first worker takes over a page that had none, which is not an update.
		let controlled = !!container.controller;
		const changed = () => {
			if (this.applying) location.reload();
			// Another tab updated. This one still runs the old version.
			else if (controlled) this.ready = true;
			controlled = true;
		};
		const look = () => {
			if (document.visibilityState === 'visible') this.registration?.update().catch(() => {}); // Offline: later.
		};
		container.addEventListener('controllerchange', changed);
		document.addEventListener('visibilitychange', look);
		const timer = setInterval(look, HOUR);
		void container.ready.then((registration) => {
			if (stopped) return;
			this.registration = registration;
			if (registration.waiting) this.ready = true;
			if (registration.installing) void this.follow(registration.installing);
			registration.addEventListener('updatefound', this.found);
		});
		return () => {
			stopped = true;
			clearInterval(timer);
			container.removeEventListener('controllerchange', changed);
			document.removeEventListener('visibilitychange', look);
			this.registration?.removeEventListener('updatefound', this.found);
		};
	}

	private found = () => {
		const worker = this.registration?.installing;
		if (worker) void this.follow(worker);
	};

	/** Waits until a new version is stored. False if that failed. */
	private async follow(worker: ServiceWorker) {
		while (worker.state === 'installing') {
			await new Promise((resolve) => worker.addEventListener('statechange', resolve, { once: true }));
		}
		if (worker.state === 'installed') this.ready = true;
		return worker.state !== 'redundant';
	}

	async check() {
		const { registration } = this;
		if (!registration || this.checking) return;
		this.checking = true;
		this.result = '';
		try {
			await registration.update();
			const stored = !registration.installing || (await this.follow(registration.installing));
			if (registration.waiting) this.ready = true;
			if (!stored) this.result = 'The new version could not be downloaded. Try again later.';
			else if (!this.ready) this.result = 'This is the newest version.';
		} catch {
			this.result = 'Could not look for a new version. Check your connection.';
		}
		this.checking = false;
	}

	/** Restarts the app in the new version. */
	apply() {
		const waiting = this.registration?.waiting;
		if (!waiting) return location.reload();
		this.applying = true;
		waiting.postMessage('activate');
	}
}

export const update = new Update();
