import { expect, test, type Page } from '@playwright/test';
import { api, app, expectFits, newPage, open, PASSWORD, setUp, shot, useServer } from './server';

useServer();

/** Publishes three short songs with the page's own sign-in. */
async function addAlbum(page: Page) {
	await open(page, 'Add music');
	const files = ['tone.flac', 'tone.mp3', 'tone.m4a'].map((name) => `../cantus-server/tests/fixtures/${name}`);
	await page.getByLabel('Choose files').setInputFiles(files);
	for (const [index, title] of ['Déjà Vu', 'Low Tide', 'Night Bus'].entries()) {
		await page.getByLabel('Song title').nth(index).fill(title);
	}
	await page.getByLabel('Add cover').setInputFiles('static/icon-512.png');
	await page.getByRole('button', { name: 'Add to library' }).click();
	await page.getByRole('status').getByRole('link', { name: 'Tones' }).click();
	await expect(page.getByRole('button', { name: 'Night Bus' }).first()).toBeVisible();
}

const accent = (page: Page) => page.evaluate(() => document.documentElement.style.getPropertyValue('--accent'));
const titles = (page: Page) => page.locator('main ol .title').allTextContents();
const choose = async (page: Page, song: string, action: string) => {
	await page.getByRole('button', { name: `More for ${song}` }).click();
	await page.getByRole('dialog').getByRole('button', { name: action, exact: true }).click();
};

test('controls the queue, shuffle, loop and volume', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await addAlbum(page);
	const player = page.getByRole('region', { name: 'Player' });

	// Looping one song: it is still the same one after its two seconds.
	await page.getByRole('button', { name: 'Low Tide' }).first().click();
	await page.getByRole('link', { name: 'Now playing: Low Tide' }).click();
	await player.getByRole('button', { name: 'Loop: off' }).click();
	await player.getByRole('button', { name: 'Loop: all songs' }).click();
	await expect(player.getByRole('button', { name: 'Loop: this song' })).toBeVisible();
	await page.waitForTimeout(2500);
	await expect(player.getByRole('heading', { name: 'Low Tide' })).toBeVisible();
	await expect(player.getByRole('button', { name: 'Pause' })).toBeVisible();
	await player.getByRole('button', { name: 'Pause' }).click();

	// The queue
	expect(await titles(page)).toEqual(['Déjà Vu', 'Low Tide', 'Night Bus']);
	await choose(page, 'Night Bus', 'Move to top');
	expect(await titles(page)).toEqual(['Night Bus', 'Déjà Vu', 'Low Tide']);
	await choose(page, 'Déjà Vu', 'Remove from queue');
	await choose(page, 'Night Bus', 'Play next');
	await expect(page.getByText('Playing next')).toBeVisible();
	expect(await titles(page)).toEqual(['Night Bus', 'Low Tide', 'Night Bus']);
	await expect(page.locator('[aria-current=true]')).toHaveCount(1);
	const shuffle = player.getByRole('button', { name: 'Shuffle' });
	await shuffle.click();
	await expect(shuffle).toHaveAttribute('aria-pressed', 'true');
	expect((await titles(page))[0]).toBe('Low Tide');
	await shot(page, 'playing');
	await expectFits(page);
	await shuffle.click();
	expect(await titles(page)).toEqual(['Night Bus', 'Low Tide', 'Night Bus']);

	const volume = page.getByRole('slider', { name: 'Volume' });
	if (test.info().project.name === 'phone') {
		await expect(volume).toBeHidden();
	} else {
		await volume.fill('0.5');
		await page.getByRole('button', { name: 'Mute' }).click();
		await expect(volume).toHaveValue('0');
		await page.getByRole('button', { name: 'Mute' }).click();
		await expect(volume).toHaveValue('0.5');
	}

	// Remembered on this device.
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Nothing is playing' })).toBeVisible();
	const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cantus.player')!));
	expect(saved).toMatchObject({ loop: 'one', shuffle: false });
});

test('finds music, and colours the app from the cover', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await addAlbum(page);
	await open(page, 'Search');
	await expect(page.getByRole('link', { name: 'Test Artist' })).toBeVisible();
	await page.getByRole('searchbox').fill('deja');
	await expect(page.getByRole('heading', { name: 'Songs' })).toBeVisible();
	expect(await titles(page)).toEqual(['Déjà Vu']);
	await page.getByRole('searchbox').fill('zebra');
	await expect(page.getByText('Nothing found for “zebra”.')).toBeVisible();
	await page.getByRole('searchbox').fill('test');
	await expect(page.locator('main ol .title')).toHaveCount(3);
	await expect(page).toHaveURL(/q=test$/);
	await expect(page.getByRole('searchbox')).toBeFocused(); // Typing can go on.
	await expectFits(page);
	await shot(page, 'search');
	await page.getByRole('link', { name: 'Test Artist 3 songs' }).click();
	await expect(page.getByRole('heading', { name: 'Test Artist' })).toBeVisible();
	await expect(page.locator('main ol .title')).toHaveCount(3);
	await shot(page, 'artist');
	await page.goBack();
	await expect(page.getByRole('searchbox')).toHaveValue('test');
	await expect(page.locator('main ol .title')).toHaveCount(3);

	await open(page, 'Settings');
	await page.getByLabel('My colour', { exact: true }).fill('#3050ff');
	const mine = await accent(page);
	expect(mine).not.toBe('#c8dc55');
	await expectFits(page);
	await page.getByLabel('Accent colour comes from').selectOption('artwork');
	expect(await accent(page)).toBe(mine);
	await open(page, 'Home');
	await page.locator('main').getByRole('link', { name: 'Tones' }).click();
	await page.getByRole('button', { name: 'Déjà Vu' }).first().click();
	// The cover is lime.
	await expect.poll(() => accent(page)).toMatch(/^#c[0-9a-f]d[0-9a-f]5[0-9a-f]$/);
});

