import { expect, test, type Page } from '@playwright/test';
import { flac, melody } from './flac';
import { watchAudio } from './people';
import { makeAlbum, newPage, open, setUp, useServer } from './server';

useServer();

type Players = { players: HTMLAudioElement[] };
const position = (page: Page) => page.evaluate(() => (window as never as Players).players[0].currentTime);
/** The browser reports a real error, like after a lost connection. */
const interrupt = (page: Page) =>
	page.evaluate(() => {
		const [audio] = (window as never as Players).players;
		audio.src = audio.src.replace(/token=.*/, 'token=expired');
	});

test('goes on after every interruption, but gives up on a song that stays broken', async ({ browser }) => {
	test.setTimeout(60_000);
	const page = await newPage(browser);
	await watchAudio(page);
	await setUp(page);
	await open(page, 'Add music');
	const song = flac(melody(1, 44100, { seconds: 40 }), 44100);
	await page.getByLabel('Choose files').setInputFiles({ name: 'one.flac', mimeType: 'audio/flac', buffer: song });
	await makeAlbum(page, 'Evening', 'Ana');
	await page.getByLabel('Song title').fill('One');
	await page.getByRole('button', { name: 'Add to library' }).click();
	await page.getByRole('status').getByRole('link', { name: 'Evening' }).click();
	await page.getByRole('button', { name: 'One' }).first().click();
	await expect.poll(() => position(page)).toBeGreaterThan(0.5);

	const failed = page.getByText('This song could not be played.');
	for (let n = 0; n < 2; n++) {
		await interrupt(page);
		await expect.poll(() => position(page), { timeout: 12_000 }).toBeGreaterThan(6);
		await expect(failed).toHaveCount(0);
	}

	let requests = 0;
	await page.route('**/media/audio/**', (route) => (requests++, route.fulfill({ status: 404 })));
	await interrupt(page);
	await expect(failed.first()).toBeAttached();
	expect(requests).toBeLessThan(5);
});
