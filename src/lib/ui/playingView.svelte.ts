type View = 'art' | 'lyrics' | 'queue';

/** The screen of the song that is playing: what it shows, and where people came from. */
class PlayingView {
	/** Small screens show one of these at a time. Large ones have room for the queue next to the art. */
	now = $state<View>('art');
	/** The last page before the player, as an address */
	origin = '/';
	/** Whether the browser's own way back leads there, which also keeps the scroll position */
	direct = false;

	toggle(view: View) {
		this.now = this.now === view ? 'art' : view;
	}
}

export const playingView = new PlayingView();
