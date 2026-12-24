import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			csp: {
				mode: 'hash',
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					// Svelte and app.html use style attributes.
					'style-src': ['self', 'unsafe-inline'],
					// People choose their own server. Plain http is only accepted for this computer.
					'connect-src': ['self', 'blob:', 'https:', 'wss:', 'http://localhost:*', 'http://127.0.0.1:*', 'ws://localhost:*', 'ws://127.0.0.1:*'],
					'img-src': ['self', 'https:', 'blob:', 'data:', 'http://localhost:*', 'http://127.0.0.1:*'],
					'media-src': ['self', 'https:', 'blob:', 'http://localhost:*', 'http://127.0.0.1:*'],
					'object-src': ['none'],
					'base-uri': ['none'],
					'form-action': ['self']
				}
			},
			// A single-page app: every address is answered with index.html, so its paths must not depend on the address.
			paths: { relative: false },
			adapter: adapter({ fallback: 'index.html' })
		})
	],
	// The security policy blocks fonts inlined as data: addresses.
	build: { assetsInlineLimit: 0 },
	// Comparing fingerprints takes seconds on a busy computer.
	test: { include: ['src/**/*.test.ts'], testTimeout: 20_000 }
});
