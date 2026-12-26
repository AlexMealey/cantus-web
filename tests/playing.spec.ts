import { expect, test, type Locator, type Page } from '@playwright/test';
import { addSongs } from './people';
import { expectFits, newPage, open, setUp, shot, useServer } from './server';

useServer();
test.beforeEach(() => test.skip(test.info().project.name !== 'phone', 'Larger screens show the queue next to the art.'));

const box = async (it: Locator) => (await it.boundingBox())!;
async function expectCentred(page: Page, it: Locator) {
	const { x, width } = await box(it);
	expect(x + width / 2).toBeCloseTo(page.viewportSize()!.width / 2, 0);
}
const button = (page: Page, name: string) => page.locator('main').getByRole('button', { name, exact: true });

test('lyrics and the queue take the place of the art', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await addSongs(page, { One: 30, Two: 30 });
	await expectCentred(page, page.locator('.head .art'));
	await expectCentred(page, page.getByRole('heading', { name: 'Evening' }));
	await shot(page, 'album-centred');
	await page.getByRole('button', { name: 'One' }).first().click();
	await page.getByRole('link', { name: 'Now playing: One' }).click();

	for (const [width, height] of [[412, 839], [320, 568], [360, 600], [799, 900]]) {
		await page.setViewportSize({ width, height });
		const art = page.locator('.stage > .art');
		await expectCentred(page, art);
		const pause = button(page, 'Pause');
		const before = await box(pause);
		await shot(page, `playing-art-${width}`);
		for (const name of ['Lyrics', 'Queue']) {
			await button(page, name).click();
			await expect(page.getByRole('region', { name })).toBeVisible();
			await expect(art).toBeHidden();
			expect(await box(pause)).toEqual(before);
			await shot(page, `playing-${name.toLowerCase()}-${width}`);
		}
		await expectFits(page);
		// Everything fits without scrolling.
		expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
		await button(page, 'Queue').click();
		await expect(art).toBeVisible();
	}

	// The song's menu shows the lyrics here too.
	await button(page, 'More').click();
	await page.getByRole('dialog').getByRole('button', { name: 'Lyrics', exact: true }).click();
	await expect(page.getByRole('region', { name: 'Lyrics' })).toBeVisible();
});

test('the way back skips the record view', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await addSongs(page, { One: 30 });
	await page.getByRole('button', { name: 'One' }).first().click();
	await open(page, 'Playlists');
	await page.getByRole('link', { name: 'Now playing: One' }).click();
	await button(page, 'Record view').click();
	await expect(page).toHaveURL(/\/record$/);
	await page.keyboard.press('Escape');
	await page.keyboard.press('Escape');
	await expect(page).toHaveURL(/\/playing$/);
	await button(page, 'Back').click();
	await expect(page.getByRole('heading', { name: 'Playlists' })).toBeVisible();
});

test('a long title leaves the controls on the screen, and a long queue starts at its song', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	const long = 'A Remarkably Long Title for Such a Short Piece of Music';
	await addSongs(page, { One: 5, Two: 5, Three: 5, Four: 5, Five: 5, Six: 5, Seven: 5, [long]: 30 });
	await page.getByRole('button', { name: long }).first().click();
	await page.getByRole('link', { name: `Now playing: ${long}` }).click();
	await button(page, 'Queue').click();
	await expect(page.locator('main ol').getByText(long)).toBeInViewport({ ratio: 1 });
	await expect(button(page, 'Queue')).toBeInViewport({ ratio: 1 });
	await expectFits(page);
	await shot(page, 'playing-long');
});
