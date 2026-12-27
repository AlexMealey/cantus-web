import { expect, test, type Locator, type Page } from '@playwright/test';
import { addSongs, guest, watchAudio } from './people';
import { expectFits, newPage, open, setUp, shot, useServer } from './server';

useServer();
test.beforeEach(() => test.skip(test.info().project.name !== 'phone', 'Only phones have a small player.'));

const bar = (page: Page) => page.getByRole('region', { name: 'Player' });
const playing = (page: Page, title: string) => bar(page).getByRole('link', { name: `Now playing: ${title}`, exact: true });
const cover = (page: Page) => page.locator('.stage > .art');
const position = (page: Page) => page.evaluate(() => (window as never as { players: HTMLAudioElement[] }).players[0].currentTime);

/** Moves a real finger, slowly enough not to be a flick unless told otherwise. `midway` runs before it lets go. */
async function swipe(page: Page, on: Locator, dx: number, dy: number, { pause = 25, midway }: { pause?: number; midway?: () => Promise<unknown> } = {}) {
	// The player slides in when it appears.
	await on.evaluate((node) => Promise.all(node.closest('section')!.getAnimations({ subtree: true }).map((one) => one.finished.catch(() => {}))));
	const { x, y, width, height } = (await on.boundingBox())!;
	const from = { x: x + width / 2, y: y + height / 2 };
	const touch = await page.context().newCDPSession(page);
	await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
	const steps = pause ? 10 : 3;
	for (let step = 1; step <= steps; step++) {
		await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (dx * step) / steps, y: from.y + (dy * step) / steps }] });
		await page.waitForTimeout(pause);
	}
	if (pause) await page.waitForTimeout(150);
	await midway?.();
	await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await touch.detach();
}
/** The slide is over: one song is shown, where it belongs. */
async function expectStill(page: Page) {
	await expect(page.locator('.beside')).toHaveCount(0);
	await expect(page.locator('.strip')).not.toHaveAttribute('style', /translate/);
}
async function start(page: Page, title: string) {
	await watchAudio(page);
	await setUp(page);
	await addSongs(page, { One: 30, Two: 30, Three: 30 });
	await page.getByRole('button', { name: title }).first().click();
	await expect(playing(page, title)).toBeVisible();
}

test('swiping the player changes the song', async ({ browser }) => {
	const page = await newPage(browser);
	await start(page, 'One');
	const song = bar(page).locator('.song');
	const beside = page.locator('.beside');

	for (const width of [320, 412]) {
		await page.setViewportSize({ width, height: 800 });
		await swipe(page, song, -110, 0, {
			midway: async () => {
				await expect(beside).toContainText('Two');
				await expectFits(page);
				await shot(page, `swipe-${width}`);
			}
		});
		await expect(playing(page, 'Two')).toBeVisible();
		await expectStill(page);
		await expect(song).toContainText('Two');
		await swipe(page, song, 130, 0, { midway: () => expect(beside).toContainText('One') });
		await expect(playing(page, 'One')).toBeVisible();
		await expectStill(page);
	}

	// Too short, unless it is a flick.
	await swipe(page, song, -40, 0);
	await expectStill(page);
	await expect(playing(page, 'One')).toBeVisible();
	await swipe(page, song, -40, 0, { pause: 0 });
	await expect(playing(page, 'Two')).toBeVisible();
	await expectStill(page);

});

