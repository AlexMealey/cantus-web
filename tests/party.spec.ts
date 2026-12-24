import { expect, test, type Browser, type Page } from '@playwright/test';
import { flac, melody } from './flac';
import { api, expectFits, newPage, open, PASSWORD, setUp, shot, useServer } from './server';

useServer();

/** Keeps hold of the audio elements, which are never part of the page. */
const watchAudio = (page: Page) =>
	page.addInitScript(() => {
		const { Audio } = window;
		const all: HTMLAudioElement[] = ((window as never as { players: HTMLAudioElement[] }).players = []);
		window.Audio = function () {
			const audio = new Audio();
			all.push(audio);
			return audio;
		} as never;
	});

type Sample = { at: number; position: number; paused: boolean; speed: number };
const sample = (page: Page) =>
	page.evaluate((): Sample => {
		const [audio] = (window as never as { players: HTMLAudioElement[] }).players;
		return { at: Date.now(), position: audio.currentTime * 1000, paused: audio.paused, speed: audio.playbackRate };
	});

/** Milliseconds between what two devices play at the same moment */
async function apart(a: Page, b: Page) {
	const [one, two] = await Promise.all([sample(a), sample(b)]);
	expect([one.paused, two.paused]).toEqual([false, false]);
	return Math.round(one.position - one.at - (two.position - two.at));
}

async function staysTogether(a: Page, b: Page, what: string) {
	const found: number[] = [];
	for (let n = 0; n < 12; n++) {
		found.push(await apart(a, b));
		await a.waitForTimeout(150);
	}
	if (process.env.SHOTS) console.log(`${test.info().project.name}, ${what}: ${found.join(' ')} ms apart`);
	expect(Math.max(...found.map(Math.abs)), `${what}: ${found}`).toBeLessThan(200);
}

/** Makes messages to and from the server slow, by different amounts in each direction. */
const slowDown = (page: Page, there: number, back: number) =>
	page.routeWebSocket(/\/socket$/, (socket) => {
		const server = socket.connectToServer();
		socket.onMessage((message) => void setTimeout(() => server.send(message), there));
		server.onMessage((message) => void setTimeout(() => socket.send(message), back));
	});

