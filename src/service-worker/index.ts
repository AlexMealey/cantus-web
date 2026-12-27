import { assets, immutable } from '$app/manifest';
import { version } from '$app/env';
import { self } from '$app/service-worker';

const CACHE = `app-${version}`;
const at = (path: string) => new URL(path, self.registration.scope).href;

self.addEventListener('install', (event) => {
	const files = ['', ...immutable.map((f) => f.path), ...assets.map((f) => f.path)].map((p) => at(p.replace(/^\//, '')));
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([...new Set(files)])));
});

// Someone pressed "Update". Otherwise a new version waits until the app is closed everywhere.
self.addEventListener('message', (event) => {
	if (event.data === 'activate') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys()) {
				if (key.startsWith('app-') && key !== CACHE) await caches.delete(key);
			}
			await self.clients.claim();
		})()
	);
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	// The API may share this origin when the server also hosts the app.
	if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
	event.respondWith(
		(async () => {
			const cache = await caches.open(CACHE);
			// Hosts often send "Vary: Origin", which would make crossorigin scripts miss the cache offline.
			const hit = await cache.match(request.mode === 'navigate' ? at('') : request, { ignoreVary: true });
			return hit ?? fetch(request);
		})()
	);
});
