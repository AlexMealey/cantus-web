import createClient from 'openapi-fetch';
import type { components, paths } from './schema';

export type Schemas = components['schemas'];

/** A failure with a message to show the person. `code` is "offline" if the server was not reached. */
export class ApiError extends Error {
	constructor(
		readonly code: string,
		message: string
	) {
		super(message);
	}
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

const timedFetch: typeof fetch = (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(20_000) });

/** Calls that need no sign-in. */
export const publicApi = (origin: string) => createClient<paths>({ baseUrl: origin, fetch: timedFetch });

/** Returns the reply's data, or throws an `ApiError`. */
export async function unwrap<T>(
	call: Promise<{ data?: T; error?: unknown; response: Response }>
): Promise<T> {
	let result;
	try {
		result = await call;
	} catch (error) {
		if (error instanceof ApiError) throw error;
		throw new ApiError('offline', 'Could not reach the server. Check your connection and try again.');
	}
	if (result.response.ok) return result.data as T;
	const detail = (result.error as Partial<Schemas['ErrorBody']> | undefined)?.error;
	throw new ApiError(detail?.code ?? 'unknown', detail?.message ?? `The server answered with error ${result.response.status}.`);
}

/** Asks an address whether it is a Cantus server. */
export async function identify(origin: string): Promise<Schemas['ServerInfo']> {
	const notCantus = new ApiError('not_cantus', `${origin} answered, but it is not a Cantus server.`);
	let data;
	try {
		({ data } = await publicApi(origin).GET('/api/v1/server'));
	} catch (error) {
		if (error instanceof SyntaxError) throw notCantus; // e.g. a website answering with HTML
		// Browsers report "offline", "refused" and "blocked by CORS" identically.
		throw new ApiError(
			'offline',
			`Could not reach a Cantus server at ${origin}. Check the address, and that the server allows ${location.origin}.`
		);
	}
	if (typeof data?.id !== 'string' || typeof data.name !== 'string') throw notCantus;
	return data;
}
