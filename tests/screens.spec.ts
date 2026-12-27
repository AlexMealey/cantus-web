import { expect, test, type Page } from '@playwright/test';
import { addSongs, guest, watchAudio } from './people';
import { expectFits, newPage, openQueue, open, openPlaying, PASSWORD, setUp, shot, useServer, api, app } from './server';

useServer();

/** Whether this device makes a sound, and at which volume */
const heard = (page: Page) =>
	page.evaluate(() => {
		const all = (window as never as { players: HTMLAudioElement[] }).players;
		const on = all.find((audio) => !audio.paused);
		return { count: all.filter((audio) => audio.src).length, playing: !!on, volume: on?.volume };
	});
const player = (page: Page) => page.getByRole('region', { name: 'Player' });

test('a phone steers the record player on another device, and guests add songs', async ({ browser }) => {
	test.setTimeout(60_000);
	const tv = await newPage(browser);
	await watchAudio(tv);
	await setUp(tv);
	await addSongs(tv, { One: 30, Two: 30, Three: 30 });
	const ana = await guest(browser, tv, 'ana');

	// Root's television
	await open(tv, 'Home');
	await tv.locator('main').getByRole('link', { name: 'Evening' }).click();
	await tv.getByRole('button', { name: 'One' }).first().click();
	await tv.getByRole('link', { name: 'Now playing: One' }).click();
	await openQueue(tv);
	await tv.getByRole('switch', { name: 'Autoplay' }).check();
	await tv.getByRole('button', { name: 'Record view' }).click();
	await tv.getByRole('button', { name: 'Use as a screen' }).click();
	const share = tv.getByRole('dialog', { name: 'Use as a screen' });
	await share.getByLabel('Name').fill('TV');
	await share.getByRole('checkbox', { name: 'ana' }).check();
	await shot(tv, 'screen-share');
	await share.getByRole('button', { name: 'Share screen' }).click();
	await expect(share).toBeHidden();
	await expect(tv.getByRole('heading', { name: 'One' })).toBeVisible();
	await expect.poll(async () => (await heard(tv)).playing).toBe(true);

	// Root's phone
	const phone = await newPage(browser);
	await watchAudio(phone);
	await phone.goto(app);
	await phone.getByLabel('Server address').fill(api);
	await phone.getByRole('button', { name: 'Connect' }).click();
	await phone.getByLabel('Username').fill('root');
	await phone.getByLabel('Password', { exact: true }).fill(PASSWORD);
	await phone.getByRole('button', { name: 'Sign in' }).click();
	await phone.getByRole('region', { name: 'Screen TV' }).getByRole('button', { name: 'Control' }).click();
	await expect(phone.getByRole('heading', { name: 'TV' })).toBeVisible();
	await expect(player(phone).getByText('One')).toBeVisible();
	await expectFits(phone);
	await shot(phone, 'screen-control');
	await openPlaying(phone);
	await player(phone).getByRole('button', { name: 'Next' }).click();
	await expect(tv.getByRole('heading', { name: 'Two' })).toBeVisible();
	await player(phone).getByRole('button', { name: 'Pause' }).click();
	await expect.poll(async () => (await heard(tv)).playing).toBe(false);
	await player(phone).getByRole('button', { name: 'Play' }).click();
	await expect.poll(async () => (await heard(tv)).playing).toBe(true);
	await player(phone).getByRole('slider', { name: 'Volume' }).fill('0.5');
	await expect.poll(async () => (await heard(tv)).volume).toBe(0.25);
	await shot(phone, 'screen-playing');
	expect(await heard(phone)).toEqual({ count: 0, playing: false });

	// Ana is invited: she can add songs, nothing else.
	await open(ana, 'Search');
	await expect(ana.getByRole('heading', { name: 'Search' })).toBeVisible();
	await ana.reload();
	const invitation = ana.getByRole('region', { name: 'Invitation' });
	await expect(invitation.getByText('root lets you add music on “TV”.')).toBeVisible();
	await shot(ana, 'screen-invitation');
	await invitation.getByRole('button', { name: 'Open' }).click();
	await expect(ana.getByText('Add songs to the queue of root’s screen')).toBeVisible();
	await openPlaying(ana);
	await expect(player(ana).getByRole('button', { name: 'Next' })).toBeDisabled();
	await open(ana, 'Home');
	await ana.locator('main').getByRole('link', { name: 'Evening' }).click();
	await ana.getByRole('button', { name: 'More for One' }).click();
	const menu = ana.getByRole('dialog');
	await expect(menu.getByRole('button', { name: 'Play next' })).toBeHidden();
	await expect(menu.getByRole('button', { name: 'Song radio' })).toBeHidden();
	await menu.getByRole('button', { name: 'Add to queue' }).click();
	await expect(ana.getByText('Added to the queue')).toBeVisible();
	if (test.info().project.name !== 'phone') await player(phone).getByRole('link').click();
	await openQueue(phone);
	await expect(phone.locator('main ol .title')).toHaveText(['One', 'Two', 'Three', 'One']);
	await player(ana).getByRole('button', { name: 'Pause' }).click();
	await expect(ana.getByText('root decides the rest.')).toBeVisible();

	// With Autoplay, the screen finds more by itself.
	await phone.getByRole('button', { name: 'More for Three' }).click();
	await phone.getByRole('dialog').getByRole('button', { name: 'Remove from queue' }).click();
	await expect(phone.locator('main ol .title')).toHaveText(['One', 'Two', 'One', 'Three']);

	// A locked screen still listens to phones.
	await tv.mouse.move(300, 300);
	await tv.getByRole('button', { name: 'Lock' }).click();
	const lock = tv.getByRole('dialog', { name: 'Lock this screen' });
	await lock.getByLabel('Choose a PIN').fill('2468');
	await lock.getByRole('button', { name: 'Lock' }).click();
	await player(phone).getByRole('button', { name: 'Previous' }).click();
	await expect(tv.getByRole('heading', { name: 'One' })).toBeVisible();
	await tv.keyboard.press('Escape');
	await tv.mouse.click(300, 300);
	await tv.getByRole('button', { name: 'Unlock' }).click();
	await tv.getByLabel('PIN').fill('2468');
	await tv.getByRole('dialog').getByRole('button', { name: 'Unlock' }).click();
	await player(phone).getByRole('button', { name: 'Next' }).click();
	await expect(tv.getByRole('heading', { name: 'Two' })).toBeVisible();

	// The television reloads, for example after a power cut, and goes on where it was.
	await tv.reload();
	await expect(tv.getByRole('heading', { name: 'Two' })).toBeVisible();
	await tv.mouse.click(200, 200);
	await expect.poll(async () => (await heard(tv)).playing).toBe(true);
	await tv.getByRole('button', { name: 'Use as a screen' }).click();
	await tv.getByRole('dialog').getByRole('button', { name: 'Stop sharing' }).click();
	await expect(phone.getByText('The screen is no longer shared')).toBeVisible();
	await expect.poll(async () => (await heard(tv)).playing).toBe(true);
	await expect(tv.getByRole('heading', { name: 'Two' })).toBeVisible();
	await expect(player(phone)).toBeHidden();
});

