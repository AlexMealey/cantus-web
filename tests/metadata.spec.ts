import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { flac, melody } from './flac';
import { expectFits, newPage, open, openServerSettings, press, setUp, shot, showDetails, turnOnLookups, useServer } from './server';

// Stands in for MusicBrainz, the Cover Art Archive and LRCLIB.
const mbid = 'e32a3f0b-1c19-3170-bb1c-650893774744';
const by = (...names: string[]) => names.map((name) => ({ name, joinphrase: '' }));
const group = { id: 'group', 'primary-type': 'EP', 'first-release-date': '1999-05-01' };
const replies: Record<string, unknown> = {
	'/mb/release/': {
		releases: [{ id: mbid, title: 'Real Tones', score: 100, 'artist-credit': by('The Testers'), 'release-group': group,
			date: '2001', country: 'DE', 'track-count': 2, media: [{ format: 'CD' }] }]
	},
	[`/mb/release/${mbid}`]: {
		id: mbid, title: 'Real Tones', 'artist-credit': by('The Testers'), 'release-group': group, date: '2001',
		media: [{ position: 1, tracks: [
			{ position: 1, title: 'Opening', length: 2000, 'artist-credit': by('The Testers') },
			{ position: 2, title: 'Closing', length: 2000, 'artist-credit': by('The Testers', 'Guest') }
		] }]
	},
	'/lrc/search': [
		{ trackName: 'Opening', artistName: 'The Testers', albumName: 'Real Tones', duration: 2, syncedLyrics: '[00:00.00]First line\n[00:01.00]Second line' }
	]
};
let services: Server;
let base: string;
test.beforeAll(async () => {
	services = createServer((request, response) => {
		const path = new URL(request.url!, 'http://x').pathname;
		if (path === `/art/release/${mbid}/front-500`) return void response.end(readFileSync('static/icon-512.png'));
		if (!(path in replies)) response.statusCode = 404;
		response.end(JSON.stringify(replies[path] ?? {}));
	});
	await new Promise<void>((resolve) => services.listen(0, '127.0.0.1', resolve));
	base = `http://127.0.0.1:${(services.address() as AddressInfo).port}`;
});
test.afterAll(() => void services.close());

useServer(() => ({ CANTUS_MUSICBRAINZ_URL: `${base}/mb`, CANTUS_COVER_ART_URL: `${base}/art`, CANTUS_LRCLIB_URL: `${base}/lrc` }));

const fixture = (name: string) => `../cantus-server/tests/fixtures/${name}`;
type Files = Parameters<ReturnType<Page['getByLabel']>['setInputFiles']>[0];
const choose = (page: Page, files: Files) => page.getByLabel('Choose files').setInputFiles(files);
const song = (name: string, seed: number, rate: 44100 | 48000 = 44100, options = {}) => ({
	name: `${name}.flac`, mimeType: 'audio/flac', buffer: flac(melody(seed, rate, options), rate)
});

