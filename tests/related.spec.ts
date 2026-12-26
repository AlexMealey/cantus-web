import { expect, test, type Page } from '@playwright/test';
import { flac, melody } from './flac';
import { expectFits, newPage, openQueue, open, setUp, shot, useServer } from './server';

useServer();

const song = (title: string, seed: number, artist: string, genre: string, seconds = 14) => {
	const tags = { TITLE: title, ARTIST: artist, ALBUM: `${title} EP`, GENRE: genre };
	return { name: `${title}.flac`, mimeType: 'audio/flac', buffer: flac(melody(seed, 44100, { seconds }), 44100, tags) };
};

async function addSongs(page: Page, songs: ReturnType<typeof song>[]) {
	await open(page, 'Add music');
	await page.getByLabel('Choose files').setInputFiles(songs);
	for (let left = songs.length; left; left--) {
		await page.getByRole('button', { name: 'Add to library' }).first().click();
		await expect(page.getByRole('button', { name: 'Add to library' })).toHaveCount(left - 1);
	}
}

test('suggests songs for a playlist and plays on with related ones', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await addSongs(page, [
		song('Dusk', 1, 'Ana', 'Shoegaze', 3), song('Haze', 2, 'Ben', 'Shoegaze'), song('Blur', 3, 'Cleo', 'Shoegaze'), song('Polka', 4, 'Dora', 'Polka')
	]);
	await open(page, 'Playlists');
	await page.getByLabel('Name').fill('Evening');
	await page.getByRole('button', { name: 'Create' }).click();
	await page.getByRole('main').getByRole('link', { name: 'Evening' }).or(page.getByRole('heading', { name: 'Evening', level: 1 })).first().click();
	await page.getByRole('button', { name: 'Add more' }).click();
	const panel = page.getByRole('dialog', { name: 'Add more songs' });
	await expect(panel.getByText('Add a first song')).toBeVisible();
	await panel.getByRole('searchbox', { name: 'Search for songs' }).fill('dusk');
	await panel.getByRole('button', { name: 'Add Dusk' }).click();
	await expect(panel.getByRole('button', { name: 'Dusk is on the playlist' })).toBeDisabled();
	await panel.getByRole('searchbox', { name: 'Search for songs' }).fill('');

	// Suggestions share the genre.
	const suggestions = panel.getByRole('list', { name: 'Suggestions' }).getByRole('listitem');
	await panel.getByRole('button', { name: 'Shoegaze' }).click();
	await expect(suggestions).toHaveCount(2);
	await expect(suggestions.filter({ hasText: 'Polka' })).toHaveCount(0);
	await panel.getByRole('button', { name: 'Preview Haze' }).click();
	await expect(panel.getByRole('button', { name: 'Stop Haze' })).toBeVisible();
	await shot(page, 'add-more');
	await expectFits(page);
	await panel.getByRole('button', { name: 'Stop Haze' }).click();
	await panel.getByRole('button', { name: 'Add Haze' }).click();
	await expect(suggestions).toHaveCount(1);
	await panel.getByRole('button', { name: 'Close' }).click();
	await expect(page.getByText('2 songs')).toBeVisible();

	// Autoplay is off at first. Turned on, the queue goes on by itself.
	await page.getByRole('button', { name: 'Dusk' }).first().click();
	await page.getByRole('link', { name: 'Now playing: Dusk' }).click();
	await openQueue(page);
	const queue = page.locator('main ol .title');
	await expect(queue).toHaveText(['Dusk', 'Haze']);
	await page.getByRole('switch', { name: 'Autoplay' }).check();
	await expect(queue).toHaveText(['Dusk', 'Haze', 'Blur', 'Polka']);
	await shot(page, 'autoplay');
	await page.getByRole('switch', { name: 'Autoplay' }).uncheck();

	// A radio starts with its song and continues without autoplay.
	await page.getByRole('button', { name: 'More for Blur' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Song radio' }).click();
	await expect(page.getByText('Radio from “Blur”')).toBeVisible();
	await expect(queue).toHaveCount(4);
	expect((await queue.allTextContents())[0]).toBe('Blur');
	expect((await queue.allTextContents())[3]).toBe('Polka');
});
