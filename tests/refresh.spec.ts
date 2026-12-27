import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { flac, melody } from './flac';
import { newPage, open, openSettings, press, setUp, shot, useServer } from './server';

// Stands in for MusicBrainz and the Cover Art Archive.
const mbid = 'e32a3f0b-1c19-3170-bb1c-650893774744';
const by = [{ name: 'Feint', joinphrase: ' feat. ' }, { name: 'Laura Brehm', joinphrase: '' }];
const group = { id: 'aaaa3f0b-1c19-3170-bb1c-650893774744', 'primary-type': 'EP', 'first-release-date': '2013-05-01' };
const release = {
	id: mbid, title: 'Words', score: 100, 'artist-credit': [{ name: 'Feint' }], 'track-count': 1, 'release-group': group,
	genres: [{ name: 'liquid funk', count: 3 }], media: [{ position: 1, tracks: [{ position: 1, title: 'We Won’t Be Alone', length: 3000, 'artist-credit': by }] }]
};
let services: Server;
let base: string;
/** In milliseconds. Another length means another version. */
let length = 3000;
let online = false;
test.beforeAll(async () => {
	services = createServer((request, response) => {
		const { pathname } = new URL(request.url!, 'http://x');
		const reply = (value: unknown) => void response.end(JSON.stringify(value));
		if (!online) return reply({ releases: [], recordings: [] });
		if (pathname.startsWith(`/art/release/${mbid}/front-`)) return void response.end(readFileSync('static/icon-512.png'));
		if (pathname === '/mb/release/') return reply({ releases: [release] });
		if (pathname === `/mb/release/${mbid}`) return reply(release);
		if (pathname === '/mb/recording/') return reply({ recordings: [{ title: 'Loose One', score: 100, length, 'artist-credit': by, 'first-release-date': '2013' }] });
		response.statusCode = 404;
		response.end();
	});
	await new Promise<void>((resolve) => services.listen(0, '127.0.0.1', resolve));
	base = `http://127.0.0.1:${(services.address() as AddressInfo).port}`;
});
test.afterAll(() => void services.close());
test.beforeEach(() => void ([online, length] = [false, 3000]));
useServer(() => ({ CANTUS_MUSICBRAINZ_URL: `${base}/mb`, CANTUS_COVER_ART_URL: `${base}/art`, CANTUS_LRCLIB_URL: `${base}/lrc` }));

/** Adds music while lookups are off, and turns them on afterwards. */
async function add(page: Page, tags: Record<string, string>) {
	await open(page, 'Add music');
	await page.getByLabel('Choose files').setInputFiles([{ name: 'a.flac', mimeType: 'audio/flac', buffer: flac(melody(1, 44100, { seconds: 3 }), 44100, tags) }]);
	await page.getByRole('button', { name: 'Add to library' }).click();
	await expect(page.getByRole('status').getByText(/^Added/)).toBeVisible();
	online = true;
	await openSettings(page, 'Server');
	await page.getByLabel('Contact address').fill('https://music.example');
	await page.getByRole('button', { name: 'Save address' }).click();
	await expect(page.getByText('Online lookups are on.')).toBeVisible();
}

test('an album gets its details from MusicBrainz, once', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await add(page, { TITLE: 'we wont be alone', ARTIST: 'Feint', ALBUM: 'words' });
	await open(page, 'Home');
	const main = page.locator('main');
	await main.getByRole('link', { name: 'words' }).first().click();
	await shot(page, 'refresh-before');
	await press(page, 'Update details');
	await expect(page.getByText('Updated from MusicBrainz.', { exact: false })).toBeVisible();
	await expect(main.getByRole('heading', { name: 'Words', exact: true })).toBeVisible();
	await expect(main.getByText('EP · 2013', { exact: false })).toBeVisible();
	await expect(main.getByText('We Won’t Be Alone')).toBeVisible();
	await expect(main.getByText('Laura Brehm')).toBeVisible();
	await expect(main.getByRole('link', { name: 'liquid funk' })).toBeVisible();
	await expect(main.locator('.art img')).toBeVisible();
	await shot(page, 'refresh-after');
	await press(page, 'Update details');
	await expect(page.getByText('Nothing to update', { exact: false })).toBeVisible();
});

test('an album without a certain match is left to a person', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await add(page, { TITLE: 'Other', ARTIST: 'Feint', ALBUM: 'Words and more' });
	await open(page, 'Home');
	await page.locator('main').getByRole('link', { name: 'Words and more' }).first().click();
	await press(page, 'Update details');
	const dialog = page.getByRole('dialog', { name: 'Find on MusicBrainz' });
	await expect(dialog.getByRole('button', { name: /^Words/ })).toBeVisible();
	await shot(page, 'refresh-find');
});

test('a song is updated, or shown for checking if it may be another version', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	length = 60_000;
	await add(page, { TITLE: 'loose one', ARTIST: 'feint' });
	await open(page, 'Search');
	await page.getByRole('searchbox', { name: 'Search' }).fill('loose');
	const update = async () => {
		await page.getByRole('button', { name: /^More for loose one/i }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Update details' }).click();
	};
	await update();
	const editor = page.getByRole('dialog', { name: 'Edit song' });
	await expect(editor.getByLabel('Artists')).toHaveValue('Feint feat. Laura Brehm');
	await expect(editor.getByText('Check it before saving.', { exact: false })).toBeVisible();
	await shot(page, 'refresh-song');
	await editor.getByLabel('Year').fill('');
	await editor.getByRole('button', { name: 'Cancel' }).click();
	await expect(page.locator('main').getByText('loose one')).toBeVisible();

	// Opened the usual way, nothing of that is left.
	await page.getByRole('button', { name: /^More for loose one/i }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Edit song' }).click();
	await expect(editor.getByLabel('Artists')).toHaveValue('feint');
	await editor.getByRole('button', { name: 'Cancel' }).click();
});

test('a song with a certain match is updated at once', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await add(page, { TITLE: 'loose one', ARTIST: 'feint' });
	await open(page, 'Search');
	await page.getByRole('searchbox', { name: 'Search' }).fill('loose');
	await page.getByRole('button', { name: /^More for loose one/i }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Update details' }).click();
	await expect(page.getByText('Updated from MusicBrainz.', { exact: false })).toBeVisible();
	await expect(page.locator('main').getByText('Loose One')).toBeVisible();
	await expect(page.locator('main').getByText('Laura Brehm')).toBeVisible();
});
