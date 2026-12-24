import { expect, test, type Page } from '@playwright/test';
import { app, expectFits, newPage, open, pickColour, setUp, shot, useServer } from './server';

useServer();

const logos = (page: Page) => page.locator('.logo svg:visible');
const tabIcon = async (page: Page) => decodeURIComponent((await page.locator('link[rel="icon"]').getAttribute('href'))!);
/** The background and the last colour of the glow */
const drawn = (page: Page) =>
	logos(page).first().evaluate((svg) => [
		svg.querySelector('g > rect')!.getAttribute('fill'),
		svg.querySelector('stop:last-child')!.getAttribute('stop-color')
	]);

test('shows a logo that follows the date, the device and the settings', async ({ browser }, { project }) => {
	const page = await newPage(browser);
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.clock.setFixedTime(new Date(2026, 11, 24, 12));
	await page.goto(app);
	await expect(logos(page)).toHaveCount(1);
	expect(await drawn(page)).toEqual(['#0d0b14', '#7fb4f0']);
	await setUp(page);
	const desktop = project.name === 'desktop';
	await expect(logos(page)).toHaveCount(desktop ? 2 : 1);
	const winter = await tabIcon(page);
	expect(winter).toContain('#7fb4f0');
	await shot(page, 'logo-home');
	if (desktop) {
		await page.getByRole('button', { name: 'Shrink navigation' }).click();
		await expect(logos(page)).toHaveCount(2);
		await shot(page, 'logo-narrow');
		await page.getByRole('button', { name: 'Widen navigation' }).click();
	}

	await page.emulateMedia({ colorScheme: 'light' });
	await expect.poll(() => drawn(page)).toEqual(['#f6ead9', '#3f5fa8']);
	await page.emulateMedia({ colorScheme: 'dark' });

	// The app was in the background until summer.
	await page.clock.setFixedTime(new Date(2027, 6, 1, 12));
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await expect.poll(() => drawn(page)).toEqual(['#0d0b14', '#ffc447']);
	expect(await tabIcon(page)).not.toBe(winter);

	await open(page, 'Settings');
	await page.getByLabel('Seasons of the').selectOption('south');
	await expect.poll(() => drawn(page)).toEqual(['#0d0b14', '#7fb4f0']);
	await page.getByLabel('Logo shape').selectOption('cassette');
	await page.getByLabel('Logo colours').selectOption('paper');
	await expect(page.getByLabel('Seasons of the')).toBeHidden();
	await expectFits(page);
	await page.getByLabel('Logo shape').scrollIntoViewIfNeeded();
	await shot(page, 'logo-settings');
	await page.reload();
	await expect(page.getByLabel('Logo shape')).toHaveValue('cassette');
	await expect.poll(() => drawn(page)).toEqual(['#f6ead9', '#8f2d4f']);

	await pickColour(page, 'My colour', '#80c0ff');
	await expect.poll(() => tabIcon(page)).not.toContain('#e4572e');

	const animation = () => page.locator('.logo .turns').first().evaluate((part) => getComputedStyle(part).animationName);
	expect(await animation()).not.toBe('none');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	expect(await animation()).toBe('none');
});

test('replaces the old default accent once', async ({ browser }) => {
	const page = await newPage(browser);
	await page.goto(app);
	const accent = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--accent'));
	const start = async (saved: object) => {
		await page.evaluate((value) => localStorage.setItem('cantus.theme', value), JSON.stringify(saved));
		await page.reload();
		await expect(page.getByLabel('Server address')).toBeVisible();
	};
	await start({ source: 'artwork', colour: '#c8dc55' });
	expect(await accent()).toBe('#ff7d5c');
	await start({ source: 'colour', colour: '#80c0ff' });
	expect(await accent()).toBe('#80c0ff');
	await start({ source: 'colour', colour: '#c8dc55', version: 1 });
	expect(await accent()).toBe('#c8dc55');
});
