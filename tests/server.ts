import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';

// Runs against the real server, from the neighbouring repository unless told otherwise.
const BINARY = process.env.CANTUS_SERVER_BIN ?? '../cantus-server/target/debug/cantus-server';

export const PASSWORD = 'correct horse battery';
export let web: PreviewServer;
export let server: ChildProcess;
let data: string;
export let app: string;
export let api: string;
let setupToken: string;

/** Call once in every test file: gives each test a new server with no accounts. `settings` are more variables for it. */
export function useServer(settings: () => Record<string, string> = () => ({})) {
	test.skip(!existsSync(BINARY), `No server at ${BINARY}. Build cantus-server or set CANTUS_SERVER_BIN.`);

	test.beforeEach(async () => {
		web = await preview({ preview: { port: 0 }, logLevel: 'error' });
		app = `http://localhost:${(web.httpServer.address() as AddressInfo).port}`;
		data = mkdtempSync(join(tmpdir(), 'cantus-e2e-'));
		server = spawn(BINARY, {
			env: { CANTUS_LISTEN: '127.0.0.1:0', CANTUS_DATA_DIR: data, CANTUS_CORS_ORIGINS: app, CANTUS_SERVER_NAME: 'Home', ...settings() }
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
}

export async function newPage(browser: Browser) {
	const page = await (await browser.newContext(test.info().project.use)).newPage();
	page.on('pageerror', (error) => expect.soft(error, 'uncaught page error').toBeUndefined());
	page.on('console', (message) => expect.soft(message.text()).not.toContain('Content Security Policy'));
	return page;
}

export async function setUp(page: Page, username = 'root') {
	await page.goto(app);
	await expect(page.getByLabel('Server address')).toBeVisible();
	await shot(page, 'connect');
	await page.getByLabel('Server address').fill(api);
	await page.getByRole('button', { name: 'Connect' }).click();
	await page.getByLabel('Setup token').fill(setupToken);
	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByRole('heading', { name: `Hi, ${username}` })).toBeVisible();
}

export const expectFits = async (page: Page) =>
	expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

/** Saves a picture when SHOTS names a folder. */
export async function shot(page: Page, name: string) {
	if (!process.env.SHOTS) return;
	await page.evaluate(() => document.fonts.ready);
	await page.screenshot({ path: `${process.env.SHOTS}/${name}-${test.info().project.name}.png` });
}

/** Types a colour of one's own into a colour picker. */
export async function pickColour(page: Page, label: string, colour: string) {
	const picker = page.getByRole('group', { name: label, exact: true });
	await picker.getByLabel('Custom colour').check();
	await picker.getByLabel('Colour code').fill(colour);
}

/** Opens a page from the navigation. Phones reach adding music and the account from Home, and the settings from there. */
export async function open(page: Page, name: 'Home' | 'Search' | 'Playlists' | 'Add music' | 'Friends' | 'Account' | 'Settings') {
	const nav = page.getByRole('navigation');
	const phone = test.info().project.name === 'phone';
	// The playing song has a phone's whole screen.
	const back = page.getByRole('button', { name: 'Back', exact: true });
	if (await back.isVisible()) {
		await back.click();
		await expect(back).toBeHidden();
	}
	// While a song is loaded, the phone's navigation is behind a button.
	const menu = page.getByRole('button', { name: 'Open navigation' });
	if (await menu.isVisible()) await menu.click();
	const main = page.locator('main');
	if (phone && (name === 'Add music' || name === 'Account' || name === 'Settings')) {
		await nav.getByRole('link', { name: 'Home' }).click();
		await main.getByRole('link', { name: name === 'Settings' ? 'Account' : name, exact: true }).first().click();
		if (name === 'Settings') await main.getByRole('link', { name, exact: true }).click();
	} else if (name === 'Account') {
		await nav.getByRole('link', { name: 'Settings' }).first().click();
		await page.getByRole('tab', { name }).click();
	} else {
		await nav.getByRole('link', { name }).first().click();
	}
	// It stays open until someone wants the player back.
	const player = page.getByRole('button', { name: 'Show player' });
	if (await player.isVisible()) await player.click();
}

/** Goes where phones have the player's other buttons and the position. Larger screens have them on every page. */
export async function openPlaying(page: Page) {
	if (test.info().project.name === 'phone') await page.getByRole('link', { name: /^Now playing: / }).click();
}

/** Shows the queue on the playing screen: next to the art where there is room, or in its place. */
export async function openQueue(page: Page) {
	const button = page.getByRole('button', { name: 'Queue', exact: true });
	if ((await button.getAttribute('aria-pressed')) === 'false') await button.click();
	await expect(page.getByRole('region', { name: 'Queue' })).toBeVisible();
}

/** Files that name no album stay songs of their own until someone makes an album of them. */
export async function makeAlbum(page: Page, title: string, artists: string) {
	const button = page.getByRole('button', { name: /^(Make an album of|Put it on an album)/ });
	const name = page.getByLabel('Album title');
	await button.or(name).first().waitFor();
	if (await button.isVisible()) await button.click();
	await name.fill(title);
	await page.getByLabel('Album artists').fill(artists);
}

/** Phones show only the number and title of a song in the album form until someone asks for more. */
export async function showDetails(page: Page, index = 0) {
	const button = page.getByRole('button', { name: /^Details of/ }).nth(index);
	if (test.info().project.name === 'phone' && (await button.getAttribute('aria-expanded')) === 'false') await button.click();
}

/** Opens one of the tabs in the settings. On phones, the account is a screen of its own. */
export async function openSettings(page: Page, tab: 'General' | 'Music' | 'People' | 'Account') {
	if (tab === 'Account') return open(page, 'Account');
	await open(page, 'Settings');
	await page.getByRole('tab', { name: tab }).click();
	await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
}

/** Opens the administrator's page. Phones link to it from the account, larger screens from the settings. */
export async function openServerSettings(page: Page) {
	await open(page, test.info().project.name === 'phone' ? 'Account' : 'Settings');
	await page.locator('main').getByRole('link', { name: 'Server settings' }).click();
	await expect(page.getByRole('heading', { name: 'Server settings' })).toBeVisible();
}

/** Expects the server settings to be open. */
export async function turnOnLookups(page: Page) {
	await page.getByLabel('Contact address').fill('https://music.example');
	await page.getByRole('switch', { name: 'Look up music online' }).click();
	await expect(page.getByText('Online lookups are on.')).toBeVisible();
}

/** Presses one of an album's or playlist's buttons. Phones keep the less common ones in the menu. */
export async function press(page: Page, name: string) {
	if (test.info().project.name === 'phone') {
		await page.getByRole('button', { name: 'More', exact: true }).click();
		await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
	} else {
		const main = page.locator('main');
		await main.getByRole('button', { name, exact: true }).or(main.getByRole('link', { name, exact: true })).click();
	}
}
