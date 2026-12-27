<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { SavedAlbum } from '#lib/albums/form.svelte.js';
	import { unwrap } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import AlbumFields from '#lib/ui/AlbumFields.svelte';
	import { menu } from '#lib/ui/menu.svelte.js';
	import { requested } from '#lib/ui/requested.svelte.js';

	const id = $derived(page.params.id!);
	const album = fetched(async () => {
		const server = app.server!;
		const details = await unwrap(app.api.GET('/api/v1/releases/{id}', { params: { path: { id } } }));
		return new SavedAlbum(server, details);
	});

	let finding = $state(false);
	requested(() => !!album.data, { find: () => (finding = true) });

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (!(await album.data!.save())) return;
		menu.say('Album saved');
		await goto(`/album/${id}`);
	}
</script>

<main>
	<h1>Edit album</h1>
	<p class="error" role="alert">{album.error}</p>
	{#if album.data}
		<form class="card panels" onsubmit={save}>
			<AlbumFields album={album.data} bind:finding onremove={(track) => {
				const form = album.data!;
				form.tracks = form.tracks.filter((other) => other !== track);
			}} />
			<p><small>Lyrics are saved at once, everything else with the button below. You can undo changes for 30 days in the <a href="/history">history</a>.</small></p>
			<p class="error" role="alert">{album.data.error}</p>
			<div class="row pair sticky">
				<button disabled={album.data.busy || !album.data.tracks.length}>{album.data.busy ? 'Saving…' : 'Save'}</button>
				<a class="button quiet" href="/album/{id}">Cancel</a>
			</div>
		</form>
	{/if}
</main>

<style>
	form {
		padding: 1.25rem;
	}
	p {
		margin: 0;
	}
</style>
