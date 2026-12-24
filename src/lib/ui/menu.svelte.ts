import type { QueueItem } from '../player/items';
import type { Content, Kind } from '../offline/types';
import type { IconName } from './Icon.svelte';

export type Action = { label: string; icon: IconName; run: () => unknown };

/** Something that has a menu. */
export type Target = {
	title: string;
	/** Set if it is about one song */
	song?: QueueItem;
	/** Lists of albums do not know their songs, so these can be fetched when needed. */
	songs: QueueItem[] | (() => Promise<QueueItem[]>);
	download?: { kind: Kind; id: string; load: () => Promise<Content> };
	actions?: Action[];
};
export type Place = { x: number; y: number };

export type Question = { title: string; text: string; yes: string; no: string; run: () => Promise<unknown> };

/** The one menu for songs, albums, artists and playlists, plus short confirmations. */
class Menu {
	target = $state.raw<Target>();
	/** Where to show it on larger screens */
	place = $state.raw<Place>();
	question = $state.raw<Question>();
	notice = $state('');
	private timer?: ReturnType<typeof setTimeout>;

	open(target: Target, place?: Place) {
		this.target = target;
		this.place = place;
	}

	/** Opens below the button that was pressed. */
	openAt(target: Target, event: MouseEvent) {
		const { left, bottom } = (event.currentTarget as Element).getBoundingClientRect();
		this.open(target, { x: left, y: bottom + 4 });
	}

	close() {
		this.target = undefined;
	}

	ask(question: Question) {
		this.question = question;
	}

	say(text: string) {
		this.notice = text;
		clearTimeout(this.timer);
		this.timer = setTimeout(() => (this.notice = ''), 4000);
	}
}

export const menu = new Menu();
