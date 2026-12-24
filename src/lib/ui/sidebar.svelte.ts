import { MediaQuery } from 'svelte/reactivity';
import { load, save } from '../preferences';

const KEY = 'cantus.sidebar';

/** The navigation on larger screens. It shrinks to icons by itself until someone chooses. */
class Sidebar {
	private roomy = new MediaQuery('width >= 1100px');
	private saved = $state.raw(load(KEY, { wide: null as boolean | null }));

	get wide() {
		return this.saved.wide ?? this.roomy.current;
	}

	toggle() {
		this.saved = { wide: !this.wide };
		save(KEY, this.saved);
	}
}

export const sidebar = new Sidebar();
