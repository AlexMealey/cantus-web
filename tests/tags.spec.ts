import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { flac, melody } from './flac';
import { expectFits, newPage, open, openServerSettings, press, setUp, shot, showDetails, turnOnLookups, useServer } from './server';

// Stands in for MusicBrainz.
let services: Server;
let base: string;
const mbid = 'e32a3f0b-1c19-3170-bb1c-650893774744';
test.beforeAll(async () => {
	services = createServer((request, response) => {
		const url = new URL(request.url!, 'http://x');
		const credit = [{ name: 'Ana', joinphrase: '' }];
		const release = { id: mbid, title: 'Evening', 'artist-credit': credit, 'track-count': 2, genres: [{ name: 'dream pop', count: 3 }] };
		// A song is asked about by its title, and has the genres of its album.
		const place = { id: mbid, title: 'Evening', 'release-group': { id: 'g', 'primary-type': 'Album' } };
		const recordings = [{ title: 'Dusk', score: 100, 'artist-credit': credit, releases: [place] }];
		if (url.pathname.startsWith('/mb/recording')) return void response.end(JSON.stringify({ recordings }));
		response.end(JSON.stringify(url.pathname.endsWith(mbid) ? release : { releases: [release] }));
	});
	await new Promise<void>((resolve) => services.listen(0, '127.0.0.1', resolve));
	base = `http://127.0.0.1:${(services.address() as AddressInfo).port}`;
});
test.afterAll(() => void services.close());
useServer(() => ({ CANTUS_MUSICBRAINZ_URL: `${base}/mb` }));

const song = (title: string, seed: number, album: string, genre?: string) => {
	const tags = { TITLE: title, ARTIST: 'Ana', ALBUM: album, ...(genre && { GENRE: genre }) };
	return { name: `${title}.flac`, mimeType: 'audio/flac', buffer: flac(melody(seed, 44100, {}), 44100, tags) };
};

test('tags come from files, people and online suggestions, and lead to songs', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await openServerSettings(page);
	await turnOnLookups(page);

	await open(page, 'Add music');
	await page.getByLabel('Choose files').setInputFiles([song('Dusk', 1, 'Evening', 'Shoegaze'), song('Night', 2, 'Evening', 'Shoegaze'), song('Plain', 3, 'Untagged')]);
	const form = page.getByRole('form', { name: 'Evening' });
	const all = form.getByRole('group', { name: 'Tags for all songs' });
	await expect(all.getByText('Shoegaze')).toBeVisible();
	await form.getByRole('button', { name: 'Find tags' }).click();
	await expect(all.getByText('Suggested by MusicBrainz')).toBeVisible();
	await all.getByRole('button', { name: 'Add tag dream pop' }).click();
	await expect(all.getByRole('button', { name: 'Remove tag dream pop' })).toBeVisible();
	await showDetails(page, 1);
	await form.getByRole('button', { name: 'Tags of Night' }).click();
	const own = form.getByRole('group', { name: 'Tags of Night' });
	await own.getByLabel('New tag').fill('late');
	await own.getByLabel('Kind of tag').selectOption('Mood');
	await own.getByLabel('New tag').press('Enter');
	await expect(own.getByLabel('New tag')).toBeFocused();
	await expect(all.getByText('late')).toBeHidden();
	await expectFits(page);
	await shot(page, 'tags-upload');
	for (const name of ['Evening', 'Untagged']) {
		await page.getByRole('form', { name }).getByRole('button', { name: 'Add to library' }).click();
		await expect(page.getByRole('status').getByRole('link', { name })).toBeVisible();
	}

	// Home, a tag's page and an album lead to each other.
	await open(page, 'Home');
	const genres = page.getByRole('list', { name: 'Genres and moods' });
	await expect(genres.getByRole('link')).toHaveText(['dream pop', 'Shoegaze', 'late']);
	await shot(page, 'home-tags');
	await genres.getByRole('link', { name: 'late' }).click();
	await expect(page.getByText('Mood · 1 song')).toBeVisible();
	await shot(page, 'tag');
	await page.locator('main').getByRole('link', { name: 'Evening' }).first().click();
	await expect(page.getByRole('list', { name: 'Tags' }).getByRole('link')).toHaveText(['dream pop', 'Shoegaze', 'late']);
	await shot(page, 'album-tags');

	// One song. What is typed but not added counts too.
	await page.getByRole('button', { name: 'More for Dusk' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Edit song' }).click();
	const editor = page.getByRole('dialog', { name: 'Edit song' });
	await editor.getByRole('button', { name: 'Remove tag Shoegaze' }).click();
	await editor.getByRole('button', { name: 'Remove tag dream pop' }).click();
	await editor.getByRole('button', { name: 'Find tags' }).click();
	await editor.getByRole('button', { name: 'Add tag dream pop' }).click();
	await expect(editor.getByRole('button', { name: 'Remove tag dream pop' })).toBeVisible();
	await editor.getByLabel('New tag').fill('LATE');
	await shot(page, 'song-editor-tags');
	await editor.getByRole('button', { name: 'Save' }).click();
	await expect(editor).toBeHidden();

	await open(page, 'Search');
	await page.getByRole('searchbox', { name: 'Search' }).fill('late');
	await page.getByRole('list', { name: 'Tags' }).getByRole('link', { name: 'late' }).click();
	await expect(page.getByText('Mood · 2 songs')).toBeVisible();

	// The song without tags
	await openServerSettings(page);
	await page.getByRole('button', { name: 'Find tags for untagged songs' }).click();
	await expect(page.getByText('Looked up 1 album. 0 got new tags.')).toBeVisible();
	await shot(page, 'tag-settings');
	await open(page, 'Home');
	await page.locator('main').getByRole('link', { name: 'Evening' }).click();
	await press(page, 'Edit');
	await page.getByRole('group', { name: 'Tags for all songs' }).getByRole('button', { name: 'Remove tag late' }).click();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('list', { name: 'Tags' }).getByRole('link')).toHaveText(['dream pop', 'Shoegaze']);
});

