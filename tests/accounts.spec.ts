import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';

// Runs against the real server, from the neighbouring repository unless told otherwise.
const BINARY = process.env.CANTUS_SERVER_BIN ?? '../cantus-server/target/debug/cantus-server';
test.skip(!existsSync(BINARY), `No server at ${BINARY}. Build cantus-server or set CANTUS_SERVER_BIN.`);

const PASSWORD = 'correct horse battery';
let web: PreviewServer;
let server: ChildProcess;
let data: string;
let app: string;
let api: string;
let setupToken: string;

test.beforeEach(async () => {
	web = await preview({ preview: { port: 0 }, logLevel: 'error' });
	app = `http://localhost:${(web.httpServer.address() as AddressInfo).port}`;
	data = mkdtempSync(join(tmpdir(), 'cantus-e2e-'));
	server = spawn(BINARY, {
		env: { CANTUS_LISTEN: '127.0.0.1:0', CANTUS_DATA_DIR: data, CANTUS_CORS_ORIGINS: app, CANTUS_SERVER_NAME: 'Home' }
	});
	let log = '';
	await new Promise<void>((resolve, reject) => {
		server.once('exit', () => reject(new Error(`Server stopped:\n${log}`)));
		server.stderr!.on('data', (chunk) => {
			log += chunk;
			const address = /listening address=(\S+)/.exec(log);
			if (!address) return;
			api = `http://${address[1]}`;
			setupToken = /setup token (\w+)/.exec(log)![1];
			resolve();
		});
	});
});

test.afterEach(async () => {
	server.kill();
	await web.close().catch(() => {});
	rmSync(data, { recursive: true, force: true });
});

async function newPage(browser: Browser) {
	const page = await (await browser.newContext(test.info().project.use)).newPage();
	page.on('pageerror', (error) => expect.soft(error, 'uncaught page error').toBeUndefined());
	page.on('console', (message) => expect.soft(message.text()).not.toContain('Content Security Policy'));
	return page;
}

async function setUp(page: Page) {
	await page.goto(app);
	await page.getByLabel('Server address').fill(api);
	await page.getByRole('button', { name: 'Connect' }).click();
	await page.getByLabel('Setup token').fill(setupToken);
	await page.getByLabel('Username').fill('root');
	await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible();
}

const expectFits = async (page: Page) =>
	expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('invites someone, changes their access and resets their password', async ({ browser }) => {
	const admin = await newPage(browser);
	await setUp(admin);
	await admin.getByRole('link', { name: 'People' }).click();
	await admin.getByLabel('Who is it for?').fill('Ana');
	await admin.getByRole('button', { name: 'Create invite link' }).click();
	const invite = await admin.getByLabel('Invite link for Ana').inputValue();
	await expect(admin.getByRole('button', { name: 'Cancel invite for Ana' })).toBeVisible();

	const ana = await newPage(browser);
	await ana.goto(invite);
	await expect(ana.getByRole('heading', { name: 'Join Home' })).toBeVisible();
	await ana.getByLabel('Username').fill('ana');
	await ana.getByLabel('Password', { exact: true }).fill(PASSWORD);
	await ana.getByRole('button', { name: 'Create account' }).click();
	await expect(ana.getByText('Signed in as ana')).toBeVisible();
	await expect(ana.getByRole('link', { name: 'People' })).toHaveCount(0);

	// A used link explains itself.
	const late = await newPage(browser);
	await late.goto(invite);
	await expect(late.getByRole('alert')).toContainText('already used');

	await admin.reload();
	await admin.getByText('ana', { exact: false }).filter({ hasText: 'Listener' }).first().click();
	const upload = admin.getByRole('group', { name: 'Access for ana' }).getByLabel('Add music');
	const saved = admin.waitForResponse((r) => r.request().method() === 'PATCH');
	await upload.check();
	expect((await saved).status()).toBe(200);
	await admin.reload();
	await admin.locator('summary', { hasText: 'ana' }).click();
	await expect(upload).toBeChecked();
	await expectFits(admin);
	if (process.env.SHOTS) {
		await admin.screenshot({ path: `${process.env.SHOTS}/people-${test.info().project.name}.png`, fullPage: true });
	}

	await admin.getByRole('group', { name: 'Access for ana' }).getByRole('button', { name: /reset link/ }).click();
	const reset = await admin.getByLabel(/Password reset link for ana/).inputValue();
	await late.goto(reset);
	await late.reload(); // Only the part after # changed, and the tab showed an error.
	await expect(late.getByText('For ana on')).toBeVisible();
	await late.getByLabel('Password', { exact: true }).fill('a whole new password');
	await late.getByRole('button', { name: 'Save password' }).click();
	await expect(late.getByText('Signed in as ana')).toBeVisible();

	// The reset ended Ana's old session, which she notices at the next request.
	await ana.getByRole('link', { name: 'Settings' }).click();
	await expect(ana.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test('stays signed in through expiry, several tabs and being offline', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	const second = await page.context().newPage();

	// Both tabs find an expired token at once. Without turns, the server would see theft and end the session.
	await page.evaluate(
		() =>
			new Promise<void>((done, fail) => {
				const open = indexedDB.open('cantus');
				open.onerror = fail;
				open.onsuccess = () => {
					const store = open.result.transaction('sessions', 'readwrite').objectStore('sessions');
					store.getAll().onsuccess = (event) => {
						const [row] = (event.target as IDBRequest).result;
						store.put({ ...row, accessExpiresAt: 0 }).onsuccess = () => (open.result.close(), done());
					};
				};
			})
	);
	await Promise.all([page.goto(`${app}/settings`), second.goto(`${app}/settings`)]);
	for (const tab of [page, second]) {
		await expect(tab.getByText('This device', { exact: true })).toBeVisible();
	}
	await expectFits(page);
	if (process.env.SHOTS) {
		await page.screenshot({ path: `${process.env.SHOTS}/settings-${test.info().project.name}.png`, fullPage: true });
	}

	await page.waitForFunction(() => !!navigator.serviceWorker.controller);
	server.kill();
	await web.close();
	await page.goto(app);
	await expect(page.getByText('Signed in as root')).toBeVisible();

	// Signing out works offline, and reaches the other tab.
	await page.getByRole('link', { name: 'Settings' }).click();
	await expect(page.getByRole('alert')).toContainText('Could not reach the server');
	await page.getByRole('button', { name: 'Sign out of this device' }).click();
	await expect(second.getByRole('button', { name: 'Sign in' })).toBeVisible();
});
