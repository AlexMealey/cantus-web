import createClient from 'openapi-fetch';
import { ApiError, publicApi, unwrap, type Schemas } from '../api/client';
import type { paths } from '../api/schema';
import { db, saveServer, type SavedServer, type Session } from '../servers/db';

type SignedIn = Schemas['SignedIn'];

const toSession = (serverId: string, tokens: SignedIn): Session => ({
	serverId,
	access: tokens.access_token,
	accessExpiresAt: Date.now() + tokens.access_expires_in * 1000,
	refresh: tokens.refresh_token,
	user: tokens.user
});

/** Remembers a new sign-in and makes its server the current one. */
export async function signedIn(server: Omit<SavedServer, 'lastUsed'>, tokens: SignedIn) {
	await db.transaction('rw', db.servers, db.sessions, async () => {
		await saveServer(server);
		await db.sessions.put(toSession(server.id, tokens));
	});
}

/**
 * Returns a working access token, refreshing it when needed. `rejected` is a token the server just refused.
 * The lock makes tabs take turns: a refresh token works once, and using it twice ends the session.
 */
export async function accessToken(server: SavedServer, rejected?: string): Promise<string> {
	const usable = (s?: Session) => s && s.access !== rejected && s.accessExpiresAt > Date.now() + 30_000;
	const signedOut = new ApiError('unauthorized', 'You have been signed out. Sign in again.');

	const saved = await db.sessions.get(server.id);
	if (!saved) throw signedOut;
	if (usable(saved)) return saved.access;

	return navigator.locks.request(`cantus-refresh-${server.id}`, async () => {
		const latest = await db.sessions.get(server.id);
		if (!latest) throw signedOut;
		if (usable(latest)) return latest.access;
		try {
			const tokens = await unwrap(
				publicApi(server.origin).POST('/api/v1/auth/refresh', { body: { refresh_token: latest.refresh } })
			);
			const next = toSession(server.id, tokens);
			// `update` leaves nothing behind if the person signed out in the meantime.
			await db.sessions.update(server.id, next);
			return next.access;
		} catch (error) {
			if (!(error instanceof ApiError) || error.code !== 'unauthorized') throw error;
			await db.sessions.delete(server.id);
			throw signedOut;
		}
	});
}

/** An API client that signs its requests, and retries once with a fresh token. */
export const authorizedApi = (server: SavedServer) =>
	createClient<paths>({
		baseUrl: server.origin,
		fetch: async (request) => {
			const send = (token: string) => {
				const copy = new Request(request.clone(), { signal: AbortSignal.timeout(20_000) });
				copy.headers.set('Authorization', `Bearer ${token}`);
				return fetch(copy);
			};
			const token = await accessToken(server);
			const response = await send(token);
			return response.status === 401 ? send(await accessToken(server, token)) : response;
		}
	});

export async function signOut(server: SavedServer) {
	// Best effort: signing out must also work offline.
	await unwrap(authorizedApi(server).POST('/api/v1/auth/logout')).catch(() => {});
	await db.sessions.delete(server.id);
}
