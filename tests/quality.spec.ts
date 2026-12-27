import { spawnSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { flac, melody } from './flac';
import { guest, watchAudio } from './people';
import { app, expectFits, makeAlbum, newPage, open, openPlaying, openServerSettings, openSettings, setUp, shot, useServer } from './server';

// Smaller files need ffmpeg with libopus on this computer, or its path in CANTUS_TEST_FFMPEG.
const FFMPEG = process.env.CANTUS_TEST_FFMPEG ?? 'ffmpeg';
test.skip(spawnSync(FFMPEG, ['-version']).status !== 0, 'No ffmpeg. Set CANTUS_TEST_FFMPEG to its path.');
useServer(() => ({ CANTUS_FFMPEG: FFMPEG }));

async function addAlbum(page: Page, songs: string[], seconds: number, smaller = true) {
	await open(page, 'Add music');
	const files = songs.map((_, index) => ({
		name: `${index}.flac`, mimeType: 'audio/flac', buffer: flac(melody(index + 1, 44100, { seconds }), 44100)
	}));
	await page.getByLabel('Choose files').setInputFiles(files);
	await makeAlbum(page, 'Evening', 'Ana');
	for (const [index, title] of songs.entries()) await page.getByLabel('Song title').nth(index).fill(title);
	const box = page.getByLabel('Convert to Opus');
	await expect(box).toBeChecked();
	await expect(page.getByText(new RegExp(`^${songs.length} songs?: `))).toBeVisible();
	await expect(page.getByLabel('Keep the FLAC originals')).toBeChecked();
	await shot(page, 'quality-upload');
	await expectFits(page);
	if (!smaller) await box.uncheck();
	await page.getByRole('button', { name: 'Add to library' }).click();
	await page.getByRole('status').getByRole('link', { name: 'Evening' }).click();
	await expect(page.getByRole('heading', { name: 'Evening' })).toBeVisible();
}

/** Reloads the album until its songs have smaller files. */
const waitForCopies = (page: Page, songs: number) =>
	expect(async () => {
		await page.reload();
		await expect(page.getByText('→ Opus')).toHaveCount(songs, { timeout: 1000 });
	}).toPass({ timeout: 25_000 });

const choose = async (page: Page, menu: string, action: string) => {
	await page.locator('main').getByRole('button', { name: menu, exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: action, exact: true }).click();
};

const audio = (page: Page) =>
	page.evaluate(() => {
		const [{ src, currentTime, paused, duration }] = (window as never as { players: HTMLAudioElement[] }).players;
		return { kind: /media\/(\w+)\//.exec(src)?.[1] ?? 'download', position: currentTime, paused, duration };
	});
const plays = (page: Page, kind: string) =>
	expect.poll(async () => {
		const now = await audio(page);
		return [now.kind, now.paused, now.position > 0];
	}).toEqual([kind, false, true]);

test('streams smaller files, and originals where someone wants them', async ({ browser }) => {
	test.setTimeout(60_000);
	const page = await newPage(browser);
	await watchAudio(page);
	await setUp(page);
	await addAlbum(page, ['One', 'Two'], 60);
	await waitForCopies(page, 2);
	await shot(page, 'quality-album');
	await expectFits(page);

	await page.getByRole('button', { name: 'One' }).first().click();
	await plays(page, 'small');
	expect((await audio(page)).duration).toBeCloseTo(60, 1);
	const slider = page.getByRole('slider', { name: 'Position' }).first();
	if (test.info().project.name === 'desktop') await slider.fill('40');
	else await page.evaluate(() => ((window as never as { players: HTMLAudioElement[] }).players[0].currentTime = 40));
	await expect.poll(async () => (await audio(page)).position).toBeGreaterThan(40.2);

	// It goes on where it was.
	await choose(page, 'More for One', 'Play in high quality');
	await plays(page, 'audio');
	await expect.poll(async () => (await audio(page)).position).toBeGreaterThan(40.3);
	expect((await audio(page)).position).toBeLessThan(50);
	await expect(page.getByText('→ Opus')).toHaveCount(1);
	await page.reload();
	await expect(page.getByText('→ Opus')).toHaveCount(1);

	// Paused music stays paused.
	await page.getByRole('button', { name: 'Two' }).first().click();
	await plays(page, 'small');
	await page.evaluate(() => (window as never as { players: HTMLAudioElement[] }).players[0].pause());
	await choose(page, 'More', 'Play album in high quality');
	await expect(page.getByText('→ Opus')).toHaveCount(0);
	await expect.poll(async () => (await audio(page)).kind).toBe('audio');
	expect((await audio(page)).paused).toBe(true);
	await choose(page, 'More for Two', 'Play smaller file');
	await expect(page.getByText('→ Opus')).toHaveCount(1);
	await choose(page, 'More', 'Play smaller files');
	await expect(page.getByText('→ Opus')).toHaveCount(2);

	// A smaller file that cannot be fetched is replaced by the original.
	await page.route('**/media/small/**', (route) => route.abort());
	await page.getByRole('button', { name: 'One' }).first().click();
	await plays(page, 'audio');
	await page.unroute('**/media/small/**');

	await openSettings(page, 'Music');
	await page.getByLabel('Always play originals').check();
	// Phones reach the settings through other screens, so "back" would not lead to the album.
	await open(page, 'Home');
	await page.locator('main').getByRole('link', { name: 'Evening' }).click();
	await expect(page.getByRole('heading', { name: 'Evening' })).toBeVisible();
	await expect(page.getByText('→ Opus')).toHaveCount(0);
	await page.getByRole('button', { name: 'More for One' }).click();
	await expect(page.getByRole('dialog').getByRole('button', { name: 'Play in high quality' })).toHaveCount(0);
});

test('makes smaller files of older songs, and downloads them', async ({ browser }) => {
	test.setTimeout(60_000);
	const page = await newPage(browser);
	await watchAudio(page);
	await setUp(page);
	await addAlbum(page, ['One'], 20, false);
	const album = page.url();
	await openServerSettings(page);
	await page.getByRole('button', { name: 'Make 1 song smaller' }).click();
	await expect(page.getByText('1 song has a smaller copy')).toBeVisible({ timeout: 20_000 });
	await expect(page.getByText('Every large song has been taken care of.')).toBeVisible();
	await shot(page, 'quality-settings');
	await expectFits(page);

	await page.goto(`${app}/downloads`);
	await page.getByLabel('Quality of new downloads').selectOption('opus');
	const fetched: string[] = [];
	page.on('request', (request) => {
		const kind = /media\/(audio|small)\//.exec(request.url())?.[1];
		if (kind) fetched.push(kind);
	});
	await page.goto(album);
	await expect(page.getByText('→ Opus')).toHaveCount(1);
	await page.getByRole('button', { name: 'Download', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Downloaded', exact: true })).toBeVisible();
	expect(fetched).toEqual(['small']);

	await page.waitForFunction(() => !!navigator.serviceWorker.controller);
	await page.context().setOffline(true);
	await page.getByRole('button', { name: 'One' }).first().click();
	await plays(page, 'download');
	expect((await audio(page)).duration).toBeCloseTo(20, 1);
});

test('keeps a party together when one device plays the original', async ({ browser }) => {
	test.setTimeout(60_000);
	const root = await newPage(browser);
	await watchAudio(root);
	await setUp(root);
	await addAlbum(root, ['One'], 60);
	await waitForCopies(root, 1);
	const album = root.url();
	const ana = await guest(browser, root, 'ana');
	await openSettings(ana, 'Music');
	await ana.getByLabel('Always play originals').check();

	await root.goto(album);
	await root.getByRole('button', { name: 'One' }).first().click();
	await root.getByRole('region', { name: 'Player' }).getByRole('link').first().click();
	await root.getByRole('button', { name: 'Start a listening party' }).click();
	await root.getByRole('dialog').getByRole('button', { name: 'Start party' }).click();
	await expect(root.getByRole('heading', { name: 'Your party' })).toBeVisible();
	await ana.goto(app);
	await ana.getByRole('region', { name: 'Party of root' }).getByRole('button', { name: 'Join' }).click();
	await plays(root, 'small');
	await plays(ana, 'audio');
	await openPlaying(root);
	await root.getByRole('slider', { name: 'Position' }).fill('30');
	await expect.poll(async () => (await audio(ana)).position).toBeGreaterThan(31);
	const position = (page: Page) =>
		page.evaluate(() => Date.now() - (window as never as { players: HTMLAudioElement[] }).players[0].currentTime * 1000);
	const apart: number[] = [];
	for (let n = 0; n < 10; n++) {
		const [a, b] = await Promise.all([position(root), position(ana)]);
		apart.push(Math.round(a - b));
		await root.waitForTimeout(150);
	}
	expect(Math.max(...apart.map(Math.abs)), `${apart} ms apart`).toBeLessThan(200);
});

test('replaces MP3 originals, and keeps FLAC ones', async ({ browser }) => {
	const encoders = String(spawnSync(FFMPEG, ['-v', 'error', '-encoders']).stdout);
	test.skip(!encoders.includes('libmp3lame'), 'This ffmpeg cannot make MP3 files.');
	test.setTimeout(60_000);
	const page = await newPage(browser);
	await watchAudio(page);
	await setUp(page);
	const wave = flac(melody(2, 44100, { seconds: 20 }), 44100);
	const encoded = spawnSync(FFMPEG, ['-v', 'error', '-i', '-', '-b:a', '320k', '-f', 'mp3', '-'], { input: wave, maxBuffer: 1e8 });
	expect(encoded.status, String(encoded.stderr)).toBe(0);
	await open(page, 'Add music');
	await page.getByLabel('Choose files').setInputFiles([
		{ name: '1.flac', mimeType: 'audio/flac', buffer: flac(melody(1, 44100, { seconds: 20 }), 44100) },
		{ name: '2.mp3', mimeType: 'audio/mpeg', buffer: encoded.stdout }
	]);
	await makeAlbum(page, 'Evening', 'Ana');
	for (const [index, title] of ['One', 'Two'].entries()) await page.getByLabel('Song title').nth(index).fill(title);
	const convert = page.getByLabel('Convert to Opus');
	const [lossless, lossy] = [page.getByLabel('Keep the FLAC originals'), page.getByLabel('Keep the MP3 originals')];
	await expect(convert).toBeChecked();
	await expect(lossless).toBeChecked();
	await expect(lossy).not.toBeChecked();
	await expect(page.getByText('The MP3 originals are deleted')).toBeVisible();
	await convert.scrollIntoViewIfNeeded();
	await shot(page, 'convert-upload');
	await expectFits(page);
	await convert.uncheck();
	await expect(lossless).toHaveCount(0);
	await expect(lossy).toHaveCount(0);
	await convert.check();
	await page.getByRole('button', { name: 'Add to library' }).click();
	await page.getByRole('status').getByRole('link', { name: 'Evening' }).click();
	await expect(page.getByRole('heading', { name: 'Evening' })).toBeVisible();
	await waitForCopies(page, 1);
	await expect(async () => {
		await page.reload();
		await expect(page.getByText('Opus 160')).toBeAttached({ timeout: 1000 });
	}).toPass({ timeout: 25_000 });
	await page.getByRole('button', { name: 'Two' }).first().click();
	await plays(page, 'audio');
	expect((await audio(page)).duration).toBeCloseTo(20, 0);
	await page.getByRole('button', { name: 'One' }).first().click();
	await plays(page, 'small');
	await choose(page, 'More for One', 'Play in high quality');
	await plays(page, 'audio');
});
