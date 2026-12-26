import { expect, test, type Page } from '@playwright/test';
import { flac, melody } from './flac';
import { app, expectFits, newPage, open, openPlaying, openSettings, setUp, shot, useServer } from './server';

useServer();

const fixture = (name: string) => `../cantus-server/tests/fixtures/${name}`;
type Files = Parameters<ReturnType<Page['getByLabel']>['setInputFiles']>[0];

async function addAlbum(page: Page, files: Files, title: string, songs: string[]) {
	await open(page, 'Add music');
	await page.getByLabel('Choose files').setInputFiles(files);
	await page.getByLabel('Album title').fill(title);
	await page.getByLabel('Album artists').fill('Ana');
	for (const [index, song] of songs.entries()) await page.getByLabel('Song title').nth(index).fill(song);
	await page.getByLabel('Add cover').setInputFiles('static/icon-512.png');
	await page.getByRole('button', { name: 'Add to library' }).click();
	await page.getByRole('status').getByRole('link', { name: title }).click();
	await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

/** Names and sizes of the songs that are really stored. */
const stored = (page: Page) =>
	page.evaluate(async () => {
		const found: [string, number][] = [];
		const walk = async (folder: FileSystemDirectoryHandle) => {
			for await (const entry of folder.values()) {
				if (entry.kind === 'directory') await walk(entry as FileSystemDirectoryHandle);
				else found.push([entry.name.split('.').pop()!, (await (entry as FileSystemFileHandle).getFile()).size]);
			}
		};
		await walk(await navigator.storage.getDirectory());
		return found.sort();
	});

const goOffline = async (page: Page) => {
	await page.waitForFunction(() => !!navigator.serviceWorker.controller);
	await page.context().setOffline(true);
};

test('plays and browses downloads without a connection', async ({ browser }) => {
	test.setTimeout(40_000);
	const page = await newPage(browser);
	await setUp(page);
	await addAlbum(page, fixture('tone.m4a'), 'Streamed', ['Only Online']);
	await addAlbum(page, [fixture('tone.flac'), fixture('tone.mp3')], 'Saved', ['First', 'Second']);
	await page.getByRole('button', { name: 'More for First' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Lyrics', exact: true }).click();
	await page.getByRole('button', { name: 'Add lyrics' }).click();
	await page.getByRole('textbox', { name: 'Lyrics' }).fill('La la la');
	await page.getByRole('button', { name: 'Save lyrics' }).click();
	await page.getByRole('link', { name: 'Saved' }).click();

	// The connection drops once; the song is fetched again.
	let drops = 1;
	await page.route('**/api/v1/media/audio/**', (route) => (drops-- > 0 ? route.abort() : route.continue()));
	await page.getByRole('button', { name: 'Download', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Downloading 0 of 2' })).toBeVisible();
	await expect.poll(() => drops).toBe(0);
	await page.evaluate(() => dispatchEvent(new Event('online')));
	await expect(page.getByRole('button', { name: 'Downloaded', exact: true })).toBeVisible();
	expect((await stored(page)).map(([kind]) => kind)).toEqual(['flac', 'mp3']);
	await expectFits(page);
	await shot(page, 'download-album');

	await goOffline(page);
	await page.goto(app);
	const main = page.locator('main');
	await expect(main.getByRole('link', { name: 'Saved' })).toBeVisible();
	await expect(main.getByRole('link', { name: 'Streamed' })).toBeHidden();
	await expect(page.getByText('Offline. Only downloads can be played.')).toBeVisible();
	await expect.poll(() => main.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(512);
	await shot(page, 'offline-home');
	await main.getByRole('link', { name: 'Saved' }).click();
	await page.getByRole('button', { name: 'Play', exact: true }).first().click();
	const player = page.getByRole('region', { name: 'Player' });
	await expect(player.getByText('First')).toBeVisible();
	// It moves on by itself, and really plays to the end.
	await expect(player.getByText('Second')).toBeVisible();
	await openPlaying(page);
	await expect(player.getByRole('slider', { name: 'Position' })).not.toHaveValue('0');
	await expect(player.getByRole('alert')).toBeHidden();

	await open(page, 'Search');
	await expect(main.getByRole('link', { name: 'Ana' })).toBeVisible();
	await page.getByRole('searchbox').fill('first');
	await main.getByRole('button', { name: 'More for First' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Lyrics', exact: true }).click();
	await expect(page.getByText('La la la')).toBeVisible();
	await page.goto(`${app}/album/unknown`);
	await expect(page.getByRole('alert')).toContainText('Could not reach the server');

	await page.context().setOffline(false);
	await open(page, 'Home');
	await expect(main.getByRole('link', { name: 'Streamed' })).toBeVisible();
	await expect(page.getByText('Offline. Only')).toBeHidden();
});

test('skips songs that are not downloaded when the connection goes', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await addAlbum(page, ['tone.flac', 'tone.mp3', 'tone.m4a'].map(fixture), 'Mixed', ['One', 'Two', 'Three']);
	for (const song of ['One', 'Three']) {
		await page.getByRole('button', { name: `More for ${song}` }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Download', exact: true }).click();
	}
	await expect(page.getByText('Downloaded', { exact: true })).toHaveCount(2);
	const player = page.getByRole('region', { name: 'Player' });
	await page.getByRole('button', { name: 'One' }).first().click();
	await expect(player.getByText('One')).toBeVisible();
	await goOffline(page);
	await expect(player.getByText('Three')).toBeVisible();
	await page.getByRole('button', { name: 'Two' }).first().click();
	await expect(player.getByRole('alert')).toHaveText('You are offline, and this song is not downloaded.');
});

test('makes smaller files, keeps playlists up to date and cleans up', async ({ browser }) => {
	test.setTimeout(40_000);
	const page = await newPage(browser);
	await setUp(page);
	const song = { name: 'a.flac', mimeType: 'audio/flac', buffer: flac(melody(1, 44100), 44100) };
	await addAlbum(page, song, 'Big', ['Large']);
	await page.goto(`${app}/downloads`);
	await expect(page.getByText('Nothing is downloaded yet.')).toBeVisible();
	await page.getByLabel('Quality of new downloads').selectOption('opus');

	await open(page, 'Playlists');
	await page.getByLabel('New playlist name').fill('Trip');
	await page.getByRole('button', { name: 'Create' }).click();
	await expect(page.getByRole('heading', { name: 'Trip' })).toBeVisible();
	const add = async (album: string, title: string) => {
		await open(page, 'Home');
		await page.locator('main').getByRole('link', { name: album }).click();
		await page.getByRole('button', { name: `More for ${title}` }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Add to playlist…' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Trip' }).click();
		await expect(page.getByText('Added to Trip')).toBeVisible();
		await open(page, 'Playlists');
		await page.locator('main').getByRole('link', { name: 'Trip' }).click();
		await expect(page.getByRole('button', { name: `More for ${title}` })).toBeVisible();
	};
	await add('Big', 'Large');
	await page.getByRole('button', { name: 'Download', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Downloaded', exact: true })).toBeVisible();
	const [[kind, size]] = await stored(page);
	expect(kind).toBe('opus');
	expect(size).toBeGreaterThan(50_000);
	expect(size).toBeLessThan(song.buffer.length / 3);

	// A song added later follows by itself.
	await addAlbum(page, fixture('tone.mp3'), 'Small', ['Little']);
	await add('Small', 'Little');
	await expect(page.getByRole('button', { name: 'Downloaded', exact: true })).toBeVisible();
	expect((await stored(page)).map(([kind]) => kind)).toEqual(['mp3', 'opus']);

	// The converted file plays, and its length and position are right.
	await goOffline(page);
	await page.getByRole('button', { name: 'Large' }).first().click();
	await openPlaying(page);
	const position = page.getByRole('slider', { name: 'Position' });
	await expect(position).toHaveAttribute('max', '14');
	await position.fill('11');
	await expect.poll(async () => Number(await position.inputValue())).toBeGreaterThan(11);
	await expect(page.getByRole('region', { name: 'Player' }).getByText('Little')).toBeVisible();
	await page.context().setOffline(false);

	await page.goto(`${app}/downloads`);
	await expect(page.getByText('Playlist · 2 of 2 songs')).toBeVisible();
	await expectFits(page);
	await shot(page, 'downloads');
	await page.getByLabel('Quality of Trip').selectOption('original');
	await expect.poll(async () => (await stored(page)).map(([kind]) => kind)).toEqual(['flac', 'mp3']);

	await openSettings(page, 'Account');
	await shot(page, 'settings-downloads');
	await page.getByRole('button', { name: 'Sign out of this device' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Sign out' }).click();
	await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
	expect(await stored(page)).toEqual([]);
});

test('offers to install the app once', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	const offer = () =>
		page.evaluate(() => {
			const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
				prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'dismissed' })
			});
			dispatchEvent(event);
		});
	await offer();
	await shot(page, 'install');
	await page.getByRole('button', { name: 'Not now' }).click();
	await expect(page.getByText('Install Cantus to open it')).toBeHidden();
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Hi, root' })).toBeVisible();
	await offer();
	await expect(page.getByText('Install Cantus to open it')).toBeHidden();
	await open(page, 'Settings');
	await page.getByRole('button', { name: 'Install' }).click();
	await expect(page.getByRole('button', { name: 'Install' })).toBeHidden();
});
