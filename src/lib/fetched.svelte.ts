import { messageOf } from './api/client';
import { isSaved } from './offline/connection.svelte';

/** Loads data for a screen, again whenever something that `get` reads at once changes. */
export function fetched<T>(get: () => Promise<T>) {
	let data = $state.raw<T>();
	let error = $state('');
	let latest = 0;

	/** Keeps showing the old data meanwhile. */
	async function reload() {
		const mine = ++latest;
		try {
			const found = await get();
			if (mine === latest) [data, error] = [found, ''];
		} catch (e) {
			if (mine === latest) error = messageOf(e);
		}
	}

	$effect(() => {
		data = undefined;
		error = '';
		void reload();
		return () => void latest++;
	});

	// Coming back online replaces what was missing or came from downloads.
	$effect(() => {
		const online = () => void ((error || isSaved(data)) && reload());
		addEventListener('online', online);
		return () => removeEventListener('online', online);
	});

	return {
		get data() {
			return data;
		},
		set data(value) {
			data = value;
		},
		get error() {
			return error;
		},
		set error(value) {
			error = value;
		},
		reload
	};
}
