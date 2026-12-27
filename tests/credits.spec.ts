import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { flac, melody } from './flac';
import { expectFits, newPage, open, openPlaying, openSettings, press, setUp, shot, showDetails, useServer } from './server';

// Several artists, songs without an album, and what is looked up without asking.

const mbid = 'e32a3f0b-1c19-3170-bb1c-650893774744';
const groupId = 'aaaa3f0b-1c19-3170-bb1c-650893774744';
const by = (name: string, guest?: string) => (guest ? [{ name, joinphrase: ' feat. ' }, { name: guest }] : [{ name }]);
const group = { id: groupId, 'primary-type': 'EP', 'first-release-date': '1999-05-01' };
const replies: Record<string, unknown> = {
	'/mb/release/': { releases: [{ id: mbid, title: 'Real Tones', score: 100, 'artist-credit': by('Tristam'), 'track-count': 2 }] },
	[`/mb/release/${mbid}`]: {
		id: mbid, title: 'Real Tones', 'artist-credit': by('Tristam'), 'release-group': group,
		media: [{ position: 1, tracks: [
			{ position: 1, title: 'Opening', length: 3000, 'artist-credit': by('Tristam', 'Braken') },
			{ position: 2, title: 'Closing', length: 3000, 'artist-credit': by('Tristam') }
		] }]
	},
	'/mb/recording/': {
		recordings: ['Opening', 'Closing'].map((title, index) => ({
			title, score: 100, length: 3000, 'artist-credit': by('Tristam'), 'first-release-date': '1999',
			releases: [{ id: mbid, title: 'Real Tones', 'artist-credit': by('Tristam'), 'release-group': { ...group, 'primary-type': 'Album' },
				media: [{ position: 1, track: [{ number: `${index + 1}` }] }] }]
		}))
	},
	'/lrc/get': { trackName: 'Opening', artistName: 'Tristam', duration: 3, syncedLyrics: '[00:00.00]Found by itself' }
};
let services: Server;
let base: string;
test.beforeAll(async () => {
	services = createServer((request, response) => {
		const path = new URL(request.url!, 'http://x').pathname;
		if (path.startsWith(`/art/release-group/${groupId}/front-`)) return void response.end(readFileSync('static/icon-512.png'));
		if (!(path in replies)) response.statusCode = 404;
		response.end(JSON.stringify(replies[path] ?? {}));
	});
	await new Promise<void>((resolve) => services.listen(0, '127.0.0.1', resolve));
	base = `http://127.0.0.1:${(services.address() as AddressInfo).port}`;
});
test.afterAll(() => void services.close());
useServer(() => ({ CANTUS_MUSICBRAINZ_URL: `${base}/mb`, CANTUS_COVER_ART_URL: `${base}/art`, CANTUS_LRCLIB_URL: `${base}/lrc` }));

const song = (name: string, seed: number, tags: Record<string, string> = {}) => ({
	name: `${name}.flac`, mimeType: 'audio/flac', buffer: flac(melody(seed, 44100, { seconds: 3 }), 44100, tags)
});
type Files = Parameters<ReturnType<Page['getByLabel']>['setInputFiles']>[0];
const choose = (page: Page, files: Files) => page.getByLabel('Choose files').setInputFiles(files);
const main = (page: Page) => page.locator('main');

async function turnOn(page: Page) {
	await openSettings(page, 'Server');
	await page.getByLabel('Contact address').fill('https://music.example');
	await page.getByRole('button', { name: 'Save address' }).click();
	await expect(page.getByText('Online lookups are on.')).toBeVisible();
}

