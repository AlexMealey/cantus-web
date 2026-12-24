<script lang="ts">
	import { app } from '#lib/app.svelte.js';
	import { messageOf } from '#lib/api/client.js';
	import Icon from '#lib/ui/Icon.svelte';
	import { kinds } from '#lib/format.js';
	import { droppedFiles } from '#lib/upload/files.js';
	import { uploads, type AlbumUpload, type TrackUpload } from '#lib/upload/uploads.svelte.js';

	let published = $state.raw<{ id: string; title: string }[]>([]);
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
		const title = album.title;
		const id = await uploads.publish(album);
		if (id) published = [{ id, title }, ...published];
	}

	async function chooseCover(event: Event & { currentTarget: HTMLInputElement }, album: AlbumUpload) {
		const file = event.currentTarget.files?.[0];
		event.currentTarget.value = '';
		album.error = '';
		try {
			if (file) await album.setCover(file);
		} catch (e) {
			album.error = messageOf(e);
		}
	}

	function status(track: TrackUpload): string {
		if (track.state === 'failed') return track.error;
		if (track.state === 'waiting') return 'Waiting';
		if (track.state === 'sending') return track.progress < 1 ? `Uploading ${Math.floor(track.progress * 100)}%` : 'Checking';
		const existing = track.result?.existing;
		return existing ? `Already in the library as “${existing.title}”. It will be linked, not stored twice.` : 'Uploaded';
	}
</script>

<main>
	<h1>Add music</h1>
	{#if !app.can('upload')}
		<p>You do not have permission to add music. Ask an administrator for it.</p>
	{:else}
		<!-- Dropping is an extra; the two inputs do the same. -->
		<div class={['drop', over && 'over']} role="group" aria-label="Choose music"
			ondragover={(e) => (e.preventDefault(), (over = true))} ondragleave={() => (over = false)} ondrop={drop}>
			<p>FLAC, MP3 or M4A. Drop files or folders here, or choose them.</p>
			<div class="row">
				<label class="button">Choose files<input type="file" multiple accept=".flac,.mp3,.m4a,.m4b,audio/*" onchange={choose} /></label>
				<label class="button quiet">Choose a folder<input type="file" webkitdirectory onchange={choose} /></label>
			</div>
		</div>
		<div role="status">
			{#if uploads.reading}<p>Reading tags, {uploads.reading} left…</p>{/if}
			{#if uploads.skipped}<p class="muted">{uploads.skipped} other {uploads.skipped === 1 ? 'file was' : 'files were'} left out.</p>{/if}
			{#each published as album (album.id)}<p>Added <a href="/album/{album.id}">{album.title}</a>.</p>{/each}
		</div>

		{#each uploads.albums as album, a (album)}
			<form class="card" aria-label={album.title || 'Untitled album'} onsubmit={(e) => publish(e, album)}>
				<div class="details">
					<div class="cover">
						{#if album.coverUrl}<img src={album.coverUrl} alt="Cover" />{/if}
						<label class="button quiet">{album.coverUrl ? 'Change' : 'Add cover'}
							<input type="file" accept="image/jpeg,image/png,image/webp" onchange={(e) => chooseCover(e, album)} /></label>
					</div>
					<div class="fields">
						<div class="field"><label for="title-{a}">Album title</label><input id="title-{a}" bind:value={album.title} required maxlength="300" /></div>
						<div class="field">
							<label for="artists-{a}">Album artists</label>
							<input id="artists-{a}" bind:value={album.artists} required aria-describedby="artists-hint-{a}" />
							<small id="artists-hint-{a}">Separate several artists with a semicolon.</small>
						</div>
						<div class="row">
							<div class="field">
								<label for="kind-{a}">Type</label>
								<select id="kind-{a}" bind:value={album.kind}>
									{#each Object.entries(kinds) as [value, label] (value)}<option {value}>{label}</option>{/each}
								</select>
							</div>
							<div class="field short"><label for="year-{a}">Year</label><input id="year-{a}" bind:value={album.year} inputmode="numeric" pattern="[0-9]{'{4}'}" title="Four digits" /></div>
						</div>
					</div>
				</div>
				<ol>
					{#each album.tracks as track (track)}
						<li>
							<div class="track">
								<label class="tiny"><small aria-hidden="true">Disc</small><input aria-label="Disc" type="number" min="1" max="999" required bind:value={track.disc} /></label>
								<label class="tiny"><small aria-hidden="true">Track</small><input aria-label="Track number" type="number" min="1" max="9999" required bind:value={track.number} /></label>
								<label class="grow"><small aria-hidden="true">Title</small><input aria-label="Song title" bind:value={track.title} required maxlength="300" /></label>
								<label class="grow"><small aria-hidden="true">Artists</small><input aria-label="Song artists" bind:value={track.artists} placeholder={album.artists} /></label>
								<button type="button" class="quiet icon" aria-label="Leave out {track.title}" onclick={() => uploads.removeTrack(album, track)}><Icon name="remove" /></button>
							</div>
							<div class="row">
								<small class={{ error: track.state === 'failed' }}>{status(track)}</small>
								{#if track.state === 'failed'}<button type="button" class="link" onclick={() => uploads.retry(track)}>Try again</button>{/if}
							</div>
							{#if track.state === 'sending'}<progress value={track.progress} aria-label="Upload of {track.title}"></progress>{/if}
						</li>
					{/each}
				</ol>
				<p class="error" role="alert">{album.error}</p>
				<div class="row">
					<button disabled={!album.ready || album.publishing}>{album.publishing ? 'Adding…' : 'Add to library'}</button>
					<button type="button" class="quiet" disabled={album.publishing} onclick={() => uploads.removeAlbum(album)}>Discard</button>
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
		margin-bottom: 0.35rem;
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
	small.error {
		color: var(--danger);
	}
	progress {
		width: 100%;
		height: 4px;
		accent-color: var(--accent);
	}
</style>
