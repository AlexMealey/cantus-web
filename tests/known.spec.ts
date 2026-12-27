import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { flac, melody } from './flac';
import { expectFits, newPage, open, setUp, shot, useServer } from './server';

// Says that it can make smaller files, which is all that the pages ask for. It makes none.
let folder = '';
function converter() {
	folder ||= mkdtempSync(join(tmpdir(), 'cantus-converter-'));
	const program = join(folder, 'ffmpeg');
	writeFileSync(program, '#!/bin/sh\necho libopus\n');
	chmodSync(program, 0o755);
	return program;
}
useServer(() => ({ CANTUS_FFMPEG: converter() }));
test.afterAll(() => folder && rmSync(folder, { recursive: true, force: true }));

type Song = { title: string; seed: number; number?: number; album?: string; rate?: 44100 | 48000; noise?: number };

/** Files with the same seed sound the same, but are never identical. */
const file = ({ title, seed, number = 1, album = 'Evening', rate = 44100, noise = 0.01 }: Song) => ({
	name: `${title}.flac`,
	mimeType: 'audio/flac',
	buffer: flac(melody(seed, rate, { noise }), rate, { TITLE: title, ARTIST: 'Ana', ALBUM: album, ALBUMARTIST: 'Ana', TRACKNUMBER: String(number) })
});

const choose = (page: Page, songs: Song[]) => page.getByLabel('Choose files').setInputFiles(songs.map(file));
const form = (page: Page, name: string) => page.getByRole('form', { name, exact: true });
const add = (page: Page, name = 'Add to library') => page.getByRole('button', { name, exact: true }).click();

async function start(page: Page) {
	await setUp(page);
	await open(page, 'Add music');
	await choose(page, [{ title: 'One', seed: 1 }, { title: 'Two', seed: 2, number: 2 }]);
	await expect(form(page, 'Evening').getByText('Uploaded', { exact: true })).toHaveCount(2);
	await add(page);
	await expect(page.getByRole('status').getByRole('link', { name: 'Evening' })).toBeVisible();
	const sent: string[] = [];
	page.on('request', (request) => {
		if (request.method() === 'POST' && request.url().endsWith('/api/v1/uploads')) {
			sent.push(atob(request.headers()['upload-metadata'].split(' ')[1]));
		}
	});
	return sent;
}

test('adds only the missing songs to an album that is there', async ({ browser }) => {
	test.setTimeout(45_000);
	const page = await newPage(browser);
	const sent = await start(page);
	await choose(page, [{ title: 'One', seed: 1 }, { title: 'Two', seed: 2, number: 2 }, { title: 'Three', seed: 3, number: 3 }]);
	const album = form(page, 'Evening');
	await expect(album.getByText('Already on this album')).toHaveCount(2);
	await expect(album.getByText('1 song will be added to it.')).toBeVisible();
	await expect(album.getByText('Uploaded', { exact: true })).toHaveCount(1);
	expect(sent).toEqual(['Three.flac']);
	await expectFits(page);
	await album.getByText('1 song will be added').scrollIntoViewIfNeeded();
	await shot(page, 'known-album');
	await add(page, 'Add to album');
	await page.getByRole('status').getByRole('link', { name: 'Evening' }).first().click();
	await expect(page.getByText('3 songs ·')).toBeVisible();

	// Now there is nothing left to add.
	await open(page, 'Add music');
	await choose(page, [{ title: 'Two', seed: 2, number: 2 }, { title: 'Three', seed: 3, number: 3 }]);
	await expect(album.getByText('there is nothing to add')).toBeVisible();
	await expect(page.getByRole('button', { name: /^Add to (album|library)$/ })).toBeHidden();
	await album.getByRole('button', { name: 'Make a separate album' }).click();
	await add(page);
	await open(page, 'Home');
	await expect(page.locator('main').getByRole('link', { name: 'Evening' })).toHaveCount(2);
	expect(sent).toEqual(['Three.flac']);
});

