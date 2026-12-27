import { expect, test, type Page } from '@playwright/test';
import { newPage, open, setUp, shot, useServer } from './server';

useServer();

const nav = (page: Page) =>
	page.getByRole('navigation', { name: 'Main' }).evaluate((bar) => {
		const { backdropFilter, backgroundColor } = getComputedStyle(bar);
		return { blurred: backdropFilter.includes('blur'), solid: backgroundColor.startsWith('rgb(') };
	});

test('makes controls see-through until someone turns it off', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await open(page, 'Settings');
	const glass = page.getByRole('switch', { name: 'See-through buttons and bars' });
	const quiet = page.locator('main').getByRole('link', { name: test.info().project.name === 'phone' ? 'Account' : 'History and undo' });
	await expect(glass).toBeChecked();
	expect(await nav(page)).toEqual({ blurred: true, solid: false });
	await expect(quiet).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.12)');
	await shot(page, 'glass-on');
	await glass.uncheck();
	expect(await nav(page)).toEqual({ blurred: false, solid: true });
	await expect(quiet).toHaveCSS('background-color', 'rgb(43, 43, 57)');
	await shot(page, 'glass-off');
	await page.reload();
	await expect(glass).not.toBeChecked();
	expect(await nav(page)).toEqual({ blurred: false, solid: true });
});

test('starts solid on devices that ask for less transparency', async ({ browser }, { project }) => {
	const page = await newPage(browser);
	const session = await page.context().newCDPSession(page);
	await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
	await setUp(page);
	expect(await nav(page), project.name).toEqual({ blurred: false, solid: true });
});
