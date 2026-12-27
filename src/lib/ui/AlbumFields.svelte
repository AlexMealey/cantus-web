<script lang="ts" generics="T extends TrackForm">
	import { flushSync, onMount, type Snippet } from 'svelte';
	import { checkArtists, type AlbumForm, type TrackForm } from '#lib/albums/form.svelte.js';
	import type { Hint } from '#lib/albums/suggest.js';
	import { ApiError, messageOf, unwrap } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { count, kinds } from '#lib/format.js';
	import { lookup } from '#lib/lookup.svelte.js';
	import { exactLyrics, lyrics } from '#lib/lyrics/lyrics.svelte.js';
	import { parseCredits } from '#lib/upload/credits.js';
	import { sharedTags, shareTags } from '#lib/tags.js';
	import FindAlbum from './FindAlbum.svelte';
	import FoundOnline from './FoundOnline.svelte';
	import Icon, { type IconName } from './Icon.svelte';
	import { knownTags } from './knownTags.svelte.js';
	import Suggestions from './Suggestions.svelte';
	import TagInput from './TagInput.svelte';

	type Props = {
		album: AlbumForm<T>;
		onremove: (track: T) => void;
		note?: Snippet<[T]>;
		/** Someone has typed a title or artist. */
		onedit?: () => unknown;
		/** Whether the search on MusicBrainz is open */
		finding?: boolean;
	};
	let { album, onremove, note, onedit = () => checkArtists([album], app.api).catch(() => {}), finding = $bindable(false) }: Props = $props();
	const id = $props.id();
	let artists = $state('');
	let status = $state('');
	let searching = $state(false);
	/** The songs whose own tags are shown */
	let tagging = $state.raw<T[]>([]);
	/** The songs that show everything on phones. Larger screens have room for it. */
	let opened = $state.raw<T[]>([]);
	const toggle = (list: T[], track: T) => (list.includes(track) ? list.filter((other) => other !== track) : [...list, track]);
	/** The browser can only point at a mistake that is visible by the time this returns. */
	function reveal(track: T) {
		if (!opened.includes(track)) flushSync(() => (opened = [...opened, track]));
	}
	const hints = (...fields: Hint['field'][]) => album.hints.filter(({ field }) => fields.includes(field));
	const shared = $derived(sharedTags(album.tracks));
	onMount(() => {
		void lookup.check().catch(() => {});
		void knownTags.load();
		void onedit();
	});

	async function findTags() {
		searching = true;
		status = 'Looking for tags…';
		try {
			const query = { artist: parseCredits(album.artists).artists[0] ?? '', album: album.title, tracks: album.tracks.length };
			album.suggested = await unwrap(app.api.GET('/api/v1/lookup/tags', { params: { query } }));
			status = album.suggested.length ? '' : 'No tags found.';
		} catch (e) {
			status = messageOf(e);
		}
		searching = false;
	}

	async function chooseCover(event: Event & { currentTarget: HTMLInputElement }) {
		const file = event.currentTarget.files?.[0];
		event.currentTarget.value = '';
		album.error = '';
		try {
			if (file) await album.setCover(file);
		} catch (e) {
			album.error = messageOf(e);
		}
	}

	const mainArtist = (track: TrackForm) => album.creditsOf(track as T).artists[0] ?? '';

	const editLyrics = (track: TrackForm) =>
		lyrics.edit({
			title: track.title,
			artist: mainArtist(track),
			seconds: track.seconds,
			load: () => track.loadLyrics(),
			save: (text) => track.saveLyrics(text)
		});

	/** Only takes lyrics of recordings that are exactly as long. The rest is for a person to judge. */
	async function findAllLyrics() {
		searching = true;
		let [found, had] = [0, 0];
		try {
			for (const [index, track] of album.tracks.entries()) {
				status = `Looking for lyrics, song ${index + 1} of ${album.tracks.length}…`;
				if (await track.loadLyrics()) {
					had++;
					continue;
				}
				const text = await exactLyrics(track.title, mainArtist(track), track.seconds);
				if (!text) continue;
				await track.saveLyrics(text);
				found++;
			}
			const missing = album.tracks.length - found - had;
			status = `Found lyrics for ${count(found, 'song')}.${missing ? ` ${missing} still ${missing === 1 ? 'has' : 'have'} none.` : ''}`;
		} catch (e) {
			status = `Stopped after ${count(found, 'song')}. ${e instanceof ApiError ? e.message : messageOf(e)}`;
		}
		searching = false;
	}
</script>