test('makes a single from the song of an album', async ({ browser }) => {
	test.setTimeout(45_000);
	const page = await newPage(browser);
	const sent = await start(page);
	const single = form(page, 'One');
	await choose(page, [{ title: 'One', seed: 1, album: 'One' }]);
	await expect(single.getByText('Already in the library')).toBeVisible();
	await single.getByLabel('Add cover').setInputFiles('static/icon-512.png');
	await add(page);
	await expect(page.getByRole('status').getByRole('link', { name: 'One', exact: true })).toBeVisible();
	expect(sent).toEqual([]);
	await open(page, 'Home');
	await expect(page.locator('main').getByRole('link', { name: 'Evening' })).toHaveCount(1);
	await expect(page.locator('main').getByRole('link', { name: 'One' })).toHaveCount(1);

	// The same name and length do not make it the same song.
	await open(page, 'Add music');
	await choose(page, [{ title: 'Two', seed: 9, album: 'Two' }]);
	const other = form(page, 'Two');
	await expect(other.getByText('Uploaded', { exact: true })).toBeVisible();
	await expect(other.getByText('Already in the library')).toBeHidden();
	await other.getByRole('button', { name: 'Discard' }).click();

	// Someone knows better.
	await choose(page, [{ title: 'Two', seed: 2, album: 'Two' }]);
	await expect(other.getByText('Already in the library')).toBeVisible();
	await other.getByRole('button', { name: 'It is a different song' }).click();
	await expect(other.getByText('Uploaded', { exact: true })).toBeVisible();
	expect(sent).toEqual(['Two.flac', 'Two.flac']);
	await add(page);
	await expect(page.getByText('1 song on it may already be in the library.')).toBeVisible();
});

test('puts a better file behind a song', async ({ browser }) => {
	test.setTimeout(45_000);
	const page = await newPage(browser);
	const sent = await start(page);
	await choose(page, [{ title: 'One', seed: 1, rate: 48000 }]);
	const album = form(page, 'Evening');
	await expect(album.getByText('Better than the library’s FLAC 16/44.1')).toBeVisible();
	await expect(album.getByText('1 song gets a better file.')).toBeVisible();
	await expectFits(page);
	await shot(page, 'known-better');
	await add(page, 'Add to album');
	await page.getByRole('status').getByRole('link', { name: 'Evening' }).first().click();
	await expect(page.getByText('2 songs ·')).toBeVisible();
	expect(sent).toEqual(['One.flac']);
	await open(page, 'Account');
	await page.getByRole('link', { name: 'History and undo' }).click();
	await page.getByRole('button', { name: /^Undo: Put better files on “Evening”/ }).click();
	await expect(page.getByText('Nothing to undo.')).toBeVisible();
});

test('keeps a large and a small copy as one song', async ({ browser }) => {
	test.setTimeout(45_000);
	const page = await newPage(browser);
	await start(page);
	// One that nothing compared by name
	await choose(page, [{ title: 'Uno', seed: 1, album: 'Uno' }]);
	await add(page);
	// As if that one was not lossless
	await page.route('**/api/v1/duplicates', async (route) => {
		const response = await route.fetch();
		const found = await response.json();
		for (const { first, second } of found.pairs) {
			const { audio } = first.title === 'Uno' ? first : second;
			Object.assign(audio, { format: 'opus', bitrate: 160, bit_depth: null });
		}
		await route.fulfill({ response, json: found });
	});
	await page.getByRole('link', { name: 'Compare them' }).click();
	const pair = page.getByRole('region', { name: /^Copies of/ });
	await expect(pair.getByRole('button', { name: 'Keep both sizes' })).toBeVisible();
	await expectFits(page);
	await shot(page, 'both-sizes');
	const merged = page.waitForRequest('**/merge');
	await pair.getByRole('button', { name: 'Keep both sizes' }).click();
	expect((await merged).postDataJSON().keep_small).toBe(true);
	await expect(page.getByText('There is nothing to decide.')).toBeVisible();
	await open(page, 'Home');
	await expect(page.locator('main').getByRole('link', { name: 'Uno' })).toHaveCount(1);
	await open(page, 'Account');
	await page.getByRole('link', { name: 'History and undo' }).click();
	await page.getByRole('button', { name: /^Undo: Combined copies/ }).click();
	await expect(page.getByText('Nothing to undo.')).toBeVisible();
});
