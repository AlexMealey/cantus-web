// Draws the pictures in the README: `pnpm build && pnpm showcase`. Everything in them is made up.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { flac, melody } from '../tests/flac';
import { guest } from '../tests/people';
import { newPage, open, setUp, useServer } from '../tests/server';
import { ALBUMS, coverOf, LYRICS } from './demo';

const SHOTS = 'test-results/showcase';
const IMAGES = 'docs/images';
/** For drawings: phones would lay the page out wider than it is. */
const FLAT = { isMobile: false, hasTouch: false };
mkdirSync(SHOTS, { recursive: true });
useServer(() => ({ CANTUS_SERVER_NAME: 'Family music' }));

/** Twenty seconds of music, repeated: much faster than making up whole songs. */
function song(seed: number, seconds: number, tags: Record<string, string>) {
	const part = melody(seed, 44100, { seconds: 20 });
	const samples = new Float32Array(seconds * 44100);
	for (let i = 0; i < samples.length; i++) samples[i] = part[i % part.length];
	return flac(samples, 44100, tags);
}

async function addMusic(page: Page) {
	const covers = await page.context().browser()!.newPage({ ...FLAT, viewport: { width: 800, height: 800 }, deviceScaleFactor: 1 });
	// The newest is shown first.
	for (const [index, album] of [...ALBUMS.entries()].reverse()) {
		await covers.setContent(`<style>body { margin: 0 } svg { display: block }</style>${coverOf(album)}`);
		const cover = await covers.screenshot();
		await open(page, 'Add music');
		const files = album.songs.map(([title, seconds], number) => {
			const path = join(SHOTS, `${index}-${number}.flac`);
			writeFileSync(path, song(index * 20 + number + 1, seconds, {
				TITLE: title, ARTIST: album.artist, ALBUMARTIST: album.artist, ALBUM: album.title, DATE: `${album.year}`, GENRE: album.genre,
				TRACKNUMBER: `${number + 1}`, ...(title === 'Slow Tide' && { LYRICS })
			}));
			return path;
		});
		await page.getByLabel('Choose files').setInputFiles(files);
		const form = page.getByRole('form', { name: album.title });
		await form.getByLabel('Add cover').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: cover });
		await expect(form.getByRole('img', { name: 'Cover' })).toBeVisible();
		await form.getByRole('button', { name: 'Add to library' }).click();
		await expect(page.getByRole('status').getByRole('link', { name: album.title })).toBeVisible({ timeout: 60_000 });
		for (const file of files) rmSync(file);
	}
	await covers.close();
}

const main = (page: Page) => page.locator('main');
async function openAlbum(page: Page, title: string) {
	await open(page, 'Home');
	await main(page).getByRole('link', { name: title }).last().click();
	await expect(page.getByRole('heading', { name: title })).toBeVisible();
}
async function play(page: Page, album: string, title: string) {
	await openAlbum(page, album);
	await main(page).locator('ol').getByRole('button', { name: title }).first().click();
	await expect(page.getByRole('region', { name: 'Player' }).getByText(title).first()).toBeVisible();
}
async function shoot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await page.waitForTimeout(1200);
	await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

