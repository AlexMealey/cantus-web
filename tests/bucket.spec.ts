import { spawnSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { flac, melody } from './flac';
import { guest, watchAudio } from './people';
import { app, expectFits, makeAlbum, newPage, open, setUp, shot, useServer } from './server';

// Music in a bucket. Needs ffmpeg with libopus on this computer, or its path in CANTUS_TEST_FFMPEG.
const FFMPEG = process.env.CANTUS_TEST_FFMPEG ?? 'ffmpeg';
test.skip(spawnSync(FFMPEG, ['-version']).status !== 0, 'No ffmpeg. Set CANTUS_TEST_FFMPEG to its path.');

/** Just enough of S3, on another origin than the app. */
const files = new Map<string, { type: string; data: Buffer }>();
let bucket: Server;
test.beforeAll(async () => {
	bucket = createServer(async (request, reply) => {
		const { pathname: path, searchParams } = new URL(request.url!, 'http://bucket');
		reply.setHeader('Access-Control-Allow-Origin', '*');
		if (request.method === 'PUT') {
			const parts: Buffer[] = [];
			for await (const part of request) parts.push(part);
			files.set(path, { type: request.headers['content-type'] ?? '', data: Buffer.concat(parts) });
			return reply.end();
		}
		if (request.method === 'DELETE') return files.delete(path), reply.writeHead(204).end();
		if (searchParams.has('list-type')) return reply.end('<ListBucketResult></ListBucketResult>');
		const file = files.get(path);
		if (!file) return reply.writeHead(404).end();
		const range = /bytes=(\d+)-(\d*)/.exec(request.headers.range ?? '');
		const end = range?.[2] ? Number(range[2]) + 1 : file.data.length;
		const data = file.data.subarray(Number(range?.[1] ?? 0), end);
		const about = { 'Content-Type': file.type, 'Content-Length': data.length, 'Accept-Ranges': 'bytes' };
		if (range) reply.writeHead(206, { ...about, 'Content-Range': `bytes ${range[1]}-${end - 1}/${file.data.length}` });
		else reply.writeHead(200, about);
		reply.end(request.method === 'HEAD' ? undefined : data);
	});
	await new Promise<void>((resolve) => bucket.listen(0, '127.0.0.1', resolve));
});
test.afterAll(() => void bucket.close());
test.beforeEach(() => files.clear());

useServer(() => ({
	CANTUS_FFMPEG: FFMPEG,
	CANTUS_S3_ENDPOINT: `http://127.0.0.1:${(bucket.address() as AddressInfo).port}`,
	CANTUS_S3_REGION: 'auto', CANTUS_S3_BUCKET: 'music', CANTUS_S3_ACCESS_KEY: 'key', CANTUS_S3_SECRET_KEY: 'secret'
}));

const stored = () => [...files.keys()].map((path) => path.split('.').pop()).sort();

async function addSong(page: Page, keep: boolean, seconds = 20) {
	await open(page, 'Add music');
	const song = flac(melody(1, 44100, { seconds }), 44100);
	await page.getByLabel('Choose files').setInputFiles({ name: 'one.flac', mimeType: 'audio/flac', buffer: song });
	await makeAlbum(page, 'Evening', 'Ana');
	await page.getByLabel('Song title').fill('One');
	const box = page.getByLabel('Keep the FLAC originals');
	await expect(box).toBeChecked();
	await expect(page.getByLabel('Keep the MP3 originals')).toHaveCount(0);
	await expect(page.getByText('cannot be undone')).toHaveCount(0);
	if (!keep) {
		await box.uncheck();
		await expect(page.getByText('The FLAC originals are deleted')).toBeVisible();
	}
	await box.scrollIntoViewIfNeeded();
	await shot(page, 'bucket-upload');
	await expectFits(page);
	await page.getByRole('button', { name: 'Add to library' }).click();
	await page.getByRole('status').getByRole('link', { name: 'Evening' }).click();
	await expect(page.getByRole('heading', { name: 'Evening' })).toBeVisible();
}

const audio = (page: Page) =>
	page.evaluate(() => {
		const [{ src, currentTime, paused, duration }] = (window as never as { players: HTMLAudioElement[] }).players;
		return { kind: /media\/(\w+)\//.exec(src)?.[1] ?? 'download', plays: !paused && currentTime > 0, duration };
	});

test('keeps only Opus, and plays and downloads it from the bucket', async ({ browser }) => {
	test.setTimeout(60_000);
	const page = await newPage(browser);
	await watchAudio(page);
	await setUp(page);
	await addSong(page, false);
	// This page still describes the original, which is about to go. Phones hide that.
	await expect(page.getByText('FLAC 16/44.1')).toBeAttached();
	await expect.poll(stored, { timeout: 25_000 }).toEqual(['opus']);
	await expect(async () => {
		const other = await page.context().newPage();
		await other.goto(page.url());
		await expect(other.getByText('Opus 160')).toBeAttached({ timeout: 2000 }).finally(() => other.close());
	}).toPass({ timeout: 10_000 });

	await page.getByRole('button', { name: 'Download', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Downloaded', exact: true })).toBeVisible();
	await page.reload();
	await expect(page.getByText('Opus 160')).toBeAttached();
	await expect(page.getByRole('button', { name: 'Downloaded', exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'One' }).first().click();
	await expect.poll(() => audio(page)).toMatchObject({ kind: 'download', plays: true });
	expect((await audio(page)).duration).toBeCloseTo(20, 1);

	// Another device streams it.
	const album = page.url();
	const other = await guest(browser, page, 'ana');
	await other.goto(album);
	await other.getByRole('button', { name: 'One' }).first().click();
	await expect.poll(() => audio(other)).toMatchObject({ kind: 'audio', plays: true });
	expect((await audio(other)).duration).toBeCloseTo(20, 1);
	await other.evaluate(() => ((window as never as { players: HTMLAudioElement[] }).players[0].currentTime = 12));
	await expect.poll(() => other.evaluate(() => (window as never as { players: HTMLAudioElement[] }).players[0].currentTime)).toBeGreaterThan(12.2);
});

test('keeps FLAC originals unless someone unticks that', async ({ browser }) => {
	test.setTimeout(60_000);
	const page = await newPage(browser);
	await watchAudio(page);
	await setUp(page);
	await addSong(page, true);
	await expect.poll(stored, { timeout: 25_000 }).toEqual(['flac', 'opus']);
	await page.reload();
	await expect(page.getByText('FLAC 16/44.1 → Opus')).toBeAttached();
	await page.getByRole('button', { name: 'One' }).first().click();
	await expect.poll(() => audio(page)).toMatchObject({ kind: 'small', plays: true });
	await page.locator('main').getByRole('button', { name: 'More for One', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Play in high quality', exact: true }).click();
	await expect.poll(() => audio(page)).toMatchObject({ kind: 'audio', plays: true });
});

test('goes on with a song that is converted while it plays', async ({ browser }) => {
	test.setTimeout(60_000);
	const page = await newPage(browser);
	await watchAudio(page);
	await setUp(page);
	// Too long for the browser to load all of it at once
	await addSong(page, false, 400);
	await page.getByRole('button', { name: 'One' }).first().click();
	await expect.poll(() => audio(page)).toMatchObject({ kind: 'audio', plays: true });
	await page.evaluate(() => {
		const { players, errors } = Object.assign(window as never as { players: HTMLAudioElement[]; errors: number }, { errors: 0 });
		players[0].addEventListener('error', () => ((window as never as { errors: number }).errors = errors + 1));
	});
	await expect.poll(stored, { timeout: 30_000 }).toEqual(['opus']);
	await page.waitForTimeout(500);
	// These parts have to come from the server.
	for (const place of [200, 350]) {
		await page.evaluate((at) => ((window as never as { players: HTMLAudioElement[] }).players[0].currentTime = at), place);
		await expect.poll(() => page.evaluate(() => (window as never as { players: HTMLAudioElement[] }).players[0].currentTime)).toBeGreaterThan(place + 0.5);
	}
	expect(await page.evaluate(() => (window as never as { errors: number }).errors)).toBe(0);
	await expect(page.getByText('This song could not be played.')).toHaveCount(0);
});
