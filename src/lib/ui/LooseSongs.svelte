<script lang="ts">
	import { app } from '#lib/app.svelte.js';
	import { messageOf } from '#lib/api/client.js';
	import { count } from '#lib/format.js';
	import { lyrics } from '#lib/lyrics/lyrics.svelte.js';
	import { uploads, type AlbumUpload } from '#lib/upload/uploads.svelte.js';
	import ConvertChoice from './ConvertChoice.svelte';
	import FoundOnline from './FoundOnline.svelte';
	import Icon from './Icon.svelte';
	import Suggestions from './Suggestions.svelte';
	import TagInput from './TagInput.svelte';
	import UploadNote from './UploadNote.svelte';

	/** Songs that name no album. Each is added on its own. */
	let { onadd }: { onadd: (songs: AlbumUpload[]) => Promise<void> } = $props();
	let busy = $state(false);
	/** The songs that show their year and tags */
	let opened = $state.raw<AlbumUpload[]>([]);
	const songs = $derived(uploads.loose);
	const ready = $derived(songs.filter((song) => song.ready));
	const folders = $derived(uploads.folders);

	async function add(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		await onadd(ready);
		busy = false;
	}

	async function chooseCover(event: Event & { currentTarget: HTMLInputElement }, song: AlbumUpload) {
		const file = event.currentTarget.files?.[0];
		event.currentTarget.value = '';
		song.error = '';
		try {
			if (file) await song.setCover(file);
		} catch (e) {
			song.error = messageOf(e);
		}
	}

	function editLyrics(song: AlbumUpload) {
		const [track] = song.tracks;
		const { title, artist } = song.query;
		lyrics.edit({ title, artist, seconds: track.seconds, load: () => track.loadLyrics(), save: (text) => track.saveLyrics(text) });
	}

	const toggle = (song: AlbumUpload) => (opened = opened.includes(song) ? opened.filter((other) => other !== song) : [...opened, song]);
	const discard = () => songs.forEach((song) => uploads.removeAlbum(song));
</script>

