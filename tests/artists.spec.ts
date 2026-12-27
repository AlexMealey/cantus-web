import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { flac, melody } from './flac';
import { expectFits, newPage, open, openSettings, setUp, shot, useServer } from './server';

// Stands in for MusicBrainz, which knows the artists only by the song.
let services: Server;
let base: string;
test.beforeAll(async () => {
	services = createServer((request, response) => {
		const known = request.url!.includes('/recording/');
		const credit = [{ name: 'Feint', joinphrase: ' & ' }, { name: 'Laura Brehm', joinphrase: '' }];
		response.end(JSON.stringify(known ? { recordings: [{ title: 'Words', score: 100, 'artist-credit': credit }] } : { releases: [] }));
	});
	await new Promise<void>((resolve) => services.listen(0, '127.0.0.1', resolve));
	base = `http://127.0.0.1:${(services.address() as AddressInfo).port}`;
});
test.afterAll(() => void services.close());
useServer(() => ({ CANTUS_MUSICBRAINZ_URL: `${base}/mb`, CANTUS_LRCLIB_URL: `${base}/lrc` }));

test('joint artist names are fixed in the background and can be undone', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	const tags = { TITLE: 'Words', ARTIST: 'Feint & Laura Brehm', ALBUM: 'Words EP' };
	await open(page, 'Add music');
	await page.getByLabel('Choose files').setInputFiles([{ name: 'Words.flac', mimeType: 'audio/flac', buffer: flac(melody(1, 44100, {}), 44100, tags) }]);
	await page.getByRole('form', { name: 'Words EP' }).getByRole('button', { name: 'Add to library' }).click();
	await expect(page.getByRole('status').getByRole('link', { name: 'Words EP' })).toBeVisible();

	// Without a contact address, it says why nothing happens.
	await open(page, 'Search');
	const main = page.locator('main');
	const artist = (name: string) => main.getByRole('link', { name: `${name} 1 song`, exact: true });
	const fix = main.getByRole('button', { name: 'Fix artist names' });
	await expect(artist('Feint & Laura Brehm')).toBeVisible();
	await fix.click();
	await expect(main.getByRole('alert').filter({ hasText: /\w/ })).toBeVisible();
	await openSettings(page, 'Server');
	await page.getByLabel('Contact address').fill('https://music.example');
	await page.getByRole('button', { name: 'Save address' }).click();
	await expect(page.getByText('Online lookups are on.')).toBeVisible();

	await open(page, 'Search');
	await expect(fix).toBeVisible();
	await expectFits(page);
	await shot(page, 'fix-artists');
	await fix.click();
	await expect(main.getByText('Looked up 1 name. 1 fixed.')).toBeVisible();
	await expect(artist('Feint')).toBeVisible();
	await expect(artist('Laura Brehm')).toBeVisible();
	await expect(artist('Feint & Laura Brehm')).toBeHidden();
	await shot(page, 'fixed-artists');
	await fix.click();
	await expect(main.getByText('No joint names to look up.')).toBeVisible();

	await main.getByRole('link', { name: 'history' }).click();
	await page.getByRole('button', { name: 'Undo: Split joint artist names' }).click();
	await expect(page.getByText('Nothing to undo.')).toBeVisible();
	await open(page, 'Search');
	await expect(artist('Feint & Laura Brehm')).toBeVisible();
});
