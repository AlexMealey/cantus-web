import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { api, app, newPage, useServer } from './server';

// The server also serves the app, as in the image.
useServer(() => ({ CANTUS_WEB_DIR: resolve('build') }));

test('connects by itself to the server that it comes from', async ({ browser }) => {
	const page = await newPage(browser);
	await page.goto(api);
	await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();
	await expect(page.getByLabel('Setup token')).toBeVisible();
	await page.reload();
	await expect(page.getByLabel('Setup token')).toBeVisible();

	// Someone may still want another one.
	await page.getByRole('button', { name: 'Use another server' }).click();
	await expect(page.getByLabel('Server address')).toHaveValue(api);
	await page.waitForTimeout(500);
	await page.getByRole('button', { name: 'Connect' }).click();
	await expect(page.getByLabel('Setup token')).toBeVisible();
});

test('asks for the address if its own server does not answer', async ({ browser }) => {
	const page = await newPage(browser);
	let answer = () => {};
	await page.route('**/api/v1/server', async (route) => {
		await new Promise<void>((resolve) => (answer = resolve));
		await route.continue().catch(() => {});
	});
	await page.goto(api);
	await expect(page.getByText('Connecting…')).toBeVisible();
	await page.getByLabel('Server address').fill('music.example');
	// Too late to interrupt someone who is typing
	answer();
	await page.waitForTimeout(500);
	await expect(page.getByLabel('Server address')).toHaveValue('music.example');

	// The app on a website of its own
	const other = await newPage(browser);
	await other.goto(app);
	await expect(other.getByLabel('Server address')).toHaveValue('');
	await expect(other.getByRole('alert')).toHaveCount(0); // Not a problem to tell anyone about
});