test('shares a playlist for listening, then for editing', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	const token = await page.evaluate(
		() =>
			new Promise<string>((resolve) => {
				const request = indexedDB.open('cantus');
				request.onsuccess = () => {
					const all = request.result.transaction('sessions').objectStore('sessions').getAll();
					all.onsuccess = () => resolve(all.result[0].access);
				};
			})
	);
	const invite = await page.request.post(`${api}/api/v1/invites`, {
		headers: { Authorization: `Bearer ${token}` },
		data: { role: 'listener', expires_in_days: 7 }
	});
	const accept = { token: (await invite.json()).token, username: 'ana', password: PASSWORD, device_name: 'Test' };
	expect((await page.request.post(`${api}/api/v1/links/accept`, { data: accept })).ok()).toBe(true);

	await addAlbum(page);
	await choose(page, 'Low Tide', 'Add to playlist…');
	await page.getByLabel('New playlist name').fill('Road trip');
	await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click();
	await expect(page.getByText('Added to Road trip')).toBeVisible();
	await page.getByRole('button', { name: 'More', exact: true }).click();
	await page.getByRole('button', { name: 'Add to playlist…' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Road trip' }).click();
	await expect(page.getByRole('dialog')).toBeHidden();
	await open(page, 'Playlists');
	await expectFits(page);
	await shot(page, 'playlists');
	await page.getByRole('link', { name: 'Road trip' }).click();
	await expect(page.locator('main ol .title')).toHaveCount(3);
	expect(await titles(page)).toEqual(['Low Tide', 'Déjà Vu', 'Night Bus']);
	await choose(page, 'Night Bus', 'Move up');
	expect(await titles(page)).toEqual(['Low Tide', 'Night Bus', 'Déjà Vu']);

	await page.getByRole('button', { name: 'Edit' }).click();
	await page.getByLabel('Give it a colour').check();
	await page.getByLabel('Colour', { exact: true }).fill('#ff9900');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('dialog')).toBeHidden();
	await page.getByRole('button', { name: 'Share' }).click();
	const access = page.getByRole('combobox', { name: 'ana' });
	await access.selectOption('view');
	await expect(page.getByText('Shared with ana')).toBeVisible();
	await shot(page, 'share');

	const ana = await newPage(browser);
	await ana.goto(app);
	await ana.getByLabel('Server address').fill(api);
	await ana.getByRole('button', { name: 'Connect' }).click();
	await ana.getByLabel('Username').fill('ana');
	await ana.getByLabel('Password', { exact: true }).fill(PASSWORD);
	await ana.getByRole('button', { name: 'Sign in' }).click();
	await open(ana, 'Playlists');
	await ana.getByRole('link', { name: 'Road trip' }).click();
	await expect(ana.getByText('By root')).toBeVisible();
	await ana.getByRole('button', { name: 'More for Low Tide' }).click();
	await expect(ana.getByRole('dialog').getByRole('button', { name: 'Play next' })).toBeVisible();
	await expect(ana.getByRole('dialog').getByRole('button', { name: 'Move down' })).toBeHidden();
	await ana.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
	await expect(ana.getByRole('button', { name: 'Edit' })).toBeHidden();

	await access.selectOption('edit');
	await expect(access).toBeEnabled();
	await ana.reload();
	await choose(ana, 'Low Tide', 'Remove from this playlist');
	await expect(ana.locator('main ol .title')).toHaveCount(2);
	await expect(ana.getByText('2 songs')).toBeVisible();
	await shot(ana, 'playlist');

	// The playlist's colour, for someone who asked for it.
	await open(ana, 'Settings');
	await ana.getByLabel('Accent colour comes from').selectOption('playlist');
	await open(ana, 'Playlists');
	await ana.getByRole('link', { name: 'Road trip' }).click();
	await ana.getByRole('button', { name: 'Play', exact: true }).first().click();
	await expect.poll(() => accent(ana)).toBe('#ff9900');
	await ana.getByRole('button', { name: 'Leave' }).click();
	await expect(ana.getByText('You have no playlists yet.', { exact: false })).toBeVisible();
});
