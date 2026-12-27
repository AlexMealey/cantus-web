import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { app, expectFits, newPage, open, openSettings, setUp, shot, useServer, web } from './server';

useServer();

/** Makes the host serve another version of the service worker, as after a release. */
function release(ending = '// next') {
	const script = `${readFileSync('build/service-worker.js', 'utf8')}\n${ending}`;
	web.middlewares.stack.unshift({
		route: '',
		handle: (request: { url?: string }, response: { setHeader(name: string, value: string): void; end(body: string): void }, next: () => void) => {
			if (!request.url?.startsWith('/service-worker.js')) return next();
			response.setHeader('Content-Type', 'text/javascript');
			response.end(script);
		}
	});
}

/** Drops requests for the service worker until the returned function is called. */
function unreachable() {
	const layer = {
		route: '',
		handle: (request: { url?: string; socket: { destroy(): void } }, _: unknown, next: () => void) =>
			request.url?.startsWith('/service-worker.js') ? request.socket.destroy() : next()
	};
	const { stack } = web.middlewares;
	stack.unshift(layer);
	return () => void stack.splice(stack.indexOf(layer), 1);
}

const controlled = (page: Page) => page.waitForFunction(() => !!navigator.serviceWorker.controller);
const mark = (page: Page) => page.evaluate(() => void Object.assign(window, { old: true }));
const isOld = (page: Page) => page.evaluate(() => 'old' in window);
const waiting = (page: Page) => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting);

test('looks for a new version and restarts into it', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await controlled(page);
	await openSettings(page, 'General');
	const check = page.getByRole('button', { name: 'Check for updates' });
	await check.click();
	await expect(page.getByText('This is the newest version.')).toBeVisible();
	await shot(page, 'update-check');

	// Playwright's offline mode does not reach the browser's own look for a new version.
	const back = unreachable();
	await check.click();
	await expect(page.getByText('Could not look for a new version.')).toBeVisible();
	back();

	release();
	await mark(page);
	await check.click();
	const button = page.getByRole('button', { name: 'Update', exact: true });
	await expect(button).toBeVisible();
	await shot(page, 'update-settings');
	await open(page, 'Home');
	await expect(page.getByText('A new version is ready.')).toBeVisible();
	await expectFits(page);
	await shot(page, 'update-home');
	expect(await isOld(page)).toBe(true);

	await button.click();
	await expect.poll(() => isOld(page).catch(() => true)).toBe(false);
	await expect(page.getByRole('heading', { name: 'Hi, root' })).toBeVisible();
	await expect(button).toBeHidden();
	expect(await waiting(page)).toBe(false);
});

test('notices a new version by itself, and leaves other tabs alone', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await controlled(page);
	await expect(page.getByText('A new version is ready.')).toBeHidden();
	const other = await page.context().newPage();
	await other.goto(app);
	await expect(other.getByRole('heading', { name: 'Hi, root' })).toBeVisible();
	await mark(other);

	release();
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	const button = (tab: Page) => tab.getByRole('button', { name: 'Update', exact: true });
	await expect(button(page)).toBeVisible();
	await mark(page);
	await button(page).click();
	await expect.poll(() => isOld(page).catch(() => true)).toBe(false);
	await expect(button(page)).toBeHidden();

	// The other tab may be playing music. It restarts when asked to.
	await expect(button(other)).toBeVisible();
	expect(await isOld(other)).toBe(true);
	await button(other).click();
	await expect.poll(() => isOld(other).catch(() => true)).toBe(false);
	await expect(other.getByRole('heading', { name: 'Hi, root' })).toBeVisible();
	await expect(button(other)).toBeHidden();
});

test('says when a new version cannot be stored', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await controlled(page);
	await openSettings(page, 'General');
	release("self.addEventListener('install', (event) => event.waitUntil(Promise.reject(new Error('full'))));");
	await page.getByRole('button', { name: 'Check for updates' }).click();
	await expect(page.getByText('The new version could not be downloaded.')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Update', exact: true })).toBeHidden();
});
