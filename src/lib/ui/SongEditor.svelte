<script lang="ts">
	import { untrack } from 'svelte';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { names } from '#lib/format.js';
	import { library } from '#lib/library.svelte.js';
	import { lyrics } from '#lib/lyrics/lyrics.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import { creditsFrom, storePicture } from '#lib/albums/form.svelte.js';
	import { media } from '#lib/media.svelte.js';
	import { formatCredits, parseCredits } from '#lib/upload/credits.js';
	import { prepareCover } from '#lib/upload/files.js';
	import Combine from './Combine.svelte';
	import type { QueueItem } from '#lib/player/items.js';
	import { lookup } from '#lib/lookup.svelte.js';
	import { cleanTags, type NewTag } from '#lib/tags.js';
	import Icon from './Icon.svelte';
	import { knownTags } from './knownTags.svelte.js';
	import TagInput from './TagInput.svelte';
	import { menu } from './menu.svelte.js';
	import { songEditor } from './songEditor.svelte.js';

	let dialog = $state<HTMLDialogElement>();
	let saved = $state.raw<Schemas['SongDetails']>();
	let title = $state('');
	let artists = $state('');
	let tags = $state.raw<NewTag[]>([]);
	let suggested = $state.raw<Schemas['FoundTag'][]>([]);
	let status = $state('');
	let year = $state('');
	/** A new picture for a song without an album, which has a cover of its own */
	let picture = $state.raw<Blob>();
	let pictureUrl = $state('');
	let adding = $state.raw<QueueItem>();
	let busy = $state(false);
	let error = $state('');

	const song = $derived(songEditor.song);
	const path = $derived({ params: { path: { id: song?.recordingId ?? '' } } });

	$effect(() => {
		if (!song) return dialog?.close();
		saved = undefined;
		title = artists = year = status = '';
		untrack(() => usePicture());
		tags = suggested = [];
		void lookup.check().catch(() => {});
		void knownTags.load();
		dialog?.showModal();
		untrack(() => void run(load));
	});

	async function load() {
		const mine = song;
		const found = await unwrap(app.api.GET('/api/v1/recordings/{id}', path));
		if (mine !== song) return;
		saved = found;
		title = found.title;
		artists = creditsFrom(found.artists);
		year = found.year ? String(found.year) : '';
		tags = cleanTags(found.tags);
		const online = songEditor.found;
		if (!online) return;
		title = online.title;
		artists = formatCredits(online);
		if (online.year) year = String(online.year);
		status = 'Filled in from MusicBrainz, but it may be another song or version. Check it before saving.';
	}

	const findTags = () =>
		run(async () => {
			status = 'Looking for tags…';
			const mine = song;
			const query = { title, artist: parseCredits(artists).artists[0] ?? '', duration_ms: Math.round(song!.duration * 1000) };
			const found = await unwrap(app.api.GET('/api/v1/lookup/tags', { params: { query } })).catch((e) => {
				status = '';
				throw e;
			});
			if (mine !== song) return;
			suggested = found;
			status = found.length ? '' : 'No tags found.';
		});

	async function run(work: () => Promise<unknown>) {
		busy = true;
		error = '';
		try {
			await work();
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}

	function usePicture(blob?: Blob) {
		if (pictureUrl) URL.revokeObjectURL(pictureUrl);
		picture = blob;
		pictureUrl = blob ? URL.createObjectURL(blob) : '';
	}

	const choosePicture = (event: Event & { currentTarget: HTMLInputElement }) => {
		const file = event.currentTarget.files?.[0];
		event.currentTarget.value = '';
		if (file) void run(async () => usePicture(await prepareCover(file)));
	};

	/** Cover and year, which other songs have from their album */
	async function ownDetails() {
		if (!song?.loose) return;
		let cover_id = saved?.album.cover_id ?? null;
		if (picture) cover_id = await storePicture(app.api, picture);
		return { cover_id, year: year ? Number(year) : null };
	}

	/** The song that may be waiting in the queue belongs to an album now. */
	function moved({ id, name }: { id: string; name: string }) {
		player.correct(adding!.recordingId, { album: name, albumId: id, loose: false });
		library.changed();
	}

	const save = () =>
		run(async () => {
			const own = await ownDetails();
			const body = { title, ...parseCredits(artists), tags, own };
			const { recording_id, ...details } = await unwrap(app.api.PUT('/api/v1/recordings/{id}', { ...path, body }));
			player.correct(recording_id, { title: details.title, artists: details.artists, ...(own && { coverId: own.cover_id }) });
			library.changed();
			songEditor.close();
			menu.say('Song saved');
		});
</script>

<dialog bind:this={dialog} aria-labelledby="song-title" onclose={() => songEditor.close()}>
	{#if song}
		<h2 id="song-title">Edit song</h2>
		<p class="error" role="alert">{error}</p>
		<form onsubmit={(e) => (e.preventDefault(), save())}>
			<fieldset disabled={!saved || busy}>
				<div class="field">
					<label for="song-name">Title</label>
					<input id="song-name" bind:value={title} required maxlength="300" />
					{#if saved && saved.title !== song.title}
						<small>“{song.album}” calls it “{song.title}”. Change that by <a href="/album/{song.albumId}/edit" onclick={() => songEditor.close()}>editing the album</a>.</small>
					{/if}
				</div>
				<div class="field">
					<label for="song-artists">Artists</label>
					<input id="song-artists" bind:value={artists} required aria-describedby="song-hint" />
					<small id="song-hint">Separate several artists with a semicolon. Those after “feat.” are guests.</small>
				</div>
				{#if song.loose}
					{const cover = $derived(pictureUrl || (saved?.album.cover_id ? media.url('images', saved.album.cover_id) : ''))}
					<div class="row own">
						{#if cover}<img src={cover} alt="Cover" />{/if}
						<label class="button quiet"><Icon name="picture" size={20} />{cover ? 'Change cover' : 'Add cover'}
							<input type="file" accept="image/jpeg,image/png,image/webp" onchange={choosePicture} /></label>
						<div class="field short"><label for="song-year">Year</label><input id="song-year" bind:value={year} inputmode="numeric" pattern="[0-9]{'{4}'}" title="Four digits" /></div>
					</div>
				{/if}
				<div class="field">
					<span>Tags</span>
					<TagInput label="Tags" {tags} {suggested} onchange={(changed) => (tags = changed)} />
				</div>
				<p role="status">{status}</p>
				<div class="row pair">
					{#if lookup.enabled}<button type="button" class="quiet" onclick={findTags}><Icon name="tag" size={20} />Find tags</button>{/if}
					<button type="button" class="quiet" onclick={() => lyrics.editSong(song.recordingId, title, names(song.artists.slice(0, 1)), song.duration)}>
						<Icon name="lyrics" size={20} />Lyrics
					</button>
				</div>
				{#if song.loose && app.can('merge')}
					<button type="button" class="quiet" onclick={() => ((adding = song), songEditor.close())}><Icon name="album" size={20} />Add to an album</button>
				{/if}
			</fieldset>
			<div class="row pair">
				<button disabled={!saved || busy}>Save</button>
				<button type="button" class="quiet" onclick={() => songEditor.close()}>Cancel</button>
			</div>
		</form>
	{/if}
</dialog>
{#if adding}
	<Combine kind="song" id={adding.albumId} name={adding.title} onclose={() => (adding = undefined)} ondone={moved} />
{/if}

<style>
	dialog {
		width: 30rem;
		max-width: calc(100% - 2rem);
	}
	p {
		margin: 0;
	}
	input {
		background: var(--well);
	}
	.own {
		align-items: end;
	}
	.own img {
		width: 4.5rem;
		aspect-ratio: 1;
		object-fit: cover;
		border-radius: 14px;
	}
	.short {
		width: 6rem;
	}
	fieldset {
		margin: 0;
	}
</style>
