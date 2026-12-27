import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { flac, melody } from './flac';
import { expectFits, newPage, open, setUp, shot, useServer } from './server';

useServer();

const song = (title: string, seed: number, lyrics = '') => ({
	name: `${title}.flac`, mimeType: 'audio/flac',
	buffer: flac(melody(seed, 44100, { seconds: 40 }), 44100, { TITLE: title, ARTIST: 'Ana', ALBUM: 'Evening', ...(lyrics && { LYRICS: lyrics }) })
});

async function playAlbum(page: Page) {
	await open(page, 'Add music');
	await page.getByLabel('Choose files').setInputFiles([song('Dusk', 1, '[00:00.00]First line\n[00:30.00]Later line'), song('Night', 2)]);
	await page.getByLabel('Add cover').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: readFileSync('static/icon-512.png') });
	await page.getByRole('button', { name: 'Add to library' }).click();
	await page.getByRole('status').getByRole('link', { name: 'Evening' }).click();
	await page.getByRole('button', { name: 'Dusk' }).first().click();
	await page.getByRole('link', { name: 'Now playing: Dusk' }).click();
	await page.getByRole('button', { name: 'Record view' }).click();
}
const moving = (page: Page) =>
	page.locator('.disc').evaluate((disc) => disc.getAnimations().some((spin) => spin.playState === 'running' && spin.playbackRate > 0.3));

test('plays a record on the whole screen, as someone likes it, behind a PIN', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await playAlbum(page);
	await expect(page).toHaveURL(/\/record$/);
	await expect(page.getByRole('heading', { name: 'Dusk' })).toBeVisible();
	await expect(page.getByRole('navigation')).toBeHidden();
	await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
	const deck = page.locator('[data-needle]');
	await expect(deck).toHaveAttribute('data-needle', 'down');
	await expect.poll(() => moving(page)).toBe(true);
	await expectFits(page);

	// The controls go away by themselves, and keys work without them.
	const controls = page.getByRole('group', { name: 'Controls' });
	await expect(controls).toBeHidden();
	await shot(page, 'record');
	await page.keyboard.press(' ');
	await expect(controls).toBeVisible();
	await expect(deck).toHaveAttribute('data-needle', 'up');
	await expect.poll(() => moving(page)).toBe(false);
	await page.keyboard.press('l');
	await expect(page.getByText('First line')).toBeVisible();
	await controls.getByRole('button', { name: 'Play' }).click();
	await controls.getByRole('button', { name: 'Next' }).click();
	await expect(page.getByRole('heading', { name: 'Night' })).toBeVisible();
	await expect(page.getByText('No lyrics')).toBeVisible();
	await controls.getByRole('button', { name: 'Previous' }).click();
	await expect(page.getByRole('heading', { name: 'Dusk' })).toBeVisible();

	// Every choice changes the picture at once.
	await controls.getByRole('button', { name: 'Customise' }).click();
	const custom = page.getByRole('region', { name: 'Customise' });
	for (const [background, vinyl] of [['Warm lamp', 'My colour'], ['Drifting colours', 'See-through'], ['One colour', 'Colour of the cover']]) {
		await custom.getByLabel('Background', { exact: true }).selectOption(background);
		await custom.getByLabel('Record', { exact: true }).selectOption(vinyl);
		await page.waitForTimeout(300);
		await shot(page, `record-${background.split(' ')[1]}`);
	}
	await custom.getByLabel('Background', { exact: true }).selectOption('Warm lamp');
	for (const name of ['Clock', 'Next song', 'Quiet crackle', 'Flickering light']) await custom.getByRole('switch', { name }).check();
	await expect(page.getByText('Next: Night · Ana')).toBeVisible();
	await custom.getByRole('button', { name: 'Close' }).click();
	await shot(page, 'record-custom');

	// Locked: nothing reacts, not even after a reload.
	await controls.getByRole('button', { name: 'Lock' }).click();
	const dialog = page.getByRole('dialog', { name: 'Lock this screen' });
	await dialog.getByLabel('Choose a PIN').fill('2468');
	await dialog.getByRole('button', { name: 'Lock' }).click();
	await expect(controls).toBeHidden();
	await page.keyboard.press(' ');
	await page.waitForTimeout(300);
	await expect(deck).toHaveAttribute('data-needle', 'down');
	await page.goto(page.url().replace('/record', '/settings'));
	await expect(page).toHaveURL(/\/record$/);
	await expect(controls).toBeHidden();
	await page.mouse.move(50, 60);
	await page.getByRole('button', { name: 'Unlock' }).click();
	const unlock = page.getByRole('dialog', { name: 'Unlock' });
	await unlock.getByLabel('PIN').fill('1111');
	await unlock.getByRole('button', { name: 'Unlock' }).click();
	await expect(unlock.getByText('That is not the PIN.')).toBeVisible();
	await shot(page, 'record-unlock');
	await unlock.getByLabel('PIN').fill('2468');
	await unlock.getByRole('button', { name: 'Unlock' }).click();
	await expect(controls).toBeVisible();
	await expect(page.getByText('Nothing is playing')).toBeVisible();
	await controls.getByRole('button', { name: 'Back' }).click();
	await expect(page.getByRole('heading', { name: 'Hi, root' })).toBeVisible();
});

test('turns as fast as someone likes, or not at all', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await playAlbum(page);
	await expect.poll(() => moving(page)).toBe(true);
	await page.mouse.move(50, 60);
	await page.getByRole('group', { name: 'Controls' }).getByRole('button', { name: 'Customise' }).click();
	const custom = page.getByRole('region', { name: 'Customise' });
	const speed = custom.getByLabel('Speed');
	await expect(speed.getByRole('option')).toHaveText([45, 33, 25, 15, 8, 5, 0].map((turns) => `${turns} turns a minute`));
	const rate = () => page.locator('.disc').evaluate((disc) => disc.getAnimations()[0].playbackRate);
	for (const turns of [45, 5, 0]) {
		await speed.selectOption(`${turns} turns a minute`);
		await expect.poll(rate).toBeCloseTo(turns / 60);
	}
	await expect(page.locator('[data-needle]')).toHaveAttribute('data-needle', 'down');
});

test('stands still for people who prefer less motion', async ({ browser }) => {
	const page = await newPage(browser);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await setUp(page);
	await playAlbum(page);
	await expect(page.locator('[data-needle]')).toHaveAttribute('data-needle', 'down');
	expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