test('photographs the app', async ({ browser }) => {
	const robin = await newPage(browser);
	await setUp(robin, 'robin');
	await addMusic(robin);

	// Friends, each with music of their own
	const friends = [['lena', 'Low Orbit', 'Apogee'], ['jonas', 'Night Bus', 'Last Stop'], ['ana', 'Saltwater Radio', 'Pier Nine'], ['theo', 'Fig Tree', 'Garden Wall']];
	for (const [name, album, title] of friends) await play(await guest(browser, robin, name), album, title);

	// A playlist from several albums
	for (const [album, title] of [['Low Orbit', 'Low Orbit'], ['Saltwater Radio', 'Long Wave'], ['Paper Lanterns', 'Kite Season'], ['Night Bus', 'Night Bus'], ['Small Weather', 'Light Rain'], ['Fig Tree', 'Garden Wall'], ['Tangerine Static', 'Tangerine'], ['Copper Hours', 'Copper Hours']]) {
		await openAlbum(robin, album);
		await robin.getByRole('button', { name: `More for ${title}` }).click();
		await robin.getByRole('dialog').getByRole('button', { name: 'Add to playlist…', exact: true }).click();
		const dialog = robin.getByRole('dialog');
		const known = dialog.getByRole('button', { name: 'Long drives' });
		if (album === 'Low Orbit') {
			await dialog.getByLabel('New playlist name').fill('Long drives');
			await dialog.getByRole('button', { name: 'Create' }).click();
		} else await known.click();
		await expect(dialog).toBeHidden();
	}

	await expect(robin.getByText('Added to Long drives')).toBeHidden();
	await open(robin, 'Friends');
	await expect(main(robin).getByText('Listening now')).toHaveCount(4, { timeout: 15_000 });
	await shoot(robin, 'friends');
	await open(robin, 'Playlists');
	await main(robin).getByRole('link', { name: 'Long drives' }).click();
	await expect(main(robin).locator('ol .title')).toHaveCount(8);
	await shoot(robin, 'playlist');

	for (const [album, title] of [['Fig Tree', 'Fig Tree'], ['Low Orbit', 'Apogee'], ['Night Bus', 'Night Bus'], ['Saltwater Radio', 'Long Wave'], ['Paper Lanterns', 'Slow Tide']]) await play(robin, album, title);
	await shoot(robin, 'album');
	await robin.getByRole('link', { name: 'Now playing: Slow Tide' }).click();
	const position = robin.getByRole('slider', { name: 'Position' });
	await position.fill('76');
	await shoot(robin, 'playing');
	await robin.getByRole('button', { name: 'Back', exact: true }).click();
	await open(robin, 'Home');
	await robin.getByRole('button', { name: 'Open navigation' }).click();
	await shoot(robin, 'home');

	await robin.setViewportSize({ width: 1440, height: 900 });
	await shoot(robin, 'home-desktop');
	await robin.getByRole('link', { name: 'Now playing: Slow Tide' }).click();
	await robin.getByRole('button', { name: 'Lyrics', exact: true }).click();
	await shoot(robin, 'playing-desktop');
});

/** Where the middle of each phone is, in the picture's 1504 × 1128, and how far it is turned */
const PHONES: [string, number, number, number][] = [
	['album', 104, 353, -15],
	['playing', 1407, 773, -15],
	['friends', 69, 1191, 75],
	['playlist', 1430, -58, -105],
	['home', 752, 573, -15]
];
const picture = (name: string) => `data:image/png;base64,${readFileSync(join(SHOTS, `${name}.png`)).toString('base64')}`;

/** Chromium is the only program here that can write WebP. */
async function save(page: Page, png: string, name: string, quality: number) {
	const webp = await page.evaluate(async ([source, quality]) => {
		const image = new Image();
		image.src = source as string;
		await image.decode();
		const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
		canvas.getContext('2d')!.drawImage(image, 0, 0);
		return canvas.toDataURL('image/webp', quality as number).split(',')[1];
	}, [png, quality] as const);
	writeFileSync(join(IMAGES, `${name}.webp`), Buffer.from(webp, 'base64'));
}

test('arranges the phones', async ({ browser }) => {
	const page = await browser.newPage({ ...FLAT, viewport: { width: 1504, height: 1128 }, deviceScaleFactor: 2 });
	await page.setContent(`<style>
		body { margin: 0; height: 100vh; overflow: hidden; position: relative; background:
			radial-gradient(26% 24% at 27% 0%, #ffd9ec99, transparent),
			radial-gradient(42% 46% at 40% 0%, #e2487fb0, transparent),
			radial-gradient(48% 52% at 6% 78%, #6d5ce680, transparent),
			radial-gradient(46% 42% at 62% 100%, #a32c7480, transparent),
			radial-gradient(40% 46% at 100% 28%, #4b3fb070, transparent), #0b0912; }
		img { position: absolute; width: 420px; height: 897px; margin: -448.5px -210px; border-radius: 58px;
			outline: 1.5px solid #ffffff38; outline-offset: -1px; box-shadow: 0 30px 70px #05030ccc, 0 6px 20px #05030c99; }
	</style>${PHONES.map(([name, x, y, turn]) => `<img src="${picture(name)}" style="left:${x}px;top:${y}px;rotate:${turn}deg">`).join('')}`);
	await page.waitForFunction(() => [...document.images].every((image) => image.complete));
	await save(page, `data:image/png;base64,${(await page.screenshot()).toString('base64')}`, 'showcase', 0.86);
	for (const name of ['home-desktop', 'playing-desktop']) await save(page, picture(name), name, 0.84);
});