test('right always leads to the song before', async ({ browser }) => {
	const page = await newPage(browser);
	await start(page, 'Two');
	const song = bar(page).locator('.song');
	// Unlike the button, however long this one has played.
	await expect.poll(() => position(page), { timeout: 10_000 }).toBeGreaterThan(3.2);
	await swipe(page, song, 130, 0);
	await expect(playing(page, 'One')).toBeVisible();
	await expectStill(page);
	// The first song starts again.
	await expect.poll(() => position(page), { timeout: 10_000 }).toBeGreaterThan(2);
	await swipe(page, song, 130, 0, { midway: () => expect(page.locator('.beside')).toHaveCount(0) });
	await expect.poll(() => position(page)).toBeLessThan(1.5);
	await expect(playing(page, 'One')).toBeVisible();
	await expect(page).toHaveURL(/\/album\//);
});

test('swipes are no taps, and taps still work', async ({ browser }) => {
	const page = await newPage(browser);
	await start(page, 'Two');
	const pause = bar(page).getByRole('button', { name: 'Pause' });
	await swipe(page, pause, -120, 0);
	await expect(playing(page, 'Three')).toBeVisible();
	await expectStill(page);
	await expect(pause).toBeVisible();
	// Nothing follows the last song.
	await swipe(page, bar(page).locator('.song'), -120, 0);
	await expectStill(page);
	await expect(playing(page, 'Three')).toBeVisible();
	await pause.tap();
	await expect(bar(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible();
	await playing(page, 'Three').tap();
	await expect(page).toHaveURL(/\/playing$/);
});

test('up opens the song, down closes it, and its cover can be swiped', async ({ browser }) => {
	const page = await newPage(browser);
	await start(page, 'One');
	await open(page, 'Playlists');
	await swipe(page, bar(page).locator('.song'), 0, -90);
	await expect(page).toHaveURL(/\/playing$/);
	const title = (name: string) => page.getByRole('heading', { name, exact: true });
	await expect(title('One')).toBeVisible();
	for (const width of [320, 412, 799]) {
		await page.setViewportSize({ width, height: 800 });
		await swipe(page, cover(page), -0.45 * width, 0, {
			midway: async () => {
				await expect(page.locator('.beside')).toHaveCount(1);
				await expectFits(page);
				await shot(page, `swipe-cover-${width}`);
			}
		});
		await expect(title('Two')).toBeVisible();
		await expectStill(page);
		await swipe(page, cover(page), 0.45 * width, 0);
		await expect(title('One')).toBeVisible();
		await expectStill(page);
	}
	await swipe(page, cover(page), 0, 30);
	await expectStill(page);
	await expect(page).toHaveURL(/\/playing$/);
	await swipe(page, cover(page), 0, 120);
	await expect(page.getByRole('heading', { name: 'Playlists' })).toBeVisible();
});

test('large screens do not swipe', async ({ browser }) => {
	const page = await newPage(browser);
	await start(page, 'One');
	await page.setViewportSize({ width: 900, height: 800 });
	await swipe(page, bar(page).locator('.song'), -200, 0, { midway: () => expect(page.locator('.beside')).toHaveCount(0) });
	await page.waitForTimeout(500);
	await expect(playing(page, 'One')).toBeVisible();
});

test('in a party, only those who control it can swipe', async ({ browser }) => {
	test.setTimeout(60_000);
	const root = await newPage(browser);
	await watchAudio(root);
	await setUp(root);
	await addSongs(root, { One: 30, Two: 30, Three: 30 });
	const ana = await guest(browser, root, 'ana');
	await open(root, 'Home');
	await root.locator('main').getByRole('link', { name: 'Evening' }).click();
	await root.getByRole('button', { name: 'One' }).first().click();
	await playing(root, 'One').click();
	await root.getByRole('button', { name: 'Start a listening party' }).click();
	await root.getByRole('dialog').getByRole('button', { name: 'Start party' }).click();
	await expect(root.getByRole('heading', { name: 'Your party' })).toBeVisible();
	await ana.reload();
	await ana.getByRole('region', { name: 'Party of root' }).getByRole('button', { name: 'Join' }).click();
	await expect(playing(ana, 'One')).toBeVisible();

	await swipe(ana, bar(ana).locator('.song'), -130, 0);
	await expectStill(ana);
	await ana.waitForTimeout(500);
	await expect(playing(ana, 'One')).toBeVisible();

	await swipe(root, bar(root).locator('.song'), -130, 0);
	await expect(playing(root, 'Two')).toBeVisible();
	await expectStill(root);
	await expect(playing(ana, 'Two')).toBeVisible();
	await swipe(root, bar(root).locator('.song'), 130, 0);
	await expect(playing(root, 'One')).toBeVisible();
	await expect(playing(ana, 'One')).toBeVisible();
});
