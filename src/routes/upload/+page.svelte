<script lang="ts">
	import { app } from '#lib/app.svelte.js';
	import { count, size } from '#lib/format.js';
	import AlbumFields from '#lib/ui/AlbumFields.svelte';
	import { droppedFiles } from '#lib/upload/files.js';
	import { uploads, type AlbumUpload, type TrackUpload } from '#lib/upload/uploads.svelte.js';

	let published = $state.raw<{ id: string; title: string; duplicates: number }[]>([]);
	let over = $state(false);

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

	async function publish(event: SubmitEvent, album: AlbumUpload) {
		event.preventDefault();
		const added = await uploads.publish(album);
		if (!added) return;
		const { id, title } = added.release;
		published = [{ id, title, duplicates: added.possible_duplicates }, ...published];
	}

	function status(track: TrackUpload): string {
		if (track.state === 'failed') return track.error;
		if (track.state === 'waiting') return 'Waiting';
		if (track.state === 'sending') return track.progress < 1 ? `Uploading ${Math.floor(track.progress * 100)}%` : 'Checking';
		const existing = track.result?.existing;
		return existing ? `Already in the library as “${existing.title}”. It will be linked, not stored twice.` : 'Uploaded';
	}
	import Icon from '#lib/ui/Icon.svelte';
</script>

<main>
	<h1>Add music</h1>
	{#if !app.can('upload')}
		<p>You do not have permission to add music. Ask an administrator for it.</p>
	{:else}
		<!-- Dropping is an extra; the two inputs do the same. -->
		<div class={['drop', over && 'over']} role="group" aria-label="Choose music"
			ondragover={(e) => (e.preventDefault(), (over = true))} ondragleave={() => (over = false)} ondrop={drop}>
			<p>FLAC, MP3 or M4A. Drop files or folders here, or choose them. Lyrics in .lrc files are added to songs of the same name.</p>
			<div class="row">
				<label class="button"><Icon name="file" size={20} />Choose files<input type="file" multiple accept=".flac,.mp3,.m4a,.m4b,.lrc,audio/*" onchange={choose} /></label>
				<label class="button quiet"><Icon name="folder" size={20} />Choose a folder<input type="file" webkitdirectory onchange={choose} /></label>
			</div>
		</div>
		<div role="status">
			{#if uploads.reading}<p>Reading tags, {uploads.reading} left…</p>{/if}
			{#if uploads.skipped}<p class="muted">{uploads.skipped} other {uploads.skipped === 1 ? 'file was' : 'files were'} left out.</p>{/if}
			{#each published as album (album.id)}
				<p>
					Added <a href="/album/{album.id}">{album.title}</a>.
					{#if album.duplicates}
						{count(album.duplicates, 'song')} on it may already be in the library.
						{#if app.can('merge')}<a href="/duplicates">Compare them</a>{:else}Someone with permission can combine them.{/if}
					{/if}
				</p>
			{/each}
		</div>

		{#each uploads.albums as album, index (album)}
			<form class="card" aria-label={album.title || 'Untitled album'} onsubmit={(e) => publish(e, album)}>
				<AlbumFields {album} onremove={(track) => uploads.removeTrack(album, track)}>
					{#snippet note(track)}
						<div class="row">
							<small class={{ error: track.state === 'failed' }}>{status(track)}{track.lyrics ? ' · With lyrics' : ''}</small>
							{#if track.state === 'failed'}<button type="button" class="link" onclick={() => uploads.retry(track)}>Try again</button>{/if}
						</div>
						{#if track.state === 'sending'}<progress value={track.progress} aria-label="Upload of {track.title}"></progress>{/if}
					{/snippet}
				</AlbumFields>
				{#if album.large.optional}
					<div class="smaller">
						<label class="check"><input type="checkbox" bind:checked={album.keepOriginals} aria-describedby="smaller-{index}" /> Also keep the originals (FLAC and other large files)</label>
						<small id="smaller-{index}">
							{count(album.large.count, 'large song')}: {size(album.large.size)} become about {size(album.large.smaller)} (Opus).
							{#if album.keepOriginals}Both are stored, and everyone can switch to the originals.{:else}The originals are deleted from the server afterwards, which cannot be undone. Keep your own copy of them.{/if}
						</small>
					</div>
				{:else if album.large.count}
					<div class="smaller">
						<label class="check"><input type="checkbox" bind:checked={album.makeSmaller} aria-describedby="smaller-{index}" /> Also make smaller files for streaming</label>
						<small id="smaller-{index}">
							{count(album.large.count, 'large song')}: {size(album.large.size)} become about {size(album.large.smaller)} (Opus). The server does this slowly in the background. The originals stay, and everyone can switch to them.
						</small>
					</div>
				{/if}
				<p class="error" role="alert">{album.error}</p>
				<div class="row">
					<button disabled={!album.ready || album.busy}><Icon name="add" size={20} />{album.busy ? 'Adding…' : 'Add to library'}</button>
					<button type="button" class="quiet" disabled={album.busy} onclick={() => uploads.removeAlbum(album)}><Icon name="delete" size={20} />Discard</button>
					{#if !album.ready}<small>Available once every song is uploaded.</small>{/if}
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
	.smaller {
		margin-top: 1rem;
	}
	small.error {
		color: var(--danger);
	}
	progress {
		width: 100%;
		height: 4px;
		accent-color: var(--accent);
	}
</style>
