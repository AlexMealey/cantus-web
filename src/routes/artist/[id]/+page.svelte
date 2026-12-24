<script lang="ts">
	import { page } from '$app/state';
	import { unwrap } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import { count } from '#lib/format.js';
	import { fromSongs } from '#lib/player/items.js';
	import { player } from '#lib/player/player.svelte.js';
	import AlbumGrid from '#lib/ui/AlbumGrid.svelte';
	import SongList from '#lib/ui/SongList.svelte';

	const details = fetched(() =>
		unwrap(app.api.GET('/api/v1/artists/{id}', { params: { path: { id: page.params.id! } } }))
	);
	const songs = $derived(fromSongs(details.data?.songs ?? []));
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
	{#if songs.length}
		<p><button onclick={() => player.play(app.server!, songs)}>Play</button></p>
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
