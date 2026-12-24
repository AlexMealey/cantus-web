import { unwrap, type Schemas } from '../api/client';
import { app } from '../app.svelte';

/** The library's tags, to complete what someone types. */
class KnownTags {
	all = $state.raw<Schemas['TagCount'][]>([]);

	/** Typing works without them, so a failure needs no message. */
	async load() {
		this.all = await unwrap(app.api.GET('/api/v1/tags')).catch(() => this.all);
	}
}

export const knownTags = new KnownTags();
