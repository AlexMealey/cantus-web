import type { QueueItem } from '../player/items';

export type Action = { label: string; run: () => unknown };

/** The one menu for songs, albums and playlists, plus short confirmations. */
class Menu {
	title = $state('');
	items = $state.raw<QueueItem[]>([]);
	actions = $state.raw<Action[]>([]);
	notice = $state('');
	private timer?: ReturnType<typeof setTimeout>;

	open(title: string, items: QueueItem[], actions: Action[] = []) {
		this.title = title;
		this.items = items;
		this.actions = actions;
	}

	close() {
		this.items = [];
	}

	say(text: string) {
		this.notice = text;
		clearTimeout(this.timer);
		this.timer = setTimeout(() => (this.notice = ''), 4000);
	}
}

export const menu = new Menu();
