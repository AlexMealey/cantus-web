import { expect, test, type Locator, type Page } from '@playwright/test';
import { addSongs } from './people';
import { expectFits, newPage, setUp, shot, useServer } from './server';

useServer();
test.beforeEach(() => test.skip(test.info().project.name !== 'phone', 'Larger screens have a sidebar.'));

const parts = (page: Page) => {
	const nav = page.getByRole('navigation', { name: 'Main' });
	const player = page.getByRole('region', { name: 'Player' });
	return {
		nav,
		player,
		menu: nav.getByRole('button', { name: 'Open navigation' }),
		song: player.getByRole('link', { name: 'Now playing: One' }),
		disc: player.getByRole('button', { name: 'Show player' })
	};
};
/** Where something is once it has stopped moving */
const box = async (it: Locator) => {
	await it.evaluate((node) => Promise.all(node.getAnimations({ subtree: true }).map((one) => one.finished)));
	return (await it.boundingBox())!;
};
/** The player is right of the navigation, in the same row, and both are on the screen. */
async function expectRow(page: Page) {
	const { nav, player } = parts(page);
	const [left, right] = [await box(nav), await box(player)];
	expect(left.y).toBeCloseTo(right.y, 0);
	expect(left.height).toBeCloseTo(right.height, 0);
	expect(left.x).toBeCloseTo(16, 0);
	expect(right.x - left.x - left.width).toBeCloseTo(8, 0);
	expect(right.x + right.width).toBeCloseTo(page.viewportSize()!.width - 16, 0);
	await expectFits(page);
}
async function playOne(page: Page) {
	await setUp(page);
	await addSongs(page, { One: 30, Two: 30 });
	await page.getByRole('button', { name: 'One' }).first().click();
}

test('the navigation and the player take turns in one row', async ({ browser }) => {
	const page = await newPage(browser);
	const { nav, menu, song, disc, player } = parts(page);
	await setUp(page);
	const alone = await box(nav);
	expect(alone.x + alone.width / 2).toBeCloseTo(page.viewportSize()!.width / 2, 0);
	await expect(nav.getByRole('link')).toHaveCount(4);
	await expect(menu).toBeHidden();
	await addSongs(page, { One: 30, Two: 30 });
	await page.getByRole('button', { name: 'One' }).first().click();

	await expect(song).toBeVisible();
	await expect(player.getByRole('button', { name: 'Pause' })).toBeVisible();
	await expect(player.getByRole('progressbar', { name: 'Position' })).toHaveAttribute('aria-valuemax', '30');
	await expect(nav.getByRole('link')).toHaveCount(0);
	await expect(disc).toBeHidden();
	await expectRow(page);
	await shot(page, 'dock-player');

	await menu.click();
	await expect(nav.getByRole('link')).toHaveCount(4);
	await expect(nav.getByRole('link', { name: 'Home' })).toBeFocused();
	await expect(menu).toBeHidden();
	await expect(song).toBeHidden();
	await expectRow(page);
	await shot(page, 'dock-navigation');

	// It stays open on other pages, until the disc brings the player back.
	await nav.getByRole('link', { name: 'Playlists' }).click();
	await expect(page.getByRole('heading', { name: 'Playlists' })).toBeVisible();
	await expect(nav.getByRole('link')).toHaveCount(4);
	await disc.click();
	await expect(song).toBeVisible();
	await expect(menu).toBeFocused();
	await expectRow(page);

	// The page of the song has a player of its own.
	await song.click();
	await expect(page.getByRole('heading', { name: 'One' })).toBeVisible();
	await expect(nav).toBeHidden();
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Playlists' })).toBeVisible();
	await expectRow(page);
});

test('fits small and wide phones', async ({ browser }) => {
	const page = await newPage(browser);
	await playOne(page);
	const { nav, menu, disc } = parts(page);
	for (const width of [320, 360, 799]) {
		await page.setViewportSize({ width, height: 700 });
		await expectRow(page);
		await shot(page, `dock-player-${width}`);
		await menu.click();
		await expectRow(page);
		for (const link of await nav.getByRole('link').all()) expect((await box(link)).width).toBeGreaterThanOrEqual(44);
		await shot(page, `dock-navigation-${width}`);
		await disc.click();
	}
	// Larger screens show everything, even if the navigation was open.
	await menu.click();
	await page.setViewportSize({ width: 1000, height: 700 });
	await expect(nav.getByRole('link', { name: 'Settings' })).toBeVisible();
	await expect(parts(page).song).toBeVisible();
	await expect(disc).toBeHidden();
	await expect(menu).toBeHidden();
	await box(nav.getByRole('link', { name: 'Home' }));
	await shot(page, 'dock-desktop');
});
