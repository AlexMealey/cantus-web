import { expect, test, type Page } from '@playwright/test';
import { addSongs, guest, heard, playsThrough, watchAudio } from './people';
import { api, expectFits, newPage, openQueue, open, openPlaying, setUp, shot, useServer } from './server';

useServer();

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

async function staysTogether(a: Page, b: Page, what: string, limit: number) {
	const found: number[] = [];
	for (let n = 0; n < 12; n++) {
		found.push(await apart(a, b));
		await a.waitForTimeout(150);
	}
	if (process.env.SHOTS) console.log(`${test.info().project.name}, ${what}: ${found.join(' ')} ms apart`);
	expect(Math.max(...found.map(Math.abs)), `${what}: ${found}`).toBeLessThan(limit);
}

/** Makes messages to and from the server slow, by different amounts in each direction. */
const slowDown = (page: Page, there: number, back: number) =>
	page.routeWebSocket(/\/socket$/, (socket) => {
		const server = socket.connectToServer();
		socket.onMessage((message) => void setTimeout(() => server.send(message), there));
		server.onMessage((message) => void setTimeout(() => socket.send(message), back));
	});

/** A connection whose answers are slow at first. The estimate of the server's clock changes once they are not. */
const settleDown = (page: Page) =>
	page.routeWebSocket(/\/socket$/, (socket) => {
		const server = socket.connectToServer();
		const opened = Date.now();
		socket.onMessage((message) => server.send(message));
		server.onMessage((message) => void setTimeout(() => socket.send(message), Date.now() - opened < 3000 ? 300 : 0));
	});

async function startParty(page: Page) {
	await page.getByRole('button', { name: 'Start a listening party' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Start party' }).click();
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
	await startParty(root);
	await expect(root.getByRole('heading', { name: 'Your party' })).toBeVisible();
	await expect(player(root).getByRole('button', { name: 'Pause' })).toBeVisible();
	await ana.reload();
	await expect(ana.getByText('root is listening')).toBeVisible();
	await shot(ana, 'party-home');
	await join(ana);
	await expect(root.getByText('Listening party with 1 other')).toBeVisible();
	await expect(player(ana).getByText('Short')).toBeVisible();
	await expect.poll(async () => (await sample(ana)).paused).toBe(false);

	await staysTogether(root, ana, 'joined', 1000);

	// The next song starts by itself. Whoever is behind plays the first one to its end, and may stay behind.
	await expect(player(ana).getByText('Long')).toBeVisible({ timeout: 12_000 });
	await expect(player(root).getByText('Long')).toBeVisible();
	await root.waitForTimeout(1000);
	for (const page of [root, ana]) playsThrough(await heard(page));
	await staysTogether(root, ana, 'next song', 1000);

	await openPlaying(root);
	await root.getByRole('slider', { name: 'Position' }).fill('20');
	await expect.poll(async () => (await sample(ana)).position).toBeGreaterThan(20_300);
	await staysTogether(root, ana, 'after a jump', 200);

	// Something holds up one of them. It catches up by itself.
	const hold = (seconds: number) => ana.evaluate((by) => {
		(window as never as { players: HTMLAudioElement[] }).players[0].currentTime += by;
	}, seconds);
	await hold(-2);
	await expect.poll(async () => Math.abs(await apart(root, ana)), { timeout: 6000 }).toBeLessThan(400);
	// Nobody minds a small difference, but a correction could be heard.
	await hold(0.2);
	await ana.waitForTimeout(300);
	await heard(ana);
	await ana.waitForTimeout(3000);
	expect(await heard(ana)).toEqual([]);

	await player(root).getByRole('button', { name: 'Pause' }).click();
	await expect(player(ana).getByRole('button', { name: 'Play' })).toBeVisible();
	await expect.poll(async () => (await sample(ana)).position - (await sample(root)).position).toBeCloseTo(0, -2);
	await player(root).getByRole('button', { name: 'Play' }).click();
	await expect.poll(async () => (await sample(ana)).paused || (await sample(root)).paused).toBe(false);
	await staysTogether(root, ana, 'after a pause', 400);
});

test('leaves music alone while it plays', async ({ browser }) => {
	test.setTimeout(60_000);
	const root = await newPage(browser);
	await watchAudio(root);
	await settleDown(root);
	await setUp(root);
	await addSongs(root, { Long: 60 });
	const ana = await guest(browser, root, 'ana', settleDown);
	await open(root, 'Home');
	await root.locator('main').getByRole('link', { name: 'Evening' }).click();
	await root.getByRole('button', { name: 'Play', exact: true }).first().click();
	await player(root).getByRole('link').click();
	await startParty(root);
	await expect(root.getByRole('heading', { name: 'Your party' })).toBeVisible();
	await ana.reload();
	await join(ana);
	for (const page of [root, ana]) await expect.poll(async () => (await sample(page)).paused).toBe(false);
	// Both have only just started, and learn more about the server's clock from now on.
	await root.waitForTimeout(500);
	await Promise.all([heard(root), heard(ana)]);
	await root.waitForTimeout(15_000);
	expect(await heard(root), 'host').toEqual([]);
	expect(await heard(ana), 'guest').toEqual([]);
	expect(Math.abs(await apart(root, ana))).toBeLessThan(1000);
});

test('lets the host decide who controls the music', async ({ browser }) => {
	test.setTimeout(60_000);
	const root = await newPage(browser);
	await watchAudio(root);
	await setUp(root);
	await addSongs(root, { One: 30, Two: 30, Three: 30 });
	const ana = await guest(browser, root, 'ana');
	await open(root, 'Friends');
	await expect(root.getByText('No party is running right now.')).toBeVisible();
	await shot(root, 'party-none');
	await startParty(root);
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
	await openPlaying(ana);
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
	if (test.info().project.name === 'phone') await openQueue(ana);
	await ana.getByRole('button', { name: 'More for One' }).click();
	await ana.getByRole('dialog').getByRole('button', { name: 'Play next' }).click();
	await player(root).getByRole('link').click();
	await openQueue(root);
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
	await expect(root.getByRole('heading', { name: 'Friends', level: 1 })).toBeVisible();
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
	await openPlaying(root);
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
	await startParty(root);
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