<form class="card panels" aria-label="Songs without an album" onsubmit={add}>
	<h2>Songs without an album</h2>
	<p><small>Each one stays on its own and has its own cover. Separate several artists with a semicolon; those after “feat.” are guests.</small></p>
	<div class="row">
		{#each folders as { name, forms } (forms[0])}
			<button type="button" class="quiet" disabled={busy} onclick={() => uploads.makeAlbum(forms, name)}>
				<Icon name="album" size={20} />{forms.length === 1 && !name ? 'Put it on an album' : `Make an album of ${name ? `“${name}”` : forms.length === 1 ? 'this song' : `these ${forms.length} songs`}`}
			</button>
		{/each}
	</div>
	<ol>
		{#each songs as song (song)}
			{const [track] = $derived(song.tracks)}
			<li>
				<div class={['song', opened.includes(song) && 'opened']}>
					<label class="cover" title="Choose a cover">
						{#if song.coverUrl}<img src={song.coverUrl} alt="" />{:else}<Icon name="picture" />{/if}
						<input type="file" aria-label="Cover of {track.title}" accept="image/jpeg,image/png,image/webp" onchange={(e) => chooseCover(e, song)} />
					</label>
					<label class="grow"><small aria-hidden="true">Title</small><input aria-label="Song title" bind:value={track.title} onchange={() => uploads.edited(song)} required maxlength="300" /></label>
					<label class="grow"><small aria-hidden="true">Artists</small><input aria-label="Song artists" bind:value={track.artists} onchange={() => uploads.edited(song)} required /></label>
					<button type="button" class="quiet icon toggle" aria-label="Details of {track.title}" title="Details" aria-expanded={opened.includes(song)} onclick={() => toggle(song)}><Icon name="collapse" size={20} /></button>
					<div class="buttons">
						<button type="button" class="quiet icon" aria-label="Lyrics of {track.title}" title="Lyrics" onclick={() => editLyrics(song)}><Icon name="lyrics" /><span class="brief">Lyrics</span></button>
						<button type="button" class="quiet icon wide" aria-label="Year and tags of {track.title}" title="Year and tags" aria-expanded={opened.includes(song)} onclick={() => toggle(song)}><Icon name="tag" /></button>
						<button type="button" class="quiet icon" aria-label="Leave out {track.title}" title="Leave out" disabled={song.busy} onclick={() => uploads.removeAlbum(song)}><Icon name="remove" /><span class="brief">Leave out</span></button>
					</div>
					<div class="state"><UploadNote {track} form={song} /></div>
				</div>
				{#if opened.includes(song)}
					<div class="more">
						<label class="year"><small aria-hidden="true">Year</small><input aria-label="Year of {track.title}" bind:value={song.year} inputmode="numeric" pattern="[0-9]{'{4}'}" title="Four digits" /></label>
						<TagInput label="Tags of {track.title}" tags={track.tags} onchange={(tags) => (track.tags = tags)} />
					</div>
				{/if}
				<Suggestions hints={[...song.trackHints(track), ...song.hints]} about={track.title} />
				<FoundOnline form={song} />
				{#if song.elsewhere}
					<div class="row place">
						<small>MusicBrainz knows it from “{song.elsewhere.title}”.</small>
						<button type="button" class="link" disabled={busy} onclick={() => uploads.putOnAlbum(song)}>Put it on that album</button>
					</div>
				{/if}
				<p class="error" role="alert">{song.error}</p>
			</li>
		{/each}
	</ol>
	<ConvertChoice tracks={songs.flatMap((song) => song.tracks)} sizes={uploads.looseSizes} />
	{#if ready.length < songs.length}<p><small>{ready.length} of {count(songs.length, 'song')} uploaded. You can add those already.</small></p>{/if}
	<div class="row pair sticky">
		<button disabled={!ready.length || busy || !app.can('upload')}><Icon name="add" size={20} />{busy ? 'Adding…' : 'Add to library'}</button>
		<button type="button" class="quiet" title="Discard" disabled={busy} onclick={discard}><Icon name="delete" size={20} /><span class="words">Discard</span></button>
	</div>
</form>

<style>
	form {
		margin-top: 1.5rem;
		padding: 1.25rem;
	}
	h2,
	p {
		margin: 0;
	}
	ol {
		list-style: none;
		margin: 1rem 0 0;
		padding: 0;
	}
	li {
		padding: 0.75rem 0;
		border-top: 1px solid var(--line);
	}
	.song {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 0.5rem;
	}
	.cover {
		position: relative;
		display: grid;
		place-items: center;
		width: 4.5rem;
		aspect-ratio: 1;
		overflow: hidden;
		border-radius: 14px;
		background: var(--well);
		color: var(--muted);
		cursor: pointer;
	}
	.cover:focus-within {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.cover input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
	.cover img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.grow {
		flex: 1 1 10rem;
		min-width: 0;
	}
	.buttons {
		display: flex;
		gap: 0.5rem;
	}
	.more {
		display: grid;
		gap: 0.75rem;
		margin-top: 0.75rem;
	}
	.year {
		width: 6rem;
	}
	.state {
		order: 2;
		flex-basis: 100%;
	}
	.brief,
	.toggle {
		display: none !important;
	}
	.place {
		margin-top: 0.4rem;
	}
	@media (width < 800px) {
		ol {
			margin: 0;
			padding: 0 14px;
			border-radius: var(--radius);
			background: var(--surface);
		}
		li {
			padding: 0.4rem 0;
		}
		li:first-child {
			border-top: 0;
		}
		/* Cover, title above artists, and a button. The rest comes below them. */
		.song {
			display: grid;
			grid-template-columns: 48px minmax(0, 1fr) auto auto;
			align-items: center;
			gap: 0 0.6rem;
		}
		.cover {
			grid-row: 1 / 3;
			width: 48px;
			border-radius: 12px;
		}
		.grow {
			grid-column: 2;
		}
		.grow small {
			display: none;
		}
		.grow input {
			min-height: 30px;
			padding: 0;
			border-color: transparent;
			border-radius: 8px;
			background-color: transparent;
		}
		.grow input:focus-visible {
			outline-offset: 0;
		}
		.grow + .grow input {
			color: var(--muted);
		}
		.state {
			grid-area: 1 / 3 / 3;
		}
		/* What needs attention has a line of its own. */
		.state:has(:global(.note:not(.brief))) {
			grid-area: 3 / 1 / auto / -1;
		}
		.toggle {
			display: grid !important;
			grid-area: 1 / 4 / 3;
			margin-right: -10px;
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
		.brief {
			display: inline !important;
		}
		.wide,
		.song:not(.opened) .buttons {
			display: none;
		}
		.buttons {
			grid-area: 4 / 1 / auto / -1;
			margin-top: 0.5rem;
		}
		.buttons button {
			display: flex;
			flex: 1;
			gap: 0.4rem;
			font-size: 0.9rem;
		}
	}
</style>