test('only invited people see a private party', async ({ browser }) => {
	const root = await newPage(browser);
	await setUp(root);
	const ana = await guest(browser, root, 'ana');
	const ben = await guest(browser, root, 'ben');
	await root.goto(`${app}/friends`);
	await root.getByRole('button', { name: 'Start a listening party' }).click();
	const dialog = root.getByRole('dialog', { name: 'Start a listening party' });
	await dialog.getByRole('switch', { name: 'Private' }).check();
	await dialog.getByRole('checkbox', { name: 'ana' }).check();
	await shot(root, 'party-start');
	await dialog.getByRole('button', { name: 'Start party' }).click();
	await expect(root.getByRole('heading', { name: 'Your party' })).toBeVisible();
	await expect(root.getByRole('checkbox', { name: 'ana' })).toBeChecked();
	await shot(root, 'party-private');

	for (const page of [ana, ben]) await page.goto(`${app}/playlists`);
	await expect(ana.getByText('root invites you to listen together.')).toBeVisible();
	await expect(ben.getByRole('heading', { name: 'Playlists' })).toBeVisible();
	await expect(ben.getByRole('region', { name: 'Invitation' })).toBeHidden();
	await ana.getByRole('region', { name: 'Invitation' }).getByRole('button', { name: 'Join' }).click();
	await expect(ana.getByRole('heading', { name: 'root’s party' })).toBeVisible();

	// Made public, it shows for everyone. A dismissed invitation stays away.
	await root.getByRole('checkbox', { name: 'ben' }).check();
	await expect(ben.getByRole('region', { name: 'Invitation' })).toBeVisible({ timeout: 12_000 });
	await ben.getByRole('region', { name: 'Invitation' }).getByRole('button', { name: 'Dismiss' }).click();
	await expect(ben.getByRole('region', { name: 'Invitation' })).toBeHidden();
	await open(ben, 'Home');
	await expect(ben.getByRole('region', { name: 'Party of root' })).toBeVisible();
	await root.getByRole('checkbox', { name: 'ana' }).uncheck();
	await expect(ana.getByText('The party is over')).toBeVisible();
});