test('tags are typed one after another into one box', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await open(page, 'Add music');
	await page.getByLabel('Choose files').setInputFiles([song('Dusk', 1, 'Evening'), song('Night', 2, 'Evening')]);
	const form = page.getByRole('form', { name: 'Evening' });
	const all = form.getByRole('group', { name: 'Tags for all songs' });
	const field = all.getByLabel('New tag');
	const tags = all.getByRole('button', { name: /^Remove tag/ });
	const names = (...expected: string[]) =>
		expect.poll(() => tags.evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')!.slice(11)))).toEqual(expected);

	await field.click();
	await page.keyboard.type('shoegaze');
	await page.keyboard.press('Enter');
	// Not one key press, as on a phone
	await field.fill('dream pop,');
	await expect(field).toHaveValue('');
	await page.keyboard.type('late; Late,');
	await names('shoegaze', 'dream pop', 'late');
	await expect(field).toBeFocused();
	await page.keyboard.press('Backspace');
	await names('shoegaze', 'dream pop');
	await all.getByRole('button', { name: 'Remove tag shoegaze' }).click();
	await names('dream pop');
	await expect(tags).toBeFocused();
	await field.fill('A tag with a name that is much longer than most phones are wide');
	await expect(all.getByLabel('Kind of tag')).toBeVisible();
	await field.fill('a name that is much longer than small phones are wide,');
	if (test.info().project.name === 'phone') await page.setViewportSize({ width: 320, height: 700 });
	await expectFits(page);
	await shot(page, 'tag-box');
	// What is typed but not entered still counts, and the button is pressed at once.
	await field.fill('unheard');
	await form.getByRole('button', { name: 'Add to library' }).click();
	await page.getByRole('status').getByRole('link', { name: 'Evening' }).click();
	await expect(page.getByRole('list', { name: 'Tags' }).getByRole('link', { name: 'unheard' })).toBeVisible();
});