async function addSongs(page: Page, songs: Record<string, number>) {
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

async function guest(browser: Browser, admin: Page, name: string, prepare?: (page: Page) => Promise<unknown>) {
	await open(admin, 'People');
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

const player = (page: Page) => page.getByRole('region', { name: 'Player' });
const join = (page: Page) => page.getByRole('region', { name: 'Party of root' }).getByRole('button', { name: 'Join' }).click();

test('keeps devices together in spite of slow connections', async ({ browser }) => {
	test.setTimeout(60_000);
	const root = await newPage(browser);
	await watchAudio(root);
	await setUp(root);
	await addSongs(root, { Short: 9, Long: 40 });
	const ana = await guest(browser, root, 'ana', (page) => slowDown(page, 60, 180));

	await open(root, 'Home');
	await root.locator('main').getByRole('link', { name: 'Evening' }).click();
	await root.getByRole('button', { name: 'Play', exact: true }).first().click();
	await player(root).getByRole('link').click();
	await root.getByRole('button', { name: 'Start a listening party' }).click();
	await expect(root.getByRole('heading', { name: 'Your party' })).toBeVisible();
	await expect(player(root).getByRole('button', { name: 'Pause' })).toBeVisible();
	await ana.reload();
	await expect(ana.getByText('root is listening')).toBeVisible();
	await shot(ana, 'party-home');
	await join(ana);
	await expect(root.getByText('Listening party with 1 other')).toBeVisible();
	await expect(player(ana).getByText('Short')).toBeVisible();
	await expect.poll(async () => (await sample(ana)).paused).toBe(false);

	// The next song starts by itself.
	await expect(player(ana).getByText('Long')).toBeVisible({ timeout: 12_000 });
	await expect(player(root).getByText('Long')).toBeVisible();
	await root.waitForTimeout(1000);
	await staysTogether(root, ana, 'next song');

	await root.getByRole('slider', { name: 'Position' }).fill('20');
	await expect.poll(async () => (await sample(ana)).position).toBeGreaterThan(20_300);
	await staysTogether(root, ana, 'after a jump');

	// Something holds up one of them. It catches up by itself.
	const hold = (seconds: number) => ana.evaluate((by) => {
		(window as never as { players: HTMLAudioElement[] }).players[0].currentTime += by;
	}, seconds);
	await hold(-2);
	await expect.poll(async () => Math.abs(await apart(root, ana)), { timeout: 6000 }).toBeLessThan(100);
	await hold(0.2);
	await expect.poll(async () => Math.abs(await apart(root, ana)), { timeout: 6000 }).toBeLessThan(60);

	await player(root).getByRole('button', { name: 'Pause' }).click();
	await expect(player(ana).getByRole('button', { name: 'Play' })).toBeVisible();
	await expect.poll(async () => (await sample(ana)).position - (await sample(root)).position).toBeCloseTo(0, -2);
	await player(root).getByRole('button', { name: 'Play' }).click();
	await expect.poll(async () => (await sample(ana)).paused || (await sample(root)).paused).toBe(false);
	await staysTogether(root, ana, 'after a pause');
});

test('lets the host decide who controls the music', async ({ browser }) => {
	test.setTimeout(60_000);
	const root = await newPage(browser);
	await watchAudio(root);
	await setUp(root);
	await addSongs(root, { One: 30, Two: 30, Three: 30 });
	const ana = await guest(browser, root, 'ana');
	await open(root, 'Settings');
	await root.getByRole('link', { name: 'Listen together' }).last().click();
	await expect(root.getByText('No party is running right now.')).toBeVisible();
	await shot(root, 'party-none');
	await root.getByRole('button', { name: 'Start a listening party' }).click();
	await expect(root.getByText('Nothing is playing yet. Choose a song')).toBeVisible();
	await expect(root.getByText('nobody else is here yet')).toBeVisible();
	await ana.reload();
	await join(ana);
	await expect(ana.getByRole('status').getByText('Listening party')).toBeVisible();

	const album = async (page: Page) => {
		await open(page, 'Home');
		await page.locator('main').getByRole('link', { name: 'Evening' }).click();
	};
	// Ana cannot choose, but can stop listening for a while.
	await album(ana);
	await ana.getByRole('button', { name: 'Two' }).first().click();
	await expect(ana.getByText('root decides who can control this party.')).toBeVisible();
	await album(root);
	await root.getByRole('button', { name: 'One' }).first().click();
	await expect(player(ana).getByText('One')).toBeVisible();
	await expect(player(ana).getByRole('button', { name: 'Next' })).toBeDisabled();
	await expect(player(ana).getByRole('slider', { name: 'Position' })).toBeDisabled();
	await expect.poll(async () => (await sample(ana)).paused).toBe(false);
	await player(ana).getByRole('button', { name: 'Pause' }).click();
	await expect(ana.getByText('Paused on this device.')).toBeVisible();
	expect((await sample(ana)).paused).toBe(true);
	expect((await sample(root)).paused).toBe(false);
	await ana.getByRole('button', { name: 'Listen again' }).click();
	await expect.poll(async () => (await sample(ana)).paused).toBe(false);
	await expect.poll(async () => Math.abs(await apart(root, ana))).toBeLessThan(200);

	// With control, both change the same queue.
	await root.getByRole('link', { name: 'Listening party' }).click();
	await root.getByLabel('Role of ana').selectOption('control');
	await expectFits(root);
	await shot(root, 'party-host');
	await expect(player(ana).getByRole('button', { name: 'Next' })).toBeEnabled();
	await player(ana).getByRole('button', { name: 'Next' }).click();
	await expect(player(root).getByText('Two')).toBeVisible();
	await ana.getByRole('button', { name: 'More for One' }).click();
	await ana.getByRole('dialog').getByRole('button', { name: 'Play next' }).click();
	await player(root).getByRole('link').click();
	const titles = root.locator('main ol .title');
	await expect(titles).toHaveText(['One', 'Two', 'One', 'Three']);
	await root.getByRole('button', { name: 'More for Three' }).click();
	await root.getByRole('dialog').getByRole('button', { name: 'Move to top' }).click();
	await expect(titles).toHaveText(['Three', 'One', 'Two', 'One']);
	await shot(root, 'party-playing');

	// A reload is a short interruption: root comes back as the host.
	await root.reload();
	await open(root, 'Home');
	await root.getByRole('region', { name: 'Party of root' }).getByRole('button', { name: 'Join' }).click();
	await root.getByRole('link', { name: 'Listening party' }).click();
	await expect(root.getByRole('heading', { name: 'Your party' })).toBeVisible();

	await root.getByRole('button', { name: 'Leave' }).click();
	await expect(root.getByRole('heading', { name: 'Listen together' })).toBeVisible();
	await expect(player(root)).toBeHidden();
	await ana.getByRole('link', { name: 'Listening party' }).click();
	await expect(ana.getByRole('heading', { name: 'Your party' })).toBeVisible();
	await ana.getByRole('button', { name: 'End for everyone' }).click();
	await ana.getByRole('button', { name: 'End party' }).click();
	await expect(ana.getByText('The party is over')).toBeVisible();
	await expect(player(ana)).toBeHidden();
	// Afterwards the player is one's own again.
	await album(root);
	await root.getByRole('button', { name: 'Two' }).first().click();
	await expect(player(root).getByRole('button', { name: 'Next' })).toBeEnabled();
	expect(await root.evaluate((url) => fetch(url).then((r) => r.status), `${api}/api/v1/parties`)).toBe(401);
});

test('reconnects after a lost connection', async ({ browser }) => {
	const root = await newPage(browser);
	await watchAudio(root);
	let drop = () => {};
	let refuse = false;
	await root.routeWebSocket(/\/socket$/, (socket) => {
		if (refuse) return void socket.close();
		socket.connectToServer();
		drop = () => void socket.close();
	});
	await setUp(root);
	await addSongs(root, { One: 30 });
	await root.getByRole('button', { name: 'One' }).first().click();
	await player(root).getByRole('link').click();
	await root.getByRole('button', { name: 'Start a listening party' }).click();
	await expect(root.getByText('nobody else is here yet')).toBeVisible();
	await expect.poll(async () => (await sample(root)).paused).toBe(false);
	refuse = true;
	drop();
	await expect(root.getByText('connecting…')).toBeVisible();
	// The music goes on meanwhile.
	expect((await sample(root)).paused).toBe(false);
	refuse = false;
	await expect(root.getByText('nobody else is here yet')).toBeVisible();
	await expect(root.getByRole('heading', { name: 'Your party' })).toBeVisible();
	expect((await sample(root)).paused).toBe(false);
});