<div class="details">
	<div class="cover">
		{#if album.coverUrl}<img src={album.coverUrl} alt="Cover" />{/if}
		<span class="what" aria-hidden="true">Cover</span>
		<label class="button quiet"><Icon name="picture" size={20} />{album.coverUrl ? 'Change' : 'Add cover'}
			<input type="file" accept="image/jpeg,image/png,image/webp" onchange={chooseCover} /></label>
	</div>
	<div class="fields">
		<div class="field"><label for="{id}-title"><span class="album">Album</span> title</label><input id="{id}-title" bind:value={album.title} onchange={onedit} required maxlength="300" />
			<Suggestions hints={hints('title')} /></div>
		<div class="field">
			<label for="{id}-artists"><span class="album">Album</span> artists</label>
			<input id="{id}-artists" bind:value={album.artists} onchange={onedit} required aria-describedby="{id}-hint" />
			<small id="{id}-hint">Separate several artists with a semicolon.</small>
			<Suggestions hints={hints('artists')} />
		</div>
		<div class="row two">
			<div class="field">
				<label for="{id}-kind">Type</label>
				<select id="{id}-kind" bind:value={album.kind} onchange={onedit}>
					{#each Object.entries(kinds) as [value, label] (value)}<option {value}>{label}</option>{/each}
				</select>
			</div>
			<div class="field short"><label for="{id}-year">Year</label><input id="{id}-year" bind:value={album.year} inputmode="numeric" pattern="[0-9]{'{4}'}" title="Four digits" /></div>
		</div>
		<Suggestions hints={hints('type', 'year')} />
	</div>
</div>

<FoundOnline form={album} />

{#snippet tool(icon: IconName, label: string, brief: string, run: () => unknown, disabled = false)}
	<button type="button" class="quiet" aria-label={label} {disabled} onclick={run}>
		<Icon name={icon} size={20} /><span class="long">{label}</span><span class="brief">{brief}</span>
	</button>
{/snippet}
<div class="row tools">
	{#if lookup.enabled}
		{@render tool('find', 'Find info on MusicBrainz', 'Info', () => (finding = true))}
		{@render tool('lyrics', 'Find all lyrics', 'Lyrics', findAllLyrics, searching)}
		{@render tool('tag', 'Find tags', 'Tags', findTags, searching)}
	{/if}
	<details>
		<summary>Change all songs</summary>
		<div class="row bulk">
			<input aria-label="Artists for all songs" placeholder="Artists for all songs" bind:value={artists} />
			<button type="button" class="quiet" disabled={!artists.trim()} onclick={() => {
				for (const track of album.tracks) track.artists = artists;
				artists = '';
				void onedit();
			}}>Use for all</button>
			<button type="button" class="quiet" onclick={() => album.renumber()}><Icon name="number" size={20} />Number in this order</button>
		</div>
	</details>
</div>
<p role="status">{status}</p>
<div class="field all">
	<span>Tags for all songs</span>
	<TagInput label="Tags for all songs" tags={shared} suggested={album.suggested} onchange={(tags) => shareTags(album.tracks, tags)} />
</div>

<ol>
	{#each album.tracks as track (track)}
		<li>
			<div class={['track', opened.includes(track) && 'opened']}>
				<label class="tiny extra"><small aria-hidden="true">Disc</small><input aria-label="Disc" type="number" min="1" max="999" required oninvalid={() => reveal(track)} bind:value={track.disc} /></label>
				<label class="tiny main"><small aria-hidden="true">Track</small><input aria-label="Track number" type="number" min="1" max="9999" required bind:value={track.number} /></label>
				<label class="grow main"><small aria-hidden="true">Title</small><input aria-label="Song title" bind:value={track.title} onchange={onedit} required maxlength="300" /></label>
				<label class="grow extra"><small aria-hidden="true">Artists</small><input aria-label="Song artists" bind:value={track.artists} onchange={onedit} placeholder={album.artists} /></label>
				<button type="button" class="quiet icon toggle" aria-label="Details of {track.title}" title="Details" aria-expanded={opened.includes(track)}
					onclick={() => (opened = toggle(opened, track))}><Icon name="collapse" size={20} /></button>
				<button type="button" class="quiet icon extra" aria-label="Lyrics of {track.title}" onclick={() => editLyrics(track)}><Icon name="lyrics" /><span class="brief">Lyrics</span></button>
				<button type="button" class="quiet icon extra" aria-label="Tags of {track.title}" title="Tags" aria-expanded={tagging.includes(track)}
					onclick={() => (tagging = toggle(tagging, track))}><Icon name="tag" /><span class="brief">Tags</span></button>
				<button type="button" class="quiet icon extra" aria-label="Leave out {track.title}" onclick={() => onremove(track)}><Icon name="remove" /><span class="brief">Leave out</span></button>
				<div class="state">{@render note?.(track)}</div>
			</div>
			{#if tagging.includes(track)}
				<div class="own"><TagInput label="Tags of {track.title}" tags={track.tags} onchange={(tags) => (track.tags = tags)} /></div>
			{/if}
			<Suggestions hints={album.trackHints(track)} about={track.title} />
		</li>
	{/each}
</ol>

{#if finding}
	<FindAlbum {album} onclose={(message) => {
		finding = false;
		if (message) status = message;
	}} />
{/if}

<style>
	.details {
		display: flex;
		flex-wrap: wrap;
		gap: 1.25rem;
	}
	.cover {
		display: grid;
		gap: 0.75rem;
		align-content: start;
		width: 9rem;
	}
	.cover .button {
		padding-inline: 0.75rem;
		white-space: nowrap;
	}
	.cover img {
		width: 100%;
		aspect-ratio: 1;
		object-fit: cover;
		border-radius: 20px;
	}
	.fields {
		flex: 1 1 16rem;
		display: grid;
		gap: 0.75rem;
	}
	.short {
		width: 6rem;
	}
	.bulk {
		margin-top: 0.5rem;
	}
	.bulk input {
		flex: 1 1 12rem;
		width: auto;
	}
	p {
		margin: 0;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		padding: 0.75rem 0;
		border-top: 1px solid var(--line);
	}
	.track {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 0.5rem;
	}
	.own {
		margin-top: 0.75rem;
	}
	.tiny {
		width: 4.5rem;
	}
	.tiny input {
		padding-inline: 1rem 0.5rem;
	}
	.grow {
		flex: 1 1 10rem;
		min-width: 0;
	}
	.state {
		order: 2;
		flex-basis: 100%;
	}
	.state:empty {
		display: none;
	}
	.what,
	.brief,
	.toggle {
		display: none !important;
	}
	@media (width < 800px) {
		.long {
			display: none;
		}
		.brief {
			display: inline !important;
		}
		.toggle {
			display: grid !important;
			order: 1;
			background: none;
			box-shadow: none;
			color: var(--muted);
		}
		.toggle :global(svg) {
			transition: rotate 0.15s;
		}
		.opened .toggle :global(svg) {
			rotate: 180deg;
		}
		/* One panel, with a row for every detail: what it is on the left, its value on the right. */
		.details,
		ol {
			padding: 0 14px;
			border-radius: var(--radius);
			background: var(--surface);
		}
		.details {
			display: block;
		}
		.fields {
			gap: 0;
		}
		.cover {
			display: flex;
			align-items: center;
			width: auto;
			min-height: 56px;
		}
		.cover img {
			width: 44px;
			border-radius: 12px;
		}
		.what {
			display: block !important;
			color: var(--muted);
			font-size: 0.9rem;
		}
		.cover .button {
			min-height: 36px;
			margin-left: auto;
		}
		.fields > :is(.field, .two) {
			border-top: 1px solid var(--line);
		}
		.fields .field {
			grid-template-columns: 3.6rem minmax(0, 1fr);
			align-items: center;
			gap: 0 0.5rem;
		}
		.fields .field > :global(:nth-child(n + 3)) {
			grid-column: 2;
		}
		.fields small {
			margin-top: -0.4rem;
			padding-bottom: 0.5rem;
			font-size: 0.8rem;
		}
		.fields label,
		.all > span {
			color: var(--muted);
			font-size: 0.9rem;
		}
		/* Short labels, which still say everything to screen readers */
		.fields label {
			text-transform: capitalize;
		}
		.album {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		.fields .field select {
			padding-right: 1.5rem;
			background-position: right center;
		}
		.fields .two {
			flex-wrap: nowrap;
		}
		.fields .two .field:first-child {
			flex: 1;
		}
		.fields .two .short {
			grid-template-columns: auto 3rem;
			width: auto;
		}
		/* The row is the field. */
		.fields .field input,
		.fields .field select,
		.track .main input {
			min-height: 44px;
			padding-left: 0;
			border-color: transparent;
			border-radius: 8px;
			background-color: transparent;
		}
		.fields .field input,
		.track .main input {
			padding-right: 0;
		}
		:is(.fields .field, .track .main) :is(input, select):focus-visible {
			outline-offset: 0;
		}
		.all {
			margin-block: 0.85rem;
		}
		.main small {
			display: none;
		}
		li {
			padding: 0;
		}
		li:first-child {
			border-top: 0;
		}
		.track {
			align-items: center;
		}
		.opened {
			padding-bottom: 0.6rem;
		}
		.own {
			margin: 0 0 0.75rem;
		}
		.tiny.main {
			width: 1.9rem;
		}
		.tiny.main input {
			color: var(--muted);
			appearance: textfield;
		}
		.tiny.main input::-webkit-inner-spin-button {
			display: none;
		}
		.grow.main {
			flex: 1 1 0;
		}
		.state {
			order: 0;
			flex: none;
		}
		.toggle {
			margin-right: -10px;
		}
		/* What needs attention has a line of its own. */
		.state:has(:global(.note:not(.brief))) {
			order: 3;
			flex-basis: 100%;
			padding-bottom: 0.5rem;
		}
		.tools {
			display: grid;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 0.5rem;
		}
		.tools button {
			gap: 0.4rem;
			padding-inline: 0.5rem;
		}
		.tools details {
			grid-column: 1 / -1;
		}
		/* The rest of an open song starts on a new line. */
		.opened::after {
			content: '';
			order: 1;
			flex-basis: 100%;
			margin-top: -0.5rem;
		}
		.extra {
			order: 2;
		}
		.grow.extra {
			flex-basis: calc(100% - 5rem - 2px);
		}
		button.extra {
			display: flex;
			flex: 1 0 auto;
			justify-content: center;
			gap: 0.3rem;
			width: auto;
			padding-inline: 0.4rem;
			font-size: 0.9rem;
		}
		button.extra :global(svg) {
			width: 18px;
			height: 18px;
		}
		.track:not(.opened) .extra {
			display: none;
		}
	}
</style>
