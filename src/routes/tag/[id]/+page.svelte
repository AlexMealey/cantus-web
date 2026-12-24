<script lang="ts">
	import { page } from '$app/state';
	import { unwrap } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import { count } from '#lib/format.js';
	import { fromSongs } from '#lib/player/items.js';
	import { player } from '#lib/player/player.svelte.js';
	import { kindNames } from '#lib/tags.js';
	import AlbumGrid from '#lib/ui/AlbumGrid.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import SongList from '#lib/ui/SongList.svelte';

	const id = $derived(page.params.id!);
	const details = fetched(() => unwrap(app.api.GET('/api/v1/tags/{id}', { params: { path: { id } } })));
	const tag = $derived(details.data?.tag);
	const releases = $derived(details.data?.releases ?? []);
	const songs = $derived(fromSongs(details.data?.songs ?? []));
</script>

<main class="wide">
	<p class="error" role="alert">{details.error}</p>
	{#if tag}
		<h1>{tag.name}</h1>
		<p class="muted">{tag.kind === 'other' ? 'Tag' : kindNames[tag.kind]} · {count(tag.song_count, 'song')}</p>
		<div class="row actions">
			<button onclick={() => player.play(app.server!, songs)}><Icon name="play" size={18} />Play</button>
		</div>
		{#if releases.length}
			<h2>Albums</h2>
			<AlbumGrid {releases} />
		{/if}
		<h2>Songs</h2>
		<SongList items={songs} onplay={(index) => player.play(app.server!, songs, index)} />
		{#if tag.song_count > songs.length}<p class="muted">Only the first {songs.length} are shown.</p>{/if}
	{/if}
</main>

<style>
	.actions {
		margin-bottom: 2rem;
	}
</style>
