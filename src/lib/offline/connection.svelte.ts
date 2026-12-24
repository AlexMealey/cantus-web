import { ApiError } from '../api/client';

/** Longer than a slow connection needs, shorter than anyone wants to wait for something they have here. */
const PATIENCE = 5000;

class Connection {
	/** The server was out of reach the last time that anything was asked */
	offline = $state(false);
}
export const connection = new Connection();
if (typeof addEventListener !== 'undefined') {
	addEventListener('offline', () => (connection.offline = true));
	addEventListener('online', () => (connection.offline = false));
}

const fromDevice = new WeakSet<object>();
/** Whether this came from downloads and may be incomplete */
export const isSaved = (data: unknown) => typeof data === 'object' && data !== null && fromDevice.has(data);

/** Asks the server, or uses downloads if it does not answer. */
export async function orSaved<T extends object>(ask: () => Promise<T>, saved: () => Promise<T | undefined>): Promise<T> {
	const useSaved = async () => {
		const found = await saved();
		if (!found) return;
		connection.offline = true;
		fromDevice.add(found);
		return found;
	};
	if (!navigator.onLine) {
		const found = await useSaved();
		if (found) return found;
	}
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		const slow = new Promise<undefined>((resolve) => (timer = setTimeout(() => resolve(undefined), PATIENCE)));
		const asked = ask();
		const answer = await Promise.race([asked, slow]);
		if (!answer) {
			asked.catch(() => {});
			return (await useSaved()) ?? (await asked);
		}
		connection.offline = false;
		return answer;
	} catch (error) {
		if (error instanceof ApiError && error.code === 'offline') {
			const found = await useSaved();
			if (found) return found;
			connection.offline = true;
		}
		throw error;
	} finally {
		clearTimeout(timer);
	}
}
