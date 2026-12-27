import { expect, test, type Locator, type Page } from '@playwright/test';
import { addSongs } from './people';
import { app, expectFits, newPage, setUp, shot, useServer } from './server';

useServer();
test.beforeEach(() => test.skip(test.info().project.name === 'phone', 'Phones show the queue in place of the art.'));

const button = (page: Page, name: string) => page.locator('main').getByRole('button', { name, exact: true });
const box = async (it: Locator) => (await it.boundingBox())!;
const long = 'A Remarkably Long Title for Such a Short Piece of Music';

async function playing(page: Page) {
	await setUp(page);
	const more = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`Song ${i}`, 2]));
	await addSongs(page, { One: 60, ...more, [long]: 30 });
	await page.getByRole('button', { name: 'One' }).first().click();
	await page.getByRole('link', { name: 'Now playing: One' }).click();
}

test('the queue is closed until someone opens it, and never covers the player', async ({ browser }) => {
	test.setTimeout(60_000);
	const page = await newPage(browser);
	await playing(page);
	const queue = page.getByRole('region', { name: 'Queue' });
	const art = page.locator('.stage > .art');
	const pause = button(page, 'Pause');
	await expect(queue).toBeHidden();

	for (const [width, height] of [[800, 900], [900, 700], [1024, 768], [1280, 720], [1600, 1000]]) {
		for (const wide of [true, false]) {
			await page.setViewportSize({ width, height });
			const resize = page.getByRole('button', { name: wide ? 'Widen navigation' : 'Shrink navigation' });
			if (await resize.isVisible()) await resize.click();
			const name = `beside-${width}-${wide ? 'wide' : 'narrow'}`;
			await expect(art).toBeVisible();
			await expect(queue).toBeHidden();
			// The player is in the middle of its room, and Pause in the middle of the player.
			const [all, middle, cover] = [await box(page.locator('.columns')), await box(pause), await box(art)];
			expect(Math.abs(middle.x + middle.width / 2 - all.x - all.width / 2)).toBeLessThan(2);
			expect(Math.abs(cover.x + cover.width / 2 - all.x - all.width / 2)).toBeLessThan(2);
			expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), name).toBeLessThanOrEqual(0);
			await expectFits(page);
			await shot(page, `${name}-closed`);

			await button(page, 'Queue').click();
			await expect(queue).toBeVisible();
			await page.waitForTimeout(400);
			if (all.width >= 680) {
				await expect(art).toBeVisible();
				const [left, right] = [await box(page.getByRole('region', { name: 'Player' }).last()), await box(queue)];
				expect(left.x + left.width).toBeLessThanOrEqual(right.x + 1);
				const before = await box(pause);
				await queue.evaluate((it) => (it.scrollTop = it.scrollHeight));
				expect(await box(pause)).toEqual(before);
				await expect(button(page, 'Mute')).toBeInViewport({ ratio: 1 });
			} else {
				await expect(art).toBeHidden();
			}
			await expectFits(page);
			await shot(page, `${name}-open`);
			await button(page, 'Lyrics').click();
			await expect(page.getByRole('region', { name: 'Lyrics' })).toBeVisible();
			await expect(queue).toBeHidden();
			await button(page, 'Lyrics').click();
			await page.waitForTimeout(400);
		}
	}

	// The device remembers an open queue, and a closed one.
	await button(page, 'Queue').click();
	for (const left of ['open', 'closed']) {
		if (left === 'closed') await queue.getByRole('button', { name: 'Close' }).click();
		await page.getByRole('navigation').getByRole('link', { name: 'Home' }).click();
		await page.getByRole('link', { name: /^Now playing/ }).click();
		await expect(art).toBeVisible();
		await expect(queue).toBeVisible({ visible: left === 'open' });
	}
	await button(page, 'Queue').click();
	await page.goto(`${app}/playing`);
	await expect(page.getByText('Nothing is playing')).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem('cantus.playing'))).toBe('{"queue":true}');
});

test('the volume appears above its button', async ({ browser }) => {
	const page = await newPage(browser);
	await playing(page);
	const mute = button(page, 'Mute');
	const slider = page.getByRole('slider', { name: 'Volume' });
	await expect(slider).toBeHidden();
	await mute.hover();
	await expect(slider).toBeVisible();
	await shot(page, 'volume');
	expect((await box(slider)).y + (await box(slider)).height).toBeLessThan((await box(mute)).y);

	// All the way up with the pointer, which must not lose it.
	const [from, to] = [await box(mute), await box(slider)];
	await page.mouse.move(from.x + 24, from.y + 20);
	await page.mouse.move(to.x + 12, to.y + to.height * 0.75, { steps: 20 });
	await expect(slider).toBeVisible();
	await page.mouse.down();
	await page.mouse.up();
	const low = Number(await slider.inputValue());
	expect(low).toBeGreaterThan(0.1);
	expect(low).toBeLessThan(0.4);
	await page.mouse.move(to.x + 12, to.y + 4);
	await page.mouse.down();
	await page.mouse.up();
	expect(Number(await slider.inputValue())).toBeGreaterThan(0.9);
	await page.mouse.move(5, 5);
	await expect(slider).toBeHidden();

	await mute.click();
	await expect(mute).toHaveAttribute('aria-pressed', 'true');
	await expect(slider).toHaveValue('0');
	await mute.click();
	await expect(mute).toHaveAttribute('aria-pressed', 'false');
	await page.mouse.move(5, 5);

	// Without a mouse
	await button(page, 'Loop: off').focus();
	await page.keyboard.press('Tab');
	await expect(mute).toBeFocused();
	await expect(slider).toBeVisible();
	await page.keyboard.press('Tab');
	await expect(slider).toBeFocused();
	const before = Number(await slider.inputValue());
	await page.keyboard.press('ArrowDown');
	expect(Number(await slider.inputValue())).toBeLessThan(before);
	await page.keyboard.press('Escape');
	await expect(slider).toBeHidden();
});

test('a finger opens the volume first, and mutes with the next tap', async ({ browser }) => {
	const page = await (await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true })).newPage();
	await playing(page);
	const mute = button(page, 'Mute');
	const slider = page.getByRole('slider', { name: 'Volume' });
	await mute.tap();
	await expect(slider).toBeVisible();
	await expect(mute).toHaveAttribute('aria-pressed', 'false');
	await mute.tap();
	await expect(mute).toHaveAttribute('aria-pressed', 'true');
	await page.getByRole('heading', { name: 'One' }).tap();
	await expect(slider).toBeHidden();
});
