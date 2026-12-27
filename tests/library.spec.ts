import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { expectFits, newPage, open, openPlaying, press, setUp, shot, useServer } from './server';

useServer();

const fixture = (name: string) => `../cantus-server/tests/fixtures/${name}`;
const choose = (page: Page, files: Parameters<ReturnType<Page['getByLabel']>['setInputFiles']>[0]) =>
	page.getByLabel('Choose files').setInputFiles(files);

test('uploads an album, plays it through and deletes it', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await open(page, 'Add music');

	// The connection drops once while sending.
	let drops = 1;
	await page.route('**/api/v1/uploads/*', (route) =>
		route.request().method() === 'PATCH' && drops-- > 0 ? route.abort() : route.continue()
	);
	await choose(page, [fixture('tone.flac'), fixture('tone.mp3'), fixture('tone.ogg')]);
	const album = page.getByRole('form', { name: 'Tones' });
	await expect(page.getByText('1 other file was left out.')).toBeVisible();
	await expect(album.getByText('Uploaded', { exact: true })).toHaveCount(2);
	await expect(album.getByLabel('Album artists')).toHaveValue('Test Artist');
	await expect(album.getByLabel('Year')).toHaveValue('2024');
	await album.getByLabel('Add cover').setInputFiles('static/icon-512.png');
	await expect(album.getByRole('img', { name: 'Cover' })).toBeVisible();
	await album.getByLabel('Song title').nth(1).fill('Second Tone');

	// Looking around does not lose anything.
	await open(page, 'Settings');
	await open(page, 'Add music');
	await expect(album.getByLabel('Song title').nth(1)).toHaveValue('Second Tone');
	await expectFits(page);
	await shot(page, 'upload');
	await album.getByRole('button', { name: 'Add to library' }).click();
	await page.getByRole('status').getByRole('link', { name: 'Tones' }).click();

	// The first address is refused, as it would be after expiring.
	let refusals = 1;
	await page.route('**/api/v1/media/audio/**', (route) =>
		refusals-- > 0 ? route.fulfill({ status: 401 }) : route.continue()
	);
	const player = page.getByRole('region', { name: 'Player' });
	await expect(page.getByRole('heading', { name: 'Tones' })).toBeVisible();
	await page.getByRole('button', { name: 'Play', exact: true }).click();
	await expect(player.getByText('First Tone')).toBeVisible();
	await expect(player.getByRole('button', { name: 'Pause' })).toBeVisible();
	// It continues by itself, also on another page.
	await open(page, 'Home');
	// The logo's grooves turn along.
	const grooves = page.locator('main .logo .turns');
	await expect(player.getByText('Second Tone')).toBeVisible();
	await expect(grooves).toHaveCSS('animation-play-state', 'running');
	await expect(player.getByRole(test.info().project.name === 'phone' ? 'progressbar' : 'slider', { name: 'Position' })).toHaveAttribute('aria-valuetext', /^0:0[1-9]/);
	await expect(player.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
	await expect(grooves).toHaveCSS('animation-play-state', 'paused');
	await expect.poll(() => page.locator('main img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
	await expectFits(page);
	await shot(page, 'home-albums');

	await page.locator('main').getByRole('link', { name: 'Tones' }).click();
	await expect(page.getByText('2 songs')).toBeVisible();
	await expectFits(page);
	await shot(page, 'album');
	await press(page, 'Delete');
	await page.getByRole('button', { name: 'Delete album' }).click();
	await expect(page.getByRole('heading', { name: 'Your music starts here' })).toBeVisible();
	await expect(player).toBeHidden();
});

test('explains broken files and songs that are already there', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await open(page, 'Add music');
	await choose(page, fixture('tone.flac'));
	await page.getByRole('button', { name: 'Add to library' }).click();
	await expect(page.getByRole('status').getByRole('link', { name: 'Tones' })).toBeVisible();

	await choose(page, [
		{ name: 'Broken.flac', mimeType: 'audio/flac', buffer: Buffer.from('not music') },
		{ name: 'Copy.flac', mimeType: 'audio/flac', buffer: readFileSync(fixture('tone-retagged.flac')) }
	]);
	await expect(page.getByText('Already in the library as “First Tone”', { exact: false })).toBeVisible();
	const broken = page.getByRole('form', { name: 'Songs without an album' });
	await expect(broken.getByRole('button', { name: 'Try again' })).toBeVisible();
	await expect(broken.getByRole('button', { name: 'Add to library' })).toBeDisabled();
	await shot(page, 'upload-problems');
	await broken.getByRole('button', { name: 'Discard' }).click();
	await page.getByRole('button', { name: 'Add to library' }).click();
	await page.getByRole('link', { name: 'Home' }).click();
	await expect(page.locator('main li')).toHaveCount(2);
});
