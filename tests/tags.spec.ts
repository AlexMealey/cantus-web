import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { flac, melody } from './flac';
import { expectFits, newPage, open, openSettings, press, setUp, shot, showDetails, useServer } from './server';

// Stands in for MusicBrainz and Last.fm.
let services: Server;
let base: string;
const mbid = 'e32a3f0b-1c19-3170-bb1c-650893774744';
test.beforeAll(async () => {
	services = createServer((request, response) => {
		const url = new URL(request.url!, 'http://x');
		const credit = [{ name: 'Ana', joinphrase: '' }];
		const tags = { toptags: { tag: [{ name: 'melancholy', count: 90 }, { name: 'Ana', count: 80 }] } };
		if (url.pathname.startsWith('/fm/')) return void response.end(JSON.stringify(tags));
		const release = { id: mbid, title: 'Evening', 'artist-credit': credit, 'track-count': 2, genres: [{ name: 'dream pop', count: 3 }] };
		response.end(JSON.stringify(url.pathname.endsWith(mbid) ? release : { releases: [release] }));
	});
	await new Promise<void>((resolve) => services.listen(0, '127.0.0.1', resolve));
	base = `http://127.0.0.1:${(services.address() as AddressInfo).port}`;
});
test.afterAll(() => void services.close());
useServer(() => ({ CANTUS_MUSICBRAINZ_URL: `${base}/mb`, CANTUS_LASTFM_URL: `${base}/fm/2.0/` }));

const song = (title: string, seed: number, album: string, genre?: string) => {
	const tags = { TITLE: title, ARTIST: 'Ana', ALBUM: album, ...(genre && { GENRE: genre }) };
	return { name: `${title}.flac`, mimeType: 'audio/flac', buffer: flac(melody(seed, 44100, {}), 44100, tags) };
};

test('tags come from files, people and online suggestions, and lead to songs', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await openSettings(page, 'Server');
	await page.getByLabel('Contact address').fill('https://music.example');
	await page.getByRole('button', { name: 'Save address' }).click();
	await expect(page.getByText('Online lookups are on.')).toBeVisible();
	await page.getByLabel('Last.fm API key').fill('0123456789abcdef0123456789abcdef');
	await page.getByRole('button', { name: 'Save key' }).click();
	await expect(page.getByText('Last.fm is on.')).toBeVisible();

	await open(page, 'Add music');
	await page.getByLabel('Choose files').setInputFiles([song('Dusk', 1, 'Evening', 'Shoegaze'), song('Night', 2, 'Evening', 'Shoegaze'), song('Plain', 3, 'Untagged')]);
	const form = page.getByRole('form', { name: 'Evening' });
	const all = form.getByRole('group', { name: 'Tags for all songs' });
	await expect(all.getByText('Shoegaze')).toBeVisible();
	await form.getByRole('button', { name: 'Find tags' }).click();
	await expect(all.getByText('Suggested by MusicBrainz and Last.fm')).toBeVisible();
	await expect(all.getByRole('button', { name: 'Add tag Ana' })).toBeHidden();
	await all.getByRole('button', { name: 'Add tag dream pop' }).click();
	await expect(all.getByRole('button', { name: 'Remove tag dream pop' })).toBeVisible();
	await showDetails(page, 1);
	await form.getByRole('button', { name: 'Tags of Night' }).click();
	const own = form.getByRole('group', { name: 'Tags of Night' });
	await own.getByLabel('New tag').fill('late');
	await own.getByLabel('Kind of tag').selectOption('Mood');
	await own.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(all.getByText('late')).toBeHidden();
	await expectFits(page);
	await shot(page, 'tags-upload');
	for (const name of ['Evening', 'Untagged']) {
		await page.getByRole('form', { name }).getByRole('button', { name: 'Add to library' }).click();
		await expect(page.getByRole('status').getByRole('link', { name })).toBeVisible();
	}

	// Home, a tag's page and an album lead to each other.
	await open(page, 'Home');
	const genres = page.getByRole('list', { name: 'Genres and moods' });
	await expect(genres.getByRole('link')).toHaveText(['dream pop', 'Shoegaze', 'late']);
	await shot(page, 'home-tags');
	await genres.getByRole('link', { name: 'late' }).click();
	await expect(page.getByText('Mood · 1 song')).toBeVisible();
	await shot(page, 'tag');
	await page.locator('main').getByRole('link', { name: 'Evening' }).first().click();
	await expect(page.getByRole('list', { name: 'Tags' }).getByRole('link')).toHaveText(['dream pop', 'Shoegaze', 'late']);
	await shot(page, 'album-tags');

	// One song. What is typed but not added counts too.
	await page.getByRole('button', { name: 'More for Dusk' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Edit song' }).click();
	const editor = page.getByRole('dialog', { name: 'Edit song' });
	await editor.getByRole('button', { name: 'Remove tag Shoegaze' }).click();
	await editor.getByRole('button', { name: 'Find tags' }).click();
	await expect(editor.getByRole('button', { name: 'Add tag melancholy' })).toBeVisible();
	await editor.getByLabel('New tag').fill('LATE');
	await shot(page, 'song-editor-tags');
	await editor.getByRole('button', { name: 'Save' }).click();
	await expect(editor).toBeHidden();

	await open(page, 'Search');
	await page.getByRole('searchbox', { name: 'Search' }).fill('late');
	await page.getByRole('list', { name: 'Tags' }).getByRole('link', { name: 'late' }).click();
	await expect(page.getByText('Mood · 2 songs')).toBeVisible();

	// The song without tags
	await openSettings(page, 'Server');
	await page.getByRole('button', { name: 'Find tags for untagged songs' }).click();
	await expect(page.getByText('Looked up 1 album. 0 got new tags.')).toBeVisible();
	await shot(page, 'tag-settings');
	await open(page, 'Home');
	await page.locator('main').getByRole('link', { name: 'Evening' }).click();
	await press(page, 'Edit');
	await page.getByRole('group', { name: 'Tags for all songs' }).getByRole('button', { name: 'Remove tag late' }).click();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('list', { name: 'Tags' }).getByRole('link')).toHaveText(['dream pop', 'Shoegaze']);
});
