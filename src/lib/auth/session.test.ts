import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db, type SavedServer } from '../servers/db';
import { unwrap } from '../api/client';
import { accessToken, authorizedApi, signedIn } from './session';

const server: SavedServer = { id: 's', origin: 'https://music.example.com', name: 'Home', lastUsed: 0 };
const user = { id: 'u', username: 'ana', role: 'listener' as const, permissions: [], overrides: {}, disabled: false, created_at: 0 };
const tokens = (n: number, expires = 900) => ({
	access_token: `access${n}`, access_expires_in: expires, refresh_token: `refresh${n}`, user
});
const json = (body: unknown, status = 200) => Response.json(body, { status });
const refused = () => json({ error: { code: 'unauthorized', message: 'Sign in' } }, 401);
const calls = vi.fn<(request: Request) => Promise<Response>>();

beforeEach(async () => {
	await db.sessions.clear();
	// Node has no Web Locks; one queue is enough here.
	let queue: Promise<unknown> = Promise.resolve();
	vi.stubGlobal('navigator', {
		locks: { request: (_: string, run: () => Promise<unknown>) => (queue = queue.then(run, run)) }
	});
	vi.stubGlobal('fetch', (input: Request, init?: RequestInit) => calls(new Request(input, init)));
});
afterEach(() => {
	calls.mockReset();
	vi.unstubAllGlobals();
});

it('refreshes once when several requests find an expired token', async () => {
	await signedIn(server, tokens(1, 0));
	calls.mockImplementation(async () => json(tokens(2)));
	expect(await Promise.all([1, 2, 3].map(() => accessToken(server)))).toEqual(['access2', 'access2', 'access2']);
	expect(calls).toHaveBeenCalledTimes(1);
	expect((await db.sessions.get('s'))?.refresh).toBe('refresh2');
});

it('retries a refused request with a new token, keeping its body', async () => {
	await signedIn(server, tokens(1));
	const seen: string[] = [];
	calls.mockImplementation(async (request) => {
		if (request.url.endsWith('/refresh')) return json(tokens(2));
		seen.push(`${request.headers.get('Authorization')} ${await request.text()}`);
		return seen.length === 1 ? refused() : json({ id: 'i', token: 't', expires_at: 1 });
	});
	await unwrap(authorizedApi(server).POST('/api/v1/invites', { body: { role: 'listener', note: '', expires_in_days: 1 } }));
	expect(seen[0]).toMatch(/^Bearer access1 \{.*listener/);
	expect(seen[1]).toBe(seen[0].replace('access1', 'access2'));
});

it('signs out when the server ends the session, but not when offline', async () => {
	await signedIn(server, tokens(1, 0));
	calls.mockRejectedValueOnce(new TypeError('network'));
	await expect(accessToken(server)).rejects.toMatchObject({ code: 'offline' });
	expect(await db.sessions.get('s')).toBeDefined();
	calls.mockImplementationOnce(async () => refused());
	await expect(accessToken(server)).rejects.toMatchObject({ code: 'unauthorized' });
	expect(await db.sessions.get('s')).toBeUndefined();
});
