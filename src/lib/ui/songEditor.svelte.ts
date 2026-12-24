import type { QueueItem } from '../player/items';

/** The song whose details are being corrected, if any. */
class SongEditor {
	song = $state.raw<QueueItem>();

	open(song: QueueItem) {
		this.song = song;
	}

	close() {
		this.song = undefined;
	}
}

export const songEditor = new SongEditor();
