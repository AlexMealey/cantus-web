import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { flac, melody } from './flac';
import { expectFits, newPage, open, setUp, shot, useServer } from './server';

useServer();

const LONG = 'A Remarkably Long Title for Such a Short Piece of Music';
const lyrics = '[00:00.00]Streetlights hum in rows\n[00:03.00]The evening folds away\n[00:20.00]And I am still awake, counting every window on the road\n[00:30.00]Later line';
const song = (title: string, seed: number, words = '') => ({
	name: `${title}.flac`, mimeType: 'audio/flac',
	buffer: flac(melody(seed, 44100, { seconds: 60 }), 44100, { TITLE: title, ARTIST: 'Ana', ALBUM: 'Evening', TRACKNUMBER: String(seed), ...(words && { LYRICS: words }) })
});

async function playRecord(page: Page, cover = true) {
	await setUp(page);
	await open(page, 'Add music');
	await page.getByLabel('Choose files').setInputFiles([song('Dusk', 1, lyrics), song(LONG, 2), song('Night', 3)]);
	if (cover) await page.getByLabel('Add cover').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: readFileSync('static/icon-512.png') });
	await page.getByRole('button', { name: 'Add to library' }).click();
	await page.getByRole('status').getByRole('link', { name: 'Evening' }).click();
	await page.getByRole('button', { name: 'Dusk' }).first().click();
	await page.getByRole('link', { name: 'Now playing: Dusk' }).click();
	await page.getByRole('button', { name: 'Record view' }).click();
	await expect(page).toHaveURL(/\/record$/);
	await expect(controls(page)).toBeVisible();
}
const controls = (page: Page) => page.getByRole('group', { name: 'Controls' });
const names = ['Turntable', 'Close-up', 'Lyrics stage', 'Poster'];

test('shows the music as one of four scenes, each with its own details', async ({ browser }) => {
	test.setTimeout(60_000);
	const page = await newPage(browser);
	await playRecord(page);
	await expect(controls(page).getByRole('button', { name: 'Scene: Turntable' })).toBeVisible();

	// The S key and the button go round.
	for (const name of ['Close-up', 'Lyrics stage']) {
		await page.keyboard.press('s');
		await expect(controls(page).getByRole('button', { name: `Scene: ${name}` })).toBeVisible();
		await expect(page.getByRole('status').getByText(`Scene: ${name}`)).toBeAttached();
	}
	await expect(page.getByText('The evening folds away')).toBeVisible();
	await expect(controls(page).getByRole('button', { name: 'Lyrics', exact: true })).toBeHidden();
	await controls(page).getByRole('button', { name: 'Scene: Lyrics stage' }).click();
	await expect(controls(page).getByRole('button', { name: 'Scene: Poster' })).toBeVisible();
	await expect(page.locator('.disc')).toHaveCount(0);
	await page.keyboard.press('s');

	// Pictures lead there too. What one scene shows leaves the others alone.
	await controls(page).getByRole('button', { name: 'Customise' }).click();
	const custom = page.getByRole('region', { name: 'Customise' });
	await shot(page, 'scene-customise');
	await custom.getByRole('radio', { name: 'Poster' }).check();
	await expect(custom.getByLabel('Record', { exact: true })).toBeHidden();
	await custom.getByRole('switch', { name: 'Next song' }).check();
	await custom.getByRole('switch', { name: 'Progress' }).uncheck();
	await expect(page.getByText(/^Next: /)).toBeVisible();
	await custom.getByRole('radio', { name: 'Close-up' }).check();
	await expect(page.getByText(/^Next: /)).toBeHidden();
	await expect(custom.getByRole('switch', { name: 'Progress' })).toBeChecked();
	await page.reload();
	await expect(page.getByText('Nothing is playing')).toBeVisible();
	await expect(controls(page).getByRole('button', { name: 'Scene: Close-up' })).toBeVisible();
	await controls(page).getByRole('button', { name: 'Customise' }).click();
	await custom.getByRole('radio', { name: 'Poster' }).check();
	await expect(custom.getByRole('switch', { name: 'Next song' })).toBeChecked();
	await expect(custom.getByRole('switch', { name: 'Progress' })).not.toBeChecked();
});

