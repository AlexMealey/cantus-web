import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { preview } from 'vite';

test('connects to a server, remembers it, and opens offline', async ({ page }) => {
	const backend = createServer((_, res) => {
		res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
		res.end(JSON.stringify({ id: 'test-server', name: 'Living room', version: '0.0.0', setup_required: false }));
	});
	await new Promise<void>((done) => backend.listen(0, '127.0.0.1', done));
	const web = await preview({ preview: { port: 0 }, logLevel: 'error' });
	const origin = `http://localhost:${(web.httpServer.address() as AddressInfo).port}`;
	try {
		await page.goto(origin);
		await page.getByLabel('Server address').fill('http://music.example.com');
		await page.getByRole('button', { name: 'Connect' }).click();
		await expect(page.getByRole('alert')).toContainText('must use https');

		await page.getByLabel('Server address').fill('http://localhost:1');
		await page.getByRole('button', { name: 'Connect' }).click();
		await expect(page.getByRole('alert')).toContainText('Could not reach');

		// The web host itself is reachable but is not a Cantus server.
		await page.getByLabel('Server address').fill(origin);
		await page.getByRole('button', { name: 'Connect' }).click();
		await expect(page.getByRole('alert')).toContainText('not a Cantus server');

		await page.getByLabel('Server address').fill(`http://localhost:${(backend.address() as AddressInfo).port}`);
		await page.getByRole('button', { name: 'Connect' }).click();
		await expect(page.getByRole('heading', { name: 'Living room' })).toBeVisible();

		await page.waitForFunction(() => !!navigator.serviceWorker.controller);
		await web.close();
		await page.goto(`${origin}/any/deep/link`);
		await page.goto(origin);
		await expect(page.getByRole('heading', { name: 'Living room' })).toBeVisible();
	} finally {
		backend.close();
		await web.close().catch(() => {});
	}
});
