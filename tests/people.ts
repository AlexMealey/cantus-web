import { expect, type Browser, type Page } from '@playwright/test';
import { flac, melody } from './flac';
import { newPage, open, openSettings, PASSWORD } from './server';

// For tests with several people and devices.

/** Keeps hold of the audio elements, which are never part of the page. */
export const watchAudio = (page: Page) =>
	page.addInitScript(() => {
		const { Audio } = window;
		const all: HTMLAudioElement[] = ((window as never as { players: HTMLAudioElement[] }).players = []);
		window.Audio = function () {
			const audio = new Audio();
			all.push(audio);
			return audio;
		} as never;
	});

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
