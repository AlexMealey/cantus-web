<script lang="ts">
	import { page } from '$app/state';
	import { messageOf, unwrap } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import { count } from '#lib/format.js';
	import { fromSongs } from '#lib/player/items.js';
	import { player } from '#lib/player/player.svelte.js';
	import AlbumGrid from '#lib/ui/AlbumGrid.svelte';
	import Combine from '#lib/ui/Combine.svelte';
	import SongList from '#lib/ui/SongList.svelte';

	const details = fetched(() =>
		unwrap(app.api.GET('/api/v1/artists/{id}', { params: { path: { id: page.params.id! } } }))
	);
	const songs = $derived(fromSongs(details.data?.songs ?? []));
	let combining = $state(false);
	let dialog = $state<HTMLDialogElement>();
	let name = $state('');
	let error = $state('');

	async function rename() {
		error = '';
		try {
			const params = { path: { id: details.data!.artist.id } };
			await unwrap(app.api.PATCH('/api/v1/artists/{id}', { params, body: { name } }));
			await details.reload();
			dialog?.close();
		} catch (e) {
			error = messageOf(e);
		}
	}
</script>

<main class="wide">
	<p class="error" role="alert">{details.error}</p>
	{#if details.data}
		{@render content(details.data)}
	{/if}
</main>

{#snippet content({ artist, releases, appears_on }: NonNullable<typeof details.data>)}
	<h1>{artist.name}</h1>
	<p class="muted">{count(releases.length, 'album')} · {count(artist.song_count, 'song')}</p>
	<div class="row actions">
		{#if songs.length}<button onclick={() => player.play(app.server!, songs)}>Play</button>{/if}
		{#if app.can('edit_any')}
			<button class="quiet" onclick={() => ((name = artist.name), (error = ''), dialog?.showModal())}>Rename</button>
		{/if}
		{#if app.can('merge')}<button class="quiet" onclick={() => (combining = true)}>Combine</button>{/if}
	</div>
	<dialog bind:this={dialog} aria-labelledby="rename-title">
		<h2 id="rename-title">Rename artist</h2>
		<form onsubmit={(e) => (e.preventDefault(), rename())}>
			<input aria-label="Name" bind:value={name} required maxlength="300" />
			<p class="error" role="alert">{error}</p>
			<div class="row"><button>Save</button><button type="button" class="quiet" onclick={() => dialog?.close()}>Cancel</button></div>
		</form>
	</dialog>
	{#if combining}
		<Combine kind="artist" id={artist.id} name={artist.name} onclose={() => (combining = false)} ondone={details.reload} />
	{/if}
	{#if releases.length}
		<h2>Albums</h2>
		<AlbumGrid {releases} />
	{/if}
	{#if appears_on.length}
		<h2>Appears on</h2>
		<AlbumGrid releases={appears_on} />
	{/if}
	{#if songs.length}
		<h2>Songs</h2>
		<SongList items={songs} onplay={(index) => player.play(app.server!, songs, index)} />
	{/if}
{/snippet}

<style>
	.actions {
		margin-bottom: 2rem;
	}
	dialog input {
		background: var(--bg);
	}
</style>
