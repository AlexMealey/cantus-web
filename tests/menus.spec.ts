import { expect, test, type Page } from '@playwright/test';
import { expectFits, newPage, open, setUp, shot, useServer } from './server';

useServer();

async function addAlbum(page: Page) {
	await open(page, 'Add music');
	await page.getByLabel('Choose files').setInputFiles(['tone.flac', 'tone.mp3'].map((name) => `../cantus-server/tests/fixtures/${name}`));
	await page.getByLabel('Song title').first().fill('Low Tide');
	await page.getByLabel('Song title').nth(1).fill('Night Bus');
	await page.getByRole('button', { name: 'Add to library' }).click();
	await expect(page.getByRole('status').getByRole('link', { name: 'Tones' })).toBeVisible();
}

test('opens menus with the right mouse button', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await addAlbum(page);
	await open(page, 'Home');
	const menu = page.getByRole('dialog');

	// An album in a list, whose songs are only fetched now
	const album = page.locator('main').getByRole('link', { name: 'Tones' });
	await album.click({ button: 'right' });
	await expect(menu.getByRole('heading', { name: 'Tones' })).toBeVisible();
	await shot(page, 'menu-album');
	await expectFits(page);
	await menu.getByRole('button', { name: 'Play', exact: true }).click();
	await expect(menu).toBeHidden();
	await expect(page.getByRole('link', { name: 'Now playing: Low Tide' })).toBeVisible();

	// What is playing. The menu stays inside the window.
	await page.getByRole('link', { name: /^Now playing/ }).click({ button: 'right' });
	await expect(menu.getByRole('button', { name: 'Go to album' })).toBeVisible();
	const box = (await menu.boundingBox())!;
	expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
	await page.keyboard.press('ArrowDown');
	await expect(menu.getByRole('button', { name: 'Add to queue' })).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(menu).toBeHidden();

	// Shift, empty space and text fields leave it to the browser.
	await album.click({ button: 'right', modifiers: ['Shift'] });
	await page.getByRole('heading', { name: 'Hi, root' }).click({ button: 'right' });
	await open(page, 'Search');
	await page.getByRole('searchbox', { name: 'Search' }).click({ button: 'right' });
	await expect(menu).toBeHidden();
});

test('corrects one song without leaving the page', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await addAlbum(page);
	await open(page, 'Home');
	await page.locator('main').getByRole('link', { name: 'Tones' }).click();
	await page.getByRole('button', { name: 'Low Tide' }).first().click();
	await page.locator('main').getByRole('button', { name: 'Low Tide' }).first().click({ button: 'right' });
	await page.getByRole('button', { name: 'Edit song' }).click();
	const editor = page.getByRole('dialog', { name: 'Edit song' });
	await expect(editor.getByLabel('Title')).toHaveValue('Low Tide');
	await editor.getByLabel('Title').fill('High Tide');
	await editor.getByLabel('Artists').fill('Ana; Ben');
	await shot(page, 'song-editor');
	await expectFits(page);
	await editor.getByRole('button', { name: 'Save' }).click();
	await expect(editor).toBeHidden();
	await expect(page.locator('main').getByText('High Tide')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Now playing: High Tide' })).toBeVisible();
	await expect(page.locator('main').getByText('Ana, Ben')).toBeVisible();

	await open(page, 'Account');
	await shot(page, 'account');
	// Phones fold the password away.
	const current = page.getByLabel('Current password', { exact: true });
	if (test.info().project.name === 'phone') {
		await expect(current).toBeHidden();
		await page.locator('summary').filter({ hasText: 'Change password' }).click();
	}
	await expect(current).toBeVisible();
	await expectFits(page);
	await shot(page, 'account-password');
	await page.getByRole('link', { name: 'History and undo' }).click();
	await page.getByRole('button', { name: 'Undo: Edited song “Low Tide”' }).click();
	await expect(page.getByText('Nothing to undo.')).toBeVisible();
});

test('shrinks the navigation and remembers it', async ({ browser }) => {
	test.skip(test.info().project.name === 'phone', 'Phones have a bar.');
	const page = await newPage(browser);
	await setUp(page);
	const nav = page.getByRole('navigation', { name: 'Main' });
	const width = async () => (await nav.boundingBox())!.width;
	// Settings is at the bottom of the navigation, whatever its width.
	const below = async () => {
		const [bar, link] = [(await nav.boundingBox())!, (await nav.getByRole('link', { name: 'Settings' }).boundingBox())!];
		return bar.y + bar.height - link.y - link.height;
	};
	expect(await width()).toBe(224);
	expect(await below()).toBeLessThan(16);
	await shot(page, 'wide-navigation');
	await page.setViewportSize({ width: 900, height: 700 });
	await expect.poll(width).toBe(80);
	expect(await below()).toBeLessThan(16);
	await expect(nav.getByRole('link', { name: 'Playlists' })).toBeVisible();
	await shot(page, 'narrow-navigation');
	await page.getByRole('button', { name: 'Widen navigation' }).click();
	await expect.poll(width).toBe(224);
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Hi, root' })).toBeVisible();
	expect(await width()).toBe(224);
});