test('tags of many songs change at once, after a look at them', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await open(page, 'Add music');
	await page.getByLabel('Choose files').setInputFiles([
		song('Low Tide', 1, 'Quiet Rooms', 'ambient; pop'), song('Still Water', 2, 'Quiet Rooms', 'ambient; pop; drone'),
		song('Drift', 3, 'Night Tape', 'ambient; pop'), song('Radio Song', 4, 'Night Tape', 'ambient; pop'), song('Fog', 5, 'Night Tape', 'ambient')
	]);
	for (const left of [1, 0]) {
		await page.getByRole('button', { name: 'Add to library' }).first().click();
		await expect(page.getByRole('button', { name: 'Add to library' })).toHaveCount(left);
	}
	await expect(page.getByRole('status').getByRole('link', { name: 'Night Tape' })).toBeVisible();

	const all = page.getByRole('list', { name: 'Tags' });
	await open(page, 'Search');
	await all.getByRole('link', { name: 'ambient' }).click();
	await expect(page.getByText('Genre · 5 songs')).toBeVisible();
	await shot(page, 'tag-actions');
	await page.getByRole('link', { name: 'Change tags' }).click();
	await expect(page.getByText('5 songs found.')).toBeVisible();
	const part = (name: string) => page.getByRole('group', { name, exact: true });
	await expect(part('Songs tagged').getByRole('button', { name: 'Remove tag ambient' })).toBeVisible();

	// Only tags that exist can be looked for.
	await part('But not').getByLabel('New tag').fill('nothing,');
	await expect(page.getByText('No song has the tag “nothing”.')).toBeVisible();
	await part('Remove').getByRole('button', { name: 'Add tag pop' }).click();
	const songs = page.getByRole('list', { name: 'Songs to change' });
	await expect(page.getByText('4 songs, on 2 albums')).toBeVisible();
	await expect(songs.getByText('Fog')).toHaveCount(0);

	// One song stays as it is.
	await songs.getByRole('button', { name: 'Songs of Night Tape' }).click();
	await songs.getByRole('checkbox', { name: 'Change Radio Song' }).uncheck();
	const album = songs.getByRole('checkbox', { name: 'Change Night Tape' });
	await expect(album).toBeChecked({ indeterminate: true });
	await album.click();
	await expect(album).toBeChecked();
	await songs.getByRole('checkbox', { name: 'Change Radio Song' }).uncheck();
	await expect(page.getByText('3 of 4 songs, on 2 albums')).toBeVisible();
	await expect(songs.getByRole('listitem').filter({ hasText: /^\s*Radio Song/ }).getByText('Loses')).toHaveCount(0);
	await part('Add').getByLabel('New tag').fill('calm');
	await part('Add').getByLabel('Kind of tag').selectOption('Mood');
	await part('Add').getByLabel('New tag').press('Enter');
	// All five get the new tag, and all are ticked again.
	await expect(page.getByText('5 songs, on 2 albums')).toBeVisible();
	await songs.getByRole('checkbox', { name: 'Change Radio Song' }).uncheck();
	await expect(page.getByRole('button', { name: 'Change 4 songs' })).toBeEnabled();
	await expectFits(page);
	await shot(page, 'tags-change');
	if (test.info().project.name === 'phone') {
		const size = page.viewportSize()!;
		await page.setViewportSize({ width: 320, height: 700 });
		await expectFits(page);
		await page.setViewportSize(size);
	}
	await page.getByRole('button', { name: 'Change 4 songs' }).click();
	await expect(page.getByText('Changed 4 songs.')).toBeVisible();
	// What was left out stays left out.
	await expect(page.getByText('0 of 1 song', { exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Change 0 songs' })).toBeDisabled();
	await page.reload();
	await expect(part('Remove').getByRole('button', { name: 'Remove tag pop' })).toBeVisible();

	await open(page, 'Search');
	await all.getByRole('link', { name: 'pop' }).click();
	await expect(page.getByText('Genre · 1 song')).toBeVisible();
	await expect(page.getByRole('button', { name: /Radio Song/ }).first()).toBeVisible();
	await open(page, 'Account');
	await page.locator('main').getByRole('link', { name: 'History and undo' }).click();
	await expect(page.getByText('Changed tags “pop → calm”')).toBeVisible();
	await page.getByRole('button', { name: 'Undo: Changed tags' }).click();
	await expect(page.getByText('Changed tags “pop → calm”')).toBeHidden();
	await open(page, 'Search');
	await expect(all.getByRole('link')).toHaveText(['ambient', 'pop', 'drone']);

	// A whole tag: another name and kind, into another one, and gone
	await all.getByRole('link', { name: 'drone' }).click();
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	const editor = page.getByRole('dialog', { name: 'Edit tag' });
	await editor.getByLabel('Name').fill('Pop');
	await editor.getByRole('button', { name: 'Save' }).click();
	await expect(editor.getByText('Another tag has this name.')).toBeVisible();
	await editor.getByLabel('Name').fill('dark drone');
	await editor.getByLabel('Kind').selectOption('Mood');
	await shot(page, 'tag-edit');
	await editor.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('heading', { name: 'dark drone' })).toBeVisible();
	await expect(page.getByText('Mood · 1 song')).toBeVisible();
	await page.getByRole('button', { name: 'Combine', exact: true }).click();
	const combine = page.getByRole('dialog', { name: /dark drone/ });
	await combine.getByRole('searchbox').fill('ambient');
	await combine.getByRole('button', { name: 'Search' }).click();
	await combine.getByRole('button', { name: 'ambient 5 songs' }).click();
	await shot(page, 'tag-combine');
	await combine.getByRole('button', { name: 'Combine' }).click();
	await expect(combine).toBeHidden();
	await expect(page.getByRole('heading', { name: 'ambient', exact: true })).toBeVisible();
	await open(page, 'Search');
	await expect(all.getByRole('link')).toHaveText(['ambient', 'pop']);
	await all.getByRole('link', { name: 'pop' }).click();
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete tag' }).click();
	await expect(page.getByRole('heading', { name: 'Hi, root' })).toBeVisible();
	await open(page, 'Search');
	await expect(all.getByRole('link')).toHaveText(['ambient']);
});
