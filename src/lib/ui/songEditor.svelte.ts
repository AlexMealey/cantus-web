import type { Schemas } from '../api/client';
import type { QueueItem } from '../player/items';

/** The song whose details are being corrected, if any. */
class SongEditor {
	song = $state.raw<QueueItem>();

	/** What MusicBrainz has for it, if a person should check that */
	found?: Schemas['FoundSong'];

	open(song: QueueItem, found?: Schemas['FoundSong']) {
		this.found = found;
		this.song = song;
	}

	close() {
		this.song = undefined;
	}
}

export const songEditor = new SongEditor();
