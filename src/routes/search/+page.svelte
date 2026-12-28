<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount, untrack } from 'svelte';
	import { app } from '#lib/app.svelte.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import { getArtists, search } from '#lib/offline/library.js';
	import { fromSongs } from '#lib/player/items.js';
	import { player } from '#lib/player/player.svelte.js';
	import AlbumGrid from '#lib/ui/AlbumGrid.svelte';
	import ArtistList from '#lib/ui/ArtistList.svelte';
	import FixArtists from '#lib/ui/FixArtists.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { knownTags } from '#lib/ui/knownTags.svelte.js';
	import TagLinks from '#lib/ui/TagLinks.svelte';
	import SongList from '#lib/ui/SongList.svelte';

	let text = $state(untrack(() => page.url.searchParams.get('q') ?? ''));
	let query = $state(untrack(() => text.trim()));
	let input = $state<HTMLInputElement>();
	let timer: ReturnType<typeof setTimeout>;
	onMount(() => {
		void knownTags.load();
		if (matchMedia('(pointer: fine)').matches) input?.focus();
		return () => clearTimeout(timer);
	});

	function typed() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			query = text.trim();
			// Coming back from an album shows the same results.
			void goto(query ? `/search?q=${encodeURIComponent(query)}` : '/search', { replace: true, reset: false });
		}, 250);
	}

	const results = fetched(async () => {
		const q = query;
		return q ? search(q) : undefined;
	});
	const artists = fetched(getArtists);
	const songs = $derived(fromSongs(results.data?.songs ?? []));
	const nothing = $derived(
		results.data && !results.data.tags.length && !results.data.artists.length && !results.data.releases.length && !results.data.songs.length
	);
</script>

<main class="wide">
	<h1>Search</h1>
	<form role="search" onsubmit={(e) => e.preventDefault()}>
		<input bind:this={input} type="search" aria-label="Search" placeholder="Songs, albums, artists, tags" bind:value={text} oninput={typed} />
	</form>
	<p class="error" role="alert">{query ? results.error : artists.error}</p>
	<p role="status">{nothing ? `Nothing found for “${query}”.` : ''}</p>
	{#if results.data}
		{#if results.data.tags.length}
			<h2>Tags</h2>
			<TagLinks tags={results.data.tags} />
		{/if}
		{#if results.data.artists.length}
			<h2>Artists</h2>
			<ArtistList artists={results.data.artists} />
		{/if}
		{#if results.data.releases.length}
			<h2>Albums</h2>
			<AlbumGrid releases={results.data.releases} />
		{/if}
		{#if songs.length}
			<h2>Songs</h2>
			<SongList items={songs} onplay={(index) => player.play(app.server!, songs, index)} />
		{/if}
	{:else if !query && artists.data?.items.length}
		{#if knownTags.all.length}
			<h2>All tags</h2>
			<div class="tags">
				<TagLinks tags={knownTags.all.slice(0, 100)} />
				{#if app.can('upload') || app.can('edit_any')}<a class="button quiet" href="/tags"><Icon name="tag" size={20} />Change tags</a>{/if}
			</div>
		{/if}
		<h2>All artists</h2>
		{#if app.can('edit_any')}<FixArtists />{/if}
		<ArtistList artists={artists.data.items} />
		{#if artists.data.total > artists.data.items.length}
			<p class="muted">Search to find the other {artists.data.total - artists.data.items.length}.</p>
		{/if}
	{/if}
</main>

<style>
	.tags {
		margin-bottom: 2rem;
	}
	form {
		max-width: 36rem;
		margin-bottom: 2rem;
	}
</style>
