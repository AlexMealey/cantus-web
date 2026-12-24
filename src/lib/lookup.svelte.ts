import { unwrap } from './api/client';
import { app } from './app.svelte';

/** Whether an administrator has turned on MusicBrainz and LRCLIB. */
class Lookup {
	enabled = $state(false);

	async check() {
		this.enabled = (await unwrap(app.api.GET('/api/v1/lookup'))).enabled;
	}
}

export const lookup = new Lookup();
