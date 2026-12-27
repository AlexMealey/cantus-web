import { expect, type Browser, type Page } from '@playwright/test';
import { flac, melody } from './flac';
import { newPage, open, openSettings, PASSWORD } from './server';

// For tests with several people and devices.

/** Something that can be heard, and the position in milliseconds when it happened */
export type Heard = { type: 'ratechange' | 'seeking' | 'pause' | 'playing' | 'ended'; position: number; duration: number };

/** Keeps hold of the audio elements, which are never part of the page, and notes what happens to them. */
export const watchAudio = (page: Page) =>
	page.addInitScript(() => {
		const { Audio } = window;
		const all: HTMLAudioElement[] = ((window as never as { players: HTMLAudioElement[] }).players = []);
		const heard: Heard[] = ((window as never as { heard: Heard[] }).heard = []);
		window.Audio = function () {
			const audio = new Audio();
			if (!all.length) {
				for (const type of ['ratechange', 'seeking', 'pause', 'playing', 'ended'] as const) {
					audio.addEventListener(type, () => heard.push({ type, position: audio.currentTime * 1000, duration: audio.duration * 1000 }));
				}
			}
			all.push(audio);
			return audio;
		} as never;
	});

/** What happened to the music since the last time this was asked */
export const heard = (page: Page) => page.evaluate(() => (window as never as { heard: Heard[] }).heard.splice(0));

/** One song has played to its end, and the next one from its start. */
export function playsThrough(events: Heard[]) {
	const end = events.findIndex(({ type }) => type === 'ended');
	expect(end, JSON.stringify(events)).toBeGreaterThanOrEqual(0);
	const after = events.slice(end + 1);
	expect(after.map(({ type }) => type), JSON.stringify(events)).toEqual(['playing']);
	expect(after[0].position).toBeLessThan(100);
}

export async function addSongs(page: Page, songs: Record<string, number>) {
	await open(page, 'Add music');
	const files = Object.values(songs).map((seconds, index) => ({
		name: `${index}.flac`, mimeType: 'audio/flac', buffer: flac(melody(index + 1, 44100, { seconds }), 44100)
	}));
	await page.getByLabel('Choose files').setInputFiles(files);
	await page.getByLabel('Album title').fill('Evening');
	await page.getByLabel('Album artists').fill('Ana');
	for (const [index, title] of Object.keys(songs).entries()) await page.getByLabel('Song title').nth(index).fill(title);
	await page.getByRole('button', { name: 'Add to library' }).click();
	await page.getByRole('status').getByRole('link', { name: 'Evening' }).click();
	await expect(page.getByRole('heading', { name: 'Evening' })).toBeVisible();
}

export async function guest(browser: Browser, admin: Page, name: string, prepare?: (page: Page) => Promise<unknown>) {
	await openSettings(admin, 'People');
	await admin.getByLabel('Who is it for?').fill(name);
	await admin.getByRole('button', { name: 'Create invite link' }).click();
	const link = await admin.getByLabel(`Invite link for ${name}`).inputValue();
	const page = await newPage(browser);
	await watchAudio(page);
	await prepare?.(page);
	await page.goto(link);
	await page.getByLabel('Username').fill(name);
	await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByRole('heading', { name: `Hi, ${name}` })).toBeVisible();
	return page;
}
