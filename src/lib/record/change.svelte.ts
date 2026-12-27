import { untrack } from 'svelte';

/** What a record looks like. `id` tells songs apart. */
export type Pressing = { id: string; cover: string; colour: string };

const LEAVING = 900;
const ARRIVING = 850;

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Swaps one record for the next. The music never waits for it, and quick skips go straight to the newest song. */
export class RecordChange {
	/** The record that can be seen, which is still the old one while that leaves */
	seen = $state.raw<Pressing>({ id: '', cover: '', colour: '' });
	phase = $state<'still' | 'leaving' | 'arriving'>('still');
	private newest: () => Pressing;
	private timer?: ReturnType<typeof setTimeout>;

	/** Call it while a component is being set up. */
	constructor(newest: () => Pressing) {
		this.newest = newest;
		this.seen = newest();
		$effect.pre(() => {
			const next = newest();
			untrack(() => this.follow(next));
		});
		$effect(() => () => clearTimeout(this.timer));
	}

	private follow(next: Pressing) {
		// Its cover or colour may be known a little later.
		if (next.id === this.seen.id && this.phase !== 'leaving') return void (this.seen = next);
		if (calm() || !this.seen.id) return void (this.seen = next);
		// The one on its way out makes room for whichever is the newest by then.
		if (this.phase === 'leaving') return;
		if (this.phase === 'arriving') return void (this.seen = next);
		this.phase = 'leaving';
		this.timer = setTimeout(() => {
			this.seen = this.newest();
			this.phase = 'arriving';
			this.timer = setTimeout(() => (this.phase = 'still'), ARRIVING);
		}, LEAVING);
	}
}
