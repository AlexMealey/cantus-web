import { expect, test, type Page } from '@playwright/test';
import { addSongs, guest, heard, playsThrough, watchAudio } from './people';
import { expectFits, newPage, open, openPlaying, setUp, shot, useServer } from './server';

useServer();

const sample = (page: Page) =>
	page.evaluate(() => {
		const [audio] = (window as never as { players: HTMLAudioElement[] }).players;
		return { at: Date.now(), position: audio.currentTime * 1000, paused: audio.paused };
	});

async function apart(a: Page, b: Page) {
	const [one, two] = await Promise.all([sample(a), sample(b)]);
	return Math.abs(one.position - one.at - (two.position - two.at));
}

const player = (page: Page) => page.getByRole('region', { name: 'Player' });
const row = (page: Page, name: string) => page.getByRole('list', { name: 'Friends' }).getByRole('listitem', { name });
const evening = async (page: Page) => {
	await open(page, 'Home');
	await page.locator('main').getByRole('link', { name: 'Evening' }).click();
};

test('friends listen along until someone stops or plays something else', async ({ browser }) => {
	test.setTimeout(60_000);
	const root = await newPage(browser);
	await watchAudio(root);
	await setUp(root);
	await addSongs(root, { Short: 14, Long: 40, Other: 30 });
	const ana = await guest(browser, root, 'ana');
	await open(ana, 'Friends');
	await expect(row(ana, 'root')).toContainText('Not listening right now');
	await expect(ana.getByRole('button', { name: 'Listen along with root' })).toHaveCount(0);

	await evening(root);
	await root.getByRole('button', { name: 'Short' }).first().click();
	await expect(row(ana, 'root')).toContainText('Short · Ana', { timeout: 8000 });
	await expect(row(ana, 'root')).toContainText('Listening now');
	await expectFits(ana);
	await shot(ana, 'friends');

	// It starts where root is, and goes on with root's next song.
	await ana.getByRole('button', { name: 'Listen along with root' }).click();
	await expect(ana.getByRole('region', { name: 'Listening along' })).toContainText('Short');
	await expect.poll(async () => (await sample(ana)).paused).toBe(false);
	await expect.poll(() => apart(root, ana)).toBeLessThan(3000);
	await expectFits(ana);
	await shot(ana, 'friends-along');
	await open(root, 'Friends');
	await expect(root.getByText('ana listens along with you.')).toBeVisible({ timeout: 8000 });
	await expect(row(root, 'ana')).toContainText('Listening along with you');
	await expect(player(ana).getByText('Long')).toBeVisible({ timeout: 15_000 });
	await expect.poll(async () => (await sample(ana)).paused).toBe(false);
	await ana.waitForTimeout(500);
	playsThrough(await heard(ana));
	await expect.poll(() => apart(root, ana)).toBeLessThan(3000);

	await player(root).getByRole('button', { name: 'Pause' }).click();
	await expect.poll(async () => (await sample(ana)).paused).toBe(true);
	await player(root).getByRole('button', { name: 'Play' }).click();
	await expect.poll(async () => (await sample(ana)).paused).toBe(false);
	// Jumping is followed too.
	await player(root).getByRole('link').click();
	await root.getByRole('slider', { name: 'Position' }).fill('20');
	await expect.poll(async () => (await sample(ana)).position).toBeGreaterThan(20_000);
	await expect.poll(() => apart(root, ana)).toBeLessThan(3000);
	await openPlaying(ana);
	await expect(player(ana).getByRole('button', { name: 'Next' })).toBeDisabled();

	// All of the pill leads to the friends, except for its button.
	await open(ana, 'Home');
	const pill = ana.getByRole('status').filter({ hasText: 'Listening with root' });
	await shot(ana, 'pill');
	expect((await pill.boundingBox())!.height).toBeLessThanOrEqual(48);
	await pill.click({ position: { x: 8, y: 24 } });
	await expect(ana.getByRole('region', { name: 'Listening along' })).toBeVisible();
	await expect(pill).toBeHidden();
	await open(ana, 'Home');
	await pill.getByRole('button', { name: 'Stop listening along' }).click();
	await expect(pill).toBeHidden();
	await expect(ana.getByRole('heading', { name: 'Hi, ana' })).toBeVisible();
	await open(ana, 'Friends');
	await ana.getByRole('button', { name: 'Listen along with root' }).click();
	await expect(ana.getByRole('region', { name: 'Listening along' })).toBeVisible();
	await open(ana, 'Home');
	await expect(pill).toBeVisible();

	// Playing something else ends it, without touching what root hears.
	await evening(ana);
	await ana.getByRole('button', { name: 'Other' }).first().click();
	await expect(player(ana).getByText('Other')).toBeVisible();
	await expect(ana.getByText('Listening with root')).toBeHidden();
	await expect.poll(async () => (await sample(ana)).paused).toBe(false);
	await openPlaying(ana);
	await expect(player(ana).getByRole('button', { name: 'Previous' })).toBeEnabled();
	expect((await sample(root)).paused).toBe(false);

	// Turning sharing off hides the song and ends it for those who listen along.
	await open(ana, 'Friends');
	await ana.getByRole('button', { name: 'Listen along with root' }).click();
	await expect(player(ana).getByText('Long')).toBeVisible();
	await open(root, 'Friends');
	const sharing = root.getByRole('switch', { name: 'Share what I listen to' });
	await sharing.click();
	await expect(ana.getByText('root stopped listening')).toBeVisible();
	await expect(player(ana)).toBeHidden();
	await expect(row(ana, 'root')).toContainText('Not listening right now');
	await root.reload();
	await expect(sharing).not.toBeChecked();
	await sharing.click();
	await expect(sharing).toBeChecked();

	// Closing the page counts as stopping.
	await evening(root);
	await root.getByRole('button', { name: 'Long' }).first().click();
	await ana.getByRole('button', { name: 'Listen along with root' }).click({ timeout: 8000 });
	await expect.poll(async () => (await sample(ana)).paused).toBe(false);
	await root.goto('about:blank');
	await expect(ana.getByText('root stopped listening')).toBeVisible();
});