test('swaps the record between songs, and skips to the newest', async ({ browser }) => {
	test.setTimeout(60_000);
	const page = await newPage(browser);
	await playRecord(page);
	const deck = page.locator('[data-needle]');
	for (const name of ['Turntable', 'Close-up']) {
		await expect(controls(page).getByRole('button', { name: `Scene: ${name}` })).toBeAttached();
		await expect(deck).toHaveAttribute('data-needle', 'down');
		// Each step lasts less than a second, so the page itself notes them.
		await page.evaluate(() => {
			const seen: string[] = ((window as never as { seen: string[] }).seen = []);
			const it = document.querySelector('.record')!;
			const needle = document.querySelector<HTMLElement>('[data-needle]')!;
			new MutationObserver(() => seen.push(`${it.classList[1]} ${needle.dataset.needle}`)).observe(it, { attributes: true, attributeFilter: ['class'] });
		});
		await page.keyboard.press('n');
		// The music does not wait.
		await expect(page.getByRole('heading', { name: LONG })).toBeVisible();
		await expect(deck).toHaveAttribute('data-needle', 'up');
		await expect(deck).toHaveAttribute('data-needle', 'down');
		expect(await page.evaluate(() => (window as never as { seen: string[] }).seen)).toEqual(['leaving up', 'arriving up', 'still down']);

		for (const key of ['n', 'p', 'p']) await page.keyboard.press(key);
		await expect(page.getByRole('heading', { name: 'Dusk' })).toBeVisible();
		await expect(deck).toHaveAttribute('data-needle', 'down');
		await expect(page.locator('.disc')).toHaveCount(1);
		await page.keyboard.press('s');
	}
	// However fast someone presses, nothing breaks.
	for (const key of 'ssnsspsnssspnnssnssp'.repeat(2)) await page.keyboard.press(key);
	await expect(page.getByRole('button', { name: /^Scene: / })).toBeAttached();
	await expect(page.getByText('Internal Error')).toBeHidden();
});

test('every scene fits every screen', async ({ browser }) => {
	test.setTimeout(90_000);
	const page = await newPage(browser);
	// A window that is full screen cannot change its size.
	await page.addInitScript(() => (Element.prototype.requestFullscreen = async () => {}));
	await playRecord(page);
	const sizes = test.info().project.name === 'phone' ? [[412, 839], [839, 412], [320, 568]] : [[1920, 1080], [1024, 768], [768, 1024]];
	for (const title of ['Dusk', LONG]) {
		for (const name of names) {
			await expect(page.getByRole('button', { name: `Scene: ${name}` })).toBeAttached();
			for (const [width, height] of sizes) {
				await page.setViewportSize({ width, height });
				const heading = page.getByRole('heading', { name: title });
				await expect(heading).toBeInViewport({ ratio: 1 });
				if (name === 'Turntable' || name === 'Close-up') await expect(page.locator('.needle')).toBeInViewport({ ratio: 0.9 });
				// Words end above the controls.
				await page.mouse.move(width / 2, height / 2 + Math.random() * 5);
				await expect(controls(page)).toBeInViewport({ ratio: 1 });
				await expectFits(page);
				await page.waitForTimeout(500);
				const words = await page.locator('main .times').boundingBox();
				const bar = (await controls(page).boundingBox())!;
				expect(words!.y + words!.height, `${name} at ${width}`).toBeLessThanOrEqual(bar.y + 13); // The picture moves up to 12.
				await shot(page, `scene-${name}-${title === LONG ? 'long' : 'short'}-${width}`);
			}
			await page.keyboard.press('s');
		}
		if (title === 'Dusk') {
			await page.keyboard.press('n');
			await expect(page.locator('.record.still')).toBeVisible();
			await page.waitForTimeout(300);
		}
	}
});

test('a lock keeps the scene, and covers may be missing', async ({ browser }) => {
	const page = await newPage(browser);
	await playRecord(page, false);
	for (const _ of [1, 2, 3]) await page.keyboard.press('s');
	await expect(controls(page).getByRole('button', { name: 'Scene: Poster' })).toBeVisible();
	await page.waitForTimeout(300);
	await shot(page, 'scene-poster-no-cover');
	await controls(page).getByRole('button', { name: 'Lock' }).click();
	const dialog = page.getByRole('dialog', { name: 'Lock this screen' });
	await dialog.getByLabel('Choose a PIN').fill('2468');
	await dialog.getByRole('button', { name: 'Lock' }).click();
	await page.keyboard.press('s');
	await page.waitForTimeout(200);
	expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cantus.record')!).scene)).toBe('poster');
});

test('every scene stands still for people who prefer less motion', async ({ browser }) => {
	const page = await newPage(browser);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await playRecord(page);
	const moving = () => page.evaluate(() => document.getAnimations().length);
	for (const name of names) {
		await expect(page.getByRole('button', { name: `Scene: ${name}` })).toBeAttached();
		expect(await moving(), name).toBe(0);
		await page.keyboard.press('n');
		await expect(page.getByRole('heading', { name: LONG })).toBeVisible();
		expect(await moving(), name).toBe(0);
		await page.keyboard.press('p');
		await expect(page.getByRole('heading', { name: 'Dusk' }).or(page.getByRole('group', { name: 'Lyrics' })).first()).toBeVisible();
		await page.keyboard.press('s');
	}
});
