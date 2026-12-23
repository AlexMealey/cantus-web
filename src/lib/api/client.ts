import createClient from 'openapi-fetch';
import type { paths } from './schema';

export const api = (origin: string) => createClient<paths>({ baseUrl: origin });

/** Asks an address whether it is a Cantus server. Throws a message to show the person. */
export async function identify(origin: string) {
	const notCantus = new Error(`${origin} answered, but it is not a Cantus server.`);
	let data;
	try {
		({ data } = await api(origin).GET('/api/v1/server', { signal: AbortSignal.timeout(10_000) }));
	} catch (error) {
		if (error instanceof SyntaxError) throw notCantus; // e.g. a website answering with HTML
		// Browsers report "offline", "refused" and "blocked by CORS" identically.
		throw new Error(`Could not reach a Cantus server at ${origin}. Check the address, and that the server allows ${location.origin}.`);
	}
	if (typeof data?.id !== 'string' || typeof data.name !== 'string') throw notCantus;
	return data;
}
