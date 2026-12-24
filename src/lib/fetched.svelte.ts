import { messageOf } from './api/client';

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