test('songs without an album stay on their own, on the pages of everyone who made them', async ({ browser }) => {
	test.setTimeout(45_000);
	const page = await newPage(browser);
	await setUp(page);
	await open(page, 'Add music');
	await choose(page, Array.from({ length: 10 }, (_, index) =>
		song(`Song ${index}`, index + 1, { TITLE: index ? `Song ${index}` : 'Song 0 (feat. Braken)', ARTIST: index % 2 ? 'Cleo' : 'Tristam' })
	));
	const form = page.getByRole('form', { name: 'Songs without an album' });
	await expect(form.getByLabel('Song title')).toHaveCount(10);
	await expect(form.getByLabel('Song artists').first()).toHaveValue('Tristam feat. Braken');
	await expect(form.getByText('Uploaded', { exact: true })).toHaveCount(10);
	await expectFits(page);
	await shot(page, 'loose-upload');
	await form.getByRole('button', { name: 'Add to library' }).click();
	await expect(form).toBeHidden();

	await open(page, 'Home');
	await expect(page.getByRole('heading', { name: 'New songs' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Albums' })).toBeHidden();
	await page.getByRole('button', { name: 'More songs' }).click();
	await expect(main(page).getByRole('button', { name: /^More for Song/ })).toHaveCount(10);
	await expectFits(page);
	await shot(page, 'loose-home');

	// The guest has the song too, and there is nobody called "Tristam feat. Braken".
	await page.getByRole('button', { name: 'More for Song 0' }).click();
	const menu = page.getByRole('dialog');
	await expect(menu.getByRole('button', { name: 'Go to album' })).toBeHidden();
	await menu.getByRole('button', { name: 'Go to Braken' }).click();
	await expect(page.getByRole('heading', { name: 'Braken' })).toBeVisible();
	await expect(page.getByText('0 albums · 1 song')).toBeVisible();
	await expect(page.getByText('Tristam feat. Braken')).toBeVisible();
	await main(page).getByRole('button', { name: 'Play', exact: true }).click();
	await openPlaying(page);
	if (test.info().project.name === 'phone') {
		await expect(main(page).getByRole('link', { name: 'Tristam' })).toBeVisible();
		await expect(main(page).getByText('Tristam feat. Braken').first()).toBeVisible();
		await shot(page, 'loose-playing');
	}

	// It has a year and a cover of its own, and can still join an album.
	await open(page, 'Home');
	await page.getByRole('button', { name: 'More for Song 9' }).click();
	await menu.getByRole('button', { name: 'Edit song' }).click();
	const editor = page.getByRole('dialog', { name: 'Edit song' });
	await editor.getByLabel('Year').fill('2003');
	await editor.getByLabel('Artists').fill('Cleo feat. Dan');
	await editor.getByLabel('Add cover').setInputFiles('static/icon-512.png');
	await expect(editor.getByRole('img', { name: 'Cover' })).toBeVisible();
	await expectFits(page);
	await shot(page, 'loose-edit');
	await editor.getByRole('button', { name: 'Save' }).click();
	await expect(main(page).getByText('Cleo feat. Dan')).toBeVisible();

	await open(page, 'Add music');
	await choose(page, song('Known', 30, { TITLE: 'Known', ARTIST: 'Cleo', ALBUM: 'Together' }));
	await page.getByRole('button', { name: 'Add to library' }).click();
	await expect(page.getByRole('status').getByRole('link', { name: 'Together' })).toBeVisible();
	await open(page, 'Home');
	await page.getByRole('button', { name: 'More for Song 9' }).click();
	await menu.getByRole('button', { name: 'Edit song' }).click();
	await expect(editor.getByLabel('Year')).toHaveValue('2003');
	await editor.getByRole('button', { name: 'Add to an album' }).click();
	const combine = page.getByRole('dialog', { name: 'to an album' });
	await combine.getByRole('searchbox').fill('Together');
	await combine.getByRole('button', { name: 'Search' }).click();
	await combine.getByRole('button', { name: 'Together' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
	await expect(page.getByRole('button', { name: 'More for Song 9' })).toBeHidden();
	await main(page).getByRole('link', { name: 'Together' }).click();
	await expect(page.getByText('2 songs ·')).toBeVisible();

	await open(page, 'Home');
	await page.getByRole('button', { name: 'More for Song 8' }).click();
	await menu.getByRole('button', { name: 'Delete song' }).click();
	await page.getByRole('button', { name: 'Delete song' }).click();
	await expect(page.getByRole('button', { name: 'More for Song 8' })).toBeHidden();
	await open(page, 'Account');
	await page.getByRole('link', { name: 'History and undo' }).click();
	await page.getByRole('button', { name: 'Undo: Deleted song “Song 8”' }).click();
	await open(page, 'Home');
	await expect(page.getByRole('button', { name: 'More for Song 8' })).toBeVisible();
});

test('fills in what files lack, suggests the rest, and finds lyrics', async ({ browser }) => {
	test.setTimeout(45_000);
	const page = await newPage(browser);
	await setUp(page);
	await open(page, 'Add music');
	await choose(page, song('First', 40, { TITLE: 'First', ARTIST: 'Tristam', ALBUM: 'Old' }));
	await page.getByRole('button', { name: 'Add to library' }).click();
	await expect(page.getByRole('status').getByRole('link', { name: 'Old' })).toBeVisible();
	await turnOn(page);

	await open(page, 'Add music');
	const tags = { ARTIST: 'Tristam,', ALBUM: 'Real Tones' };
	await choose(page, [song('1', 1, { ...tags, TITLE: 'My opening', TRACKNUMBER: '1' }), song('02 closing', 2, { ...tags, TRACKNUMBER: '2' })]);
	const form = page.getByRole('form', { name: 'Real Tones' });
	await expect(form.getByText('Filled in from MusicBrainz: year, type, song titles, and cover.')).toBeVisible();
	await expect(form.getByLabel('Year', { exact: true })).toHaveValue('1999');
	await expect(form.getByLabel('Song title').first()).toHaveValue('My opening');
	await expect(form.getByLabel('Song title').nth(1)).toHaveValue('Closing');
	await expectFits(page);
	await shot(page, 'suggestions');

	// The library's own artist comes first.
	await form.getByRole('button', { name: 'Use artists Tristam instead of Tristam,, from your library' }).click();
	await expect(form.getByLabel('Album artists')).toHaveValue('Tristam');
	await form.getByRole('button', { name: 'Undo' }).click();
	await expect(form.getByLabel('Year', { exact: true })).toHaveValue('');
	await expect(form.getByRole('img', { name: 'Cover' })).toBeHidden();
	await form.getByLabel('Year', { exact: true }).fill('1998');
	await form.getByRole('button', { name: 'Use title Opening for My opening, from MusicBrainz' }).click();
	await expect(form.getByLabel('Song title').first()).toHaveValue('Opening');
	await expect(form.getByLabel('Year', { exact: true })).toHaveValue('1998');
	await form.getByRole('button', { name: 'Use all details' }).click();
	await expect(form.getByLabel('Year', { exact: true })).toHaveValue('1999');
	await showDetails(page);
	await expect(form.getByLabel('Song artists').first()).toHaveValue('Tristam feat. Braken');
	await form.getByRole('button', { name: 'Add to library' }).click();
	await page.getByRole('status').getByRole('link', { name: 'Real Tones' }).click();
	await expect(page.getByText('Tristam feat. Braken')).toBeVisible();

	// Nobody asked for these.
	const lyrics = page.getByRole('dialog', { name: 'Lyrics of Opening' });
	await expect(async () => {
		await press(page, 'Edit');
		await showDetails(page);
		await page.getByRole('button', { name: 'Lyrics of Opening' }).click();
		const text = lyrics.getByLabel('Lyrics', { exact: true });
		const found = await expect(text).toHaveValue('[00:00.00]Found by itself', { timeout: 1500 }).then(() => true, () => false);
		await lyrics.getByRole('button', { name: 'Cancel' }).click();
		await page.getByRole('link', { name: 'Cancel' }).click();
		expect(found).toBe(true);
	}).toPass({ timeout: 15_000 });
});

test('songs from the same album can join there', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await turnOn(page);
	await open(page, 'Add music');
	await choose(page, ['Closing', 'Opening'].map((title, index) => song(title, index + 1, { TITLE: title, ARTIST: 'Tristam' })));
	const join = page.getByRole('button', { name: 'Put it on that album' });
	await expect(join).toHaveCount(2);
	await expectFits(page);
	await shot(page, 'loose-suggestions');
	await join.first().click();
	await join.click();
	const form = page.getByRole('form', { name: 'Real Tones' });
	await expect(form.getByLabel('Song title')).toHaveCount(2);
	await expect(form.getByLabel('Song title').first()).toHaveValue('Opening');
	await expect(form.getByLabel('Year', { exact: true })).toHaveValue('1999');
	await expect(page.getByRole('form', { name: 'Songs without an album' })).toBeHidden();
});

test('an administrator can look up lyrics for the whole library', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await open(page, 'Add music');
	await choose(page, song('Opening', 1, { TITLE: 'Opening', ARTIST: 'Tristam' }));
	await page.getByRole('button', { name: 'Add to library' }).click();
	await expect(page.getByText('Added “Opening”.')).toBeVisible();
	await turnOn(page);
	await page.getByRole('button', { name: 'Find lyrics for the whole library' }).click();
	await expect(page.getByText('Looked up 1 song. 1 got lyrics.')).toBeVisible({ timeout: 15_000 });
	await expectFits(page);
	await open(page, 'Account');
	await page.getByRole('link', { name: 'History and undo' }).click();
	await expect(page.getByRole('button', { name: 'Undo: Added lyrics to songs without any' })).toBeVisible();
});
