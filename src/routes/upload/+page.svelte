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

	const names = (formats: string[]) => formats.map((format) => format.toUpperCase()).join(' and ');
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
			<div class="row pair">
				<label class="button"><Icon name="file" size={20} />Files<input type="file" aria-label="Choose files" multiple accept=".flac,.mp3,.m4a,.m4b,.lrc,audio/*" onchange={choose} /></label>
				<label class="button quiet"><Icon name="folder" size={20} />Folder<input type="file" aria-label="Choose a folder" webkitdirectory onchange={choose} /></label>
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
				{#if album.convertible.count}
					{const { count: songs, size: before, smaller, others, lossless, lossy } = $derived(album.convertible)}
					{const replaced = $derived([...(lossless && !album.keepLossless ? ['flac'] : []), ...(album.keepLossy ? [] : lossy)])}
					<div class="convert">
						<label class="check"><input type="checkbox" bind:checked={album.convert} aria-describedby="convert-{index}" /> Convert to Opus</label>
						<small id="convert-{index}">
							{count(songs, 'song')}: {size(before)} become about {size(smaller)}. The server does this in the background.
							{#if others}{count(others, 'other song')} {others === 1 ? 'stays as it is' : 'stay as they are'}, because converting would not help.{/if}
						</small>
						{#if album.convert}
							{#if lossless}
								<label class="check"><input type="checkbox" bind:checked={album.keepLossless} /> Keep the FLAC originals</label>
							{/if}
							{#if lossy.length}
								<label class="check"><input type="checkbox" bind:checked={album.keepLossy} /> Keep the {names(lossy)} originals</label>
							{/if}
							{#if lossless && album.keepLossless || lossy.length && album.keepLossy}
								<small>Opus plays unless someone chooses high quality.</small>
							{/if}
							{#if replaced.length}
								<small>The {names(replaced)} originals are deleted from the server afterwards, which cannot be undone. Keep your own copy of them.</small>
							{/if}
						{/if}
					</div>
				{/if}
				<p class="error" role="alert">{album.error}</p>
				{#if !album.ready}<p><small>Available once every song is uploaded.</small></p>{/if}
				<div class="row pair">
					<button disabled={!album.ready || album.busy}><Icon name="add" size={20} />{album.busy ? 'Adding…' : 'Add to library'}</button>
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
	.convert {
		margin-top: 1rem;
	}
	.convert small {
		display: block;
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