test('fills in an album from MusicBrainz, follows its lyrics and undoes an edit', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await openServerSettings(page);
	await expect(page.getByText('The first backup is still to come.')).toBeVisible();
	await page.getByLabel('Contact address').fill('nobody');
	await page.getByRole('switch', { name: 'Look up music online' }).click();
	await expect(page.getByText('Enter an email address or a web address.')).toBeVisible();
	await expect(page.getByRole('switch', { name: 'Look up music online' })).not.toBeChecked();
	await turnOnLookups(page);
	// Off keeps the address.
	const lookups = page.getByRole('switch', { name: 'Look up music online' });
	await lookups.click();
	await expect(page.getByText('Online lookups are off.')).toBeVisible();
	await page.reload();
	await expect(page.getByLabel('Contact address')).toHaveValue('https://music.example');
	await expect(lookups).not.toBeChecked();
	await lookups.click();
	await expect(page.getByText('Online lookups are on.')).toBeVisible();
	await expectFits(page);
	await shot(page, 'settings');

	await open(page, 'Add music');
	const file = (name: string, buffer: Buffer) => ({ name, mimeType: '', buffer });
	await choose(page, [
		...['tone.flac', 'tone.mp3'].map((name) => file(name, readFileSync(fixture(name)))),
		file('tone.lrc', Buffer.from('[00:00.50]From a file'))
	]);
	const form = page.getByRole('form', { name: 'Tones' });
	await expect(form.getByText('Uploaded · With lyrics')).toHaveCount(2);
	await expect(page.getByText('left out')).toBeHidden();
	if (test.info().project.name === 'phone') {
		// Narrower than most phones
		const size = page.viewportSize()!;
		await page.setViewportSize({ width: 360, height: size.height });
		const tops = (names: string[]) => Promise.all(names.map(async (name) => (await form.getByRole('button', { name, exact: true }).boundingBox())!.y));
		for (const names of [['Find info on MusicBrainz', 'Find all lyrics', 'Find tags'], ['Add to library', 'Discard']]) {
			expect(new Set(await tops(names)).size, names.join()).toBe(1);
		}
		await expectFits(page);
		// A mistake in a hidden field shows itself.
		await showDetails(page);
		expect(new Set(await tops(['Lyrics of First Tone', 'Tags of First Tone', 'Leave out First Tone'])).size).toBe(1);
		const [title, disc] = await Promise.all(['Song title', 'Disc'].map(async (name) => (await page.getByLabel(name, { exact: true }).first().boundingBox())!));
		expect(disc.y).toBeGreaterThan(title.y);
		expect(title.width).toBeGreaterThan(120);
		await page.getByLabel('Disc', { exact: true }).first().fill('');
		await page.getByRole('button', { name: /^Details of/ }).first().click();
		await expect(page.getByLabel('Disc', { exact: true }).first()).toBeHidden();
		await page.getByRole('button', { name: 'Add to library' }).click();
		await expect(page.getByLabel('Disc', { exact: true }).first()).toBeFocused();
		await page.getByLabel('Disc', { exact: true }).first().fill('1');
		await page.screenshot({ path: `${process.env.SHOTS ?? 'test-results'}/upload-360.png`, fullPage: true });
		await page.setViewportSize(size);
	}
	await page.getByRole('button', { name: 'Find info on MusicBrainz' }).click();
	const dialog = page.getByRole('dialog', { name: 'Find on MusicBrainz' });
	await expect(dialog.getByText('EP · 2001 · DE · CD · 2 songs')).toBeVisible();
	await shot(page, 'musicbrainz');
	await dialog.getByRole('button', { name: 'Real Tones' }).click();
	await expect(page.getByText('Filled in from MusicBrainz.', { exact: false })).toBeVisible();
	await expect(page.getByLabel('Album title')).toHaveValue('Real Tones');
	await expect(page.getByLabel('Year')).toHaveValue('1999');
	await expect(page.getByLabel('Song artists').nth(1)).toHaveValue('The Testers; Guest');
	await expect.poll(() => page.getByRole('img', { name: 'Cover' }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(512);
	await expectFits(page);
	await page.getByRole('button', { name: 'Add to library' }).click();
	await page.getByRole('status').getByRole('link', { name: 'Real Tones' }).click();

	// Edit it, with other lyrics.
	await press(page, 'Edit');
	await showDetails(page);
	await page.getByRole('button', { name: 'Lyrics of Opening' }).click();
	const lyrics = page.getByRole('dialog', { name: 'Lyrics of Opening' });
	await expect(lyrics.getByLabel('Lyrics', { exact: true })).toHaveValue('[00:00.50]From a file');
	await lyrics.getByRole('button', { name: 'Find online' }).click();
	await lyrics.getByRole('button', { name: 'Opening – The Testers' }).click();
	await expect(lyrics.getByText('These have times')).toBeVisible();
	await shot(page, 'lyrics-editor');
	await lyrics.getByRole('button', { name: 'Save lyrics' }).click();
	await expect(lyrics).toBeHidden();
	await page.getByLabel('Album title').fill('Wrong');
	// Renewing the sign-in, which happens every 15 minutes, must not reset the form.
	await page.evaluate(async () => {
		const opening = indexedDB.open('cantus');
		const db = await new Promise<IDBDatabase>((resolve) => (opening.onsuccess = () => resolve(opening.result)));
		const store = db.transaction('sessions', 'readwrite').objectStore('sessions');
		const all = store.getAll();
		await new Promise((resolve) => (all.onsuccess = resolve));
		for (const session of all.result) store.put({ ...session, accessExpiresAt: 0 });
		db.close();
	});
	const renewed = page.waitForResponse('**/auth/refresh');
	await page.getByRole('button', { name: 'Lyrics of Opening' }).click();
	await renewed;
	await lyrics.getByRole('button', { name: 'Cancel' }).click();
	await expect(page.getByLabel('Album title')).toHaveValue('Wrong');
	await page.getByText('Change all songs').click();
	await page.getByLabel('Artists for all songs').fill('Everyone');
	await page.getByRole('button', { name: 'Use for all' }).click();
	await expect(page.getByLabel('Song artists').nth(1)).toHaveValue('Everyone');
	await showDetails(page, 1);
	await page.getByRole('button', { name: 'Leave out Closing' }).click();
	await expectFits(page);
	await shot(page, 'edit-album');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Wrong' })).toBeVisible();
	await expect(page.getByText('1 song ·')).toBeVisible();

	await open(page, 'Account');
	await page.getByRole('link', { name: 'History and undo' }).click();
	await expect(page.locator('main li')).toHaveCount(2);
	await expectFits(page);
	await shot(page, 'history');
	await page.getByRole('button', { name: 'Undo: Edited album “Real Tones”' }).click();
	await expect(page.locator('main li')).toHaveCount(1);

	await open(page, 'Home');
	await page.locator('main').getByRole('link', { name: 'Real Tones' }).click();
	await expect(page.getByRole('button', { name: 'Closing' }).first()).toBeVisible();
	await page.getByRole('button', { name: 'More for Opening' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Lyrics', exact: true }).click();
	const line = page.getByRole('button', { name: 'Second line' });
	await expect(line).toHaveAttribute('aria-current', 'true');
	await shot(page, 'lyrics');
	await expectFits(page);
	// The song has ended by now. Choosing a line goes back to it.
	await page.getByRole('button', { name: 'First line' }).click();
	await expect(page.getByRole('button', { name: 'First line' })).toHaveAttribute('aria-current', 'true');
});

test('finds different files of the same song', async ({ browser }) => {
	test.setTimeout(45_000);
	const page = await newPage(browser);
	await setUp(page);
	await open(page, 'Add music');
	// These files have no tags, so the artist is missing.
	const add = async (file: ReturnType<typeof song>) => {
		await choose(page, file);
		await page.getByLabel('Song artists').fill('Someone');
		await page.getByRole('button', { name: 'Add to library' }).click();
		await expect(page.getByText(`Added “${file.name.slice(0, -5)}”.`)).toBeVisible();
	};
	await add(song('Original', 1));
	await add(song('Another', 2));
	await expect(page.getByText('may already be in the library')).toBeHidden();
	await add(song('Copy', 1, 48000, { volume: 0.5, noise: 0.01 }));
	await expect(page.getByText('It may already be in the library.')).toBeVisible();

	// Added by a device that could not listen.
	await page.route('**/api/v1/releases', (route) => {
		const body = route.request().postDataJSON();
		for (const track of body.tracks) track.fingerprint = null;
		return route.continue({ postData: JSON.stringify(body) });
	});
	await add(song('Unheard', 2, 48000, { noise: 0.01 }));
	await page.getByRole('link', { name: 'Compare them' }).click();
	const pairs = page.getByRole('region', { name: /^Copies of/ });
	await expect(pairs).toHaveCount(1);
	await page.getByRole('button', { name: 'Compare now' }).click();
	await expect(pairs).toHaveCount(2);
	await expect(page.getByRole('button', { name: 'Compare now' })).toBeHidden();

	const pair = pairs.filter({ hasText: 'Original' });
	await pair.getByRole('button', { name: 'Listen' }).first().click();
	await expect(pair.getByRole('button', { name: 'Pause' })).toBeVisible();
	await expectFits(page);
	await shot(page, 'duplicates');
	await pairs.filter({ hasText: 'Unheard' }).getByRole('button', { name: 'They are different' }).click();
	await expect(pairs).toHaveCount(1);
	await pair.getByRole('button', { name: 'Keep this one' }).first().click();
	await expect(page.getByText('There is nothing to decide.')).toBeVisible();
	await open(page, 'Account');
	await page.getByRole('link', { name: 'History and undo' }).click();
	await page.getByRole('button', { name: /^Undo: Combined copies/ }).click();
	await expect(page.getByText('Nothing to undo.')).toBeVisible();
	await open(page, 'Account');
	await page.getByRole('link', { name: 'Duplicates' }).click();
	await expect(pairs).toHaveCount(1);
});

test('renames and combines artists and albums, and empties the trash', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await open(page, 'Add music');
	for (const [name, artist] of [['tone.flac', 'Ana'], ['tone.mp3', 'Anna']]) {
		await choose(page, fixture(name));
		await page.getByLabel('Album title').fill(`By ${artist}`);
		await page.getByLabel('Album artists').fill(artist);
		await showDetails(page);
		await page.getByLabel('Song artists').fill('');
		await page.getByRole('button', { name: 'Add to library' }).click();
		await expect(page.getByRole('status').getByRole('link', { name: `By ${artist}`, exact: true })).toBeVisible();
	}
	const combine = async (other: string, start: () => Promise<void>) => {
		await start();
		const dialog = page.getByRole('dialog');
		await dialog.getByRole('searchbox').fill(other);
		await dialog.getByRole('button', { name: 'Search' }).click();
		await dialog.getByRole('button', { name: other }).click();
		await shot(page, 'combine');
		await dialog.getByRole('button', { name: 'Combine' }).click();
		await expect(dialog).toBeHidden();
	};
	await page.getByRole('link', { name: 'By Ana', exact: true }).click();
	await page.locator('main').getByRole('link', { name: 'Ana', exact: true }).click();
	await combine('Anna', () => page.getByRole('button', { name: 'Combine', exact: true }).click());
	await expect(page.getByText('2 albums · 2 songs')).toBeVisible();
	await page.getByRole('button', { name: 'Rename' }).click();
	await page.getByRole('dialog').getByLabel('Name').fill('Ana B.');
	await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('heading', { name: 'Ana B.' })).toBeVisible();
	await shot(page, 'artist');

	await page.locator('main').getByRole('link', { name: /By Ana(?!n)/ }).first().click();
	await combine('By Anna', () => press(page, 'Combine'));
	await expect(page.getByText('2 songs ·')).toBeVisible();
	await press(page, 'Delete');
	await page.getByRole('button', { name: 'Delete album' }).click();
	await expect(page.getByRole('heading', { name: 'Your music starts here' })).toBeVisible();
	await open(page, 'Account');
	await page.getByRole('link', { name: 'History and undo' }).click();
	await expect(page.locator('main li')).toHaveCount(4);
	await expect(page.getByText('Undo the newer changes to the same music first.').first()).toBeVisible();
	await page.getByRole('button', { name: /^Free space/ }).click();
	await page.getByRole('button', { name: 'Delete for good' }).click();
	await expect(page.locator('main li')).toHaveCount(3);
});
