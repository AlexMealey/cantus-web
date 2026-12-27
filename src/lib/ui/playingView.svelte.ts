import { load, save } from '../preferences';

type View = 'art' | 'lyrics' | 'queue';
const KEY = 'cantus.playing';

/** The screen of the song that is playing: what it shows, and where people came from. */
class PlayingView {
	/** Next to the art where there is room, and in its place elsewhere */
	now = $state<View>('art');
	/** The last page before the player, as an address */
	origin = '/';
	/** Whether the browser's own way back leads there, which also keeps the scroll position */
	direct = false;

	/** `beside` is whether there is room next to the art. Only then does this device remember the queue. */
	toggle(view: View, beside = false) {
		this.now = this.now === view ? 'art' : view;
		if (beside && view === 'queue') save(KEY, { queue: this.now === 'queue' });
	}

	/** Opens the queue if it was left open. Lyrics that someone just asked for stay. */
	restore() {
		if (this.now === 'art' && load(KEY, { queue: false }).queue) this.now = 'queue';
	}
}

export const playingView = new PlayingView();
