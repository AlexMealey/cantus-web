<script lang="ts">
	import { app } from '#lib/app.svelte.js';
	import { count } from '#lib/format.js';
	import { lookup } from '#lib/lookup.svelte.js';
	import AlbumFields from '#lib/ui/AlbumFields.svelte';
	import { droppedFiles } from '#lib/upload/files.js';
	import ConvertChoice from '#lib/ui/ConvertChoice.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import LooseSongs from '#lib/ui/LooseSongs.svelte';
	import UploadNote from '#lib/ui/UploadNote.svelte';
	import { uploads, type AlbumUpload } from '#lib/upload/uploads.svelte.js';

	let published = $state.raw<{ key: number; id: string; title: string; loose: boolean; duplicates: number; before: boolean; known: boolean }[]>([]);
	let over = $state(false);
	const albums = $derived(uploads.albums.filter((album) => !album.loose));

	/** Music is listed, so phones keep only the buttons of the box above it. */
	const listed = $derived(uploads.albums.length > 0 || !!uploads.reading);
	const add = (files: File[]) => uploads.add(files, app.server!, app.user!);

	async function choose(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const files = [...(input.files ?? [])];
		input.value = '';
		await add(files);
	}

	async function drop(event: DragEvent) {
		event.preventDefault();
		over = false;
		if (event.dataTransfer) await add(await droppedFiles(event.dataTransfer));
	}

	async function publish(album: AlbumUpload) {
		const added = await uploads.publish(album);
		if (!added) return;
		const [before, known] = [!!album.target, album.complete];
		const { id, title, loose } = added.release;
		published = [{ key: published.length, id, title, loose, duplicates: added.possible_duplicates, before, known }, ...published];
	}

	/** What adding these songs does to the album that is there */
	function changes(album: AlbumUpload) {
		const [more, better] = [album.additions.length, album.replacements.length];
		return [
			more && `${count(more, 'song')} will be added to it.`,
			better && `${count(better, 'song')} ${better === 1 ? 'gets a better file' : 'get better files'}.`
		].filter(Boolean).join(' ');
	}

	/** One after another. A song that cannot be added says why, and the others go on. */
	async function publishSongs(songs: AlbumUpload[]) {
		for (const song of songs) await publish(song);
	}
</script>

<main>
	{#if !app.can('upload')}
		<h1>Add music</h1>
		<p>You do not have permission to add music. Ask an administrator for it.</p>
	{:else}
		<div class={['choose', listed && 'listed']}>
			<h1>Add music</h1>
			<!-- Dropping is an extra; the two inputs do the same. -->
			<div class={['drop', over && 'over']} role="group" aria-label="Choose music"
				ondragover={(e) => (e.preventDefault(), (over = true))} ondragleave={() => (over = false)} ondrop={drop}>
				<p>FLAC, MP3 or M4A. Drop files or folders here, or choose them. Lyrics in .lrc files are added to songs of the same name.</p>
				<div class="row pair">
					<label class="button"><Icon name="file" size={20} />Files<input type="file" aria-label="Choose files" multiple accept=".flac,.mp3,.m4a,.m4b,.lrc,audio/*" onchange={choose} /></label>
					<label class="button quiet"><Icon name="folder" size={20} /><span>Folder</span><input type="file" aria-label="Choose a folder" webkitdirectory onchange={choose} /></label>
				</div>
			</div>
		</div>
		<div role="status">
			{#if uploads.reading}<p>Reading tags, {uploads.reading} left…</p>{/if}
			{#if uploads.skipped}<p class="muted">{uploads.skipped} other {uploads.skipped === 1 ? 'file was' : 'files were'} left out.</p>{/if}
			{#if uploads.toLookUp && !uploads.problem}<p class="muted">Looking up details on MusicBrainz, {uploads.toLookUp} left. You need not wait for it.</p>{/if}
			{#if uploads.problem}
				<p class="muted">Details could not be looked up: {uploads.problem} <button class="link" onclick={() => uploads.lookAgain()}>Try again</button></p>
			{/if}
			{#each published as album (album.key)}
				<p>
					{#if album.known}“{album.title}” was in the library already.
					{:else}Added {album.before ? 'to ' : ''}{#if album.loose}“{album.title}”{:else}<a href="/album/{album.id}">{album.title}</a>{/if}.{/if}
					{#if album.duplicates}
						{#if album.loose}It may already be in the library.{:else}{count(album.duplicates, 'song')} on it may already be in the library.{/if}
						{#if app.can('merge')}<a href="/duplicates">Compare them</a>{:else}Someone with permission can combine them.{/if}
					{/if}
				</p>
			{/each}
		</div>

		{#if uploads.unfinished && lookup.enabled}<p><small>Lyrics that are missing are looked for after you add the music.</small></p>{/if}

		{#if uploads.loose.length}<LooseSongs onadd={publishSongs} />{/if}
		{#each albums as album (album)}
			<form class="card panels" aria-label={album.title || 'Untitled album'} onsubmit={(e) => (e.preventDefault(), publish(album))}>
				<AlbumFields {album} onedit={() => uploads.edited(album)} onremove={(track) => uploads.removeTrack(album, track)}>
					{#snippet note(track)}<UploadNote {track} form={album} />{/snippet}
				</AlbumFields>
				<ConvertChoice tracks={album.tracks} sizes={album.sizes} />
				{#if album.known}
					<p>
						<a href="/album/{album.known.id}">{album.known.title}</a> is in the library already.
						{#if album.complete}It has all of these songs, so there is nothing to add.
						{:else if album.target}{changes(album)}
						{:else if album.separate}These songs become another album.
						{:else}Someone else added it, so these songs become another album. Files that the library has are shared.{/if}
						{#if album.known.can_edit}
							<button type="button" class="link" onclick={() => (album.separate = !album.separate)}>{album.separate ? 'Add them to that album' : 'Make a separate album'}</button>
						{/if}
					</p>
				{/if}
				<p class="error" role="alert">{album.error}</p>
				{#if !album.ready}<p><small>Available once every song is uploaded.</small></p>{/if}
				<div class="row pair sticky">
					{#if !album.complete}
						<button disabled={!album.ready || album.busy}><Icon name="add" size={20} />{album.busy ? 'Adding…' : album.target ? 'Add to album' : 'Add to library'}</button>
					{/if}
					<button type="button" class="quiet" title="Discard" disabled={album.busy} onclick={() => uploads.removeAlbum(album)}><Icon name="delete" size={20} /><span class="words">Discard</span></button>
				</div>
			</form>
		{/each}
	{/if}
</main>

<style>
	.drop {
		padding: 1.5rem;
		border: 2px dashed var(--control-line);
		border-radius: var(--radius);
		margin-bottom: 1.5rem;
	}
	.drop p {
		margin-top: 0;
	}
	.over {
		border-color: var(--accent);
	}
	form {
		margin-top: 1.5rem;
		padding: 1.25rem;
	}
	@media (width < 800px) {
		.drop {
			padding: 1.1rem;
			margin-bottom: 1rem;
		}
		.listed {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 0.75rem;
			margin-bottom: 1rem;
		}
		.listed h1,
		.listed .drop {
			margin: 0;
		}
		.listed .drop {
			padding: 0;
			border: 0;
		}
		.listed p {
			display: none;
		}
		.listed .quiet {
			flex: none;
			width: var(--control);
			padding: 0;
		}
		.listed .quiet span {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		form {
			margin-top: 1rem;
		}
	}
</style>
