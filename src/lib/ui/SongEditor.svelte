<script lang="ts">
	import { untrack } from 'svelte';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { names } from '#lib/format.js';
	import { library } from '#lib/library.svelte.js';
	import { lyrics } from '#lib/lyrics/lyrics.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import { joinArtists, splitArtists } from '#lib/upload/albums.js';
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
	let busy = $state(false);
	let error = $state('');

	const song = $derived(songEditor.song);
	const path = $derived({ params: { path: { id: song?.recordingId ?? '' } } });

	$effect(() => {
		if (!song) return dialog?.close();
		saved = undefined;
		title = artists = status = '';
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
		artists = joinArtists(found.artists.map((artist) => artist.name));
		tags = cleanTags(found.tags);
	}

	const findTags = () =>
		run(async () => {
			status = 'Looking for tags…';
			const mine = song;
			const query = { title, artist: splitArtists(artists)[0] ?? '', album: song!.album };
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

	const save = () =>
		run(async () => {
			const body = { title, artists: splitArtists(artists), tags };
			const { recording_id, ...details } = await unwrap(app.api.PUT('/api/v1/recordings/{id}', { ...path, body }));
			player.correct(recording_id, { title: details.title, artists: details.artists });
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
					<small id="song-hint">Separate several artists with a semicolon.</small>
				</div>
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
			</fieldset>
			<div class="row pair">
				<button disabled={!saved || busy}>Save</button>
				<button type="button" class="quiet" onclick={() => songEditor.close()}>Cancel</button>
			</div>
		</form>
	{/if}
</dialog>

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
	fieldset {
		margin: 0;
	}
</style>
