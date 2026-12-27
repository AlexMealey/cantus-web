import { load, save } from '../preferences';
import { defaults, scenes, upgrade, type Settings, type Shown } from './settings';

const KEY = 'cantus.record';

/** How the record view looks on this device. */
class Look {
	private saved = $state.raw<Settings>(upgrade(load(KEY, {})));

	get now() {
		return this.saved;
	}

	/** The details that the current scene shows */
	get shown() {
		return this.saved.shown[this.saved.scene];
	}

	set(change: Partial<Settings>) {
		this.saved = { ...this.saved, ...change };
		save(KEY, this.saved);
	}

	/** Changes details of the current scene only. */
	show(change: Partial<Shown>) {
		this.set({ shown: { ...this.saved.shown, [this.saved.scene]: { ...this.shown, ...change } } });
	}

	nextScene() {
		this.set({ scene: scenes[(scenes.indexOf(this.saved.scene) + 1) % scenes.length] });
	}

	reset() {
		this.set({ ...defaults, scene: this.saved.scene });
	}
}

export const look = new Look();
