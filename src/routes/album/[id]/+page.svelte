<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { messageOf, unwrap } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import { count, kinds, length, names, quality } from '#lib/format.js';
	import { getAlbum } from '#lib/offline/library.js';
	import { fromAlbum } from '#lib/player/items.js';
	import { player } from '#lib/player/player.svelte.js';
	import Combine from '#lib/ui/Combine.svelte';
	import Cover from '#lib/ui/Cover.svelte';
	import DownloadButton from '#lib/ui/DownloadButton.svelte';
	import { menu } from '#lib/ui/menu.svelte.js';
	import SongRow from '#lib/ui/SongRow.svelte';

	const details = fetched(() => getAlbum(page.params.id!));
	const album = $derived(details.data);
	const release = $derived(album?.release);
	let error = $state('');
	let busy = $state(false);
	let dialog = $state<HTMLDialogElement>();
	const discs = $derived(new Set(album?.tracks.map((track) => track.disc)).size);
	const mayDelete = $derived(app.can('delete_any') || (app.can('upload') && release?.added_by === app.user?.id));
	const songs = $derived(album ? fromAlbum(album) : []);
	let combining = $state(false);

	async function remove() {
		busy = true;
		error = '';
		try {
			const id = album!.release.id;
			await unwrap(app.api.DELETE('/api/v1/releases/{id}', { params: { path: { id } } }));
			player.remove((item) => item.albumId === id);
			menu.say('Album deleted. You can undo this in the history.');
			await goto('/');
		} catch (e) {
			error = messageOf(e);
		}
		dialog?.close();
		busy = false;
	}
</script>

<main class="wide">
	<p class="error" role="alert">{error || details.error}</p>
	{#if album && release}
		<div class="head">
			<div class="art"><Cover id={release.cover_id} /></div>
			<div>
				<h1>{release.title}</h1>
				<p>
					{#each release.artists as artist, index (artist.id)}{index ? ', ' : ''}<a class="artist" href="/artist/{artist.id}">{artist.name}</a>{/each}
				</p>
				<p class="muted">
					{[kinds[release.kind], release.year, count(release.track_count, 'song'),
						length(release.duration_ms / 1000)].filter(Boolean).join(' · ')}
				</p>
				<div class="row">
					<button onclick={() => player.play(app.server!, songs)}>Play</button>
					<button class="quiet" onclick={() => menu.open(release.title, songs)}>More</button>
					<DownloadButton content={{ kind: 'album', details: album }} />
					{#if app.canEdit(release.added_by)}<a class="button quiet" href="/album/{release.id}/edit">Edit</a>{/if}
					{#if app.can('merge')}<button class="quiet" onclick={() => (combining = true)}>Combine</button>{/if}
					{#if mayDelete}<button class="quiet" onclick={() => dialog?.showModal()}>Delete</button>{/if}
				</div>
			</div>
		</div>
		{#if album.possible_duplicates && app.can('merge')}
			<p>{count(album.possible_duplicates, 'song')} on this album may be in the library twice. <a href="/duplicates">Compare them</a></p>
		{/if}
		<ol>
			{#each album.tracks as track, index (track.id)}
				{#if discs > 1 && track.disc !== album.tracks[index - 1]?.disc}<li class="disc"><h2>Disc {track.disc}</h2></li>{/if}
				<li>
					<SongRow item={songs[index]} number={track.number} detail={quality(track.audio)}
						albumArtists={names(release.artists)} onplay={() => player.play(app.server!, songs, index)} />
				</li>
			{/each}
		</ol>
		<dialog bind:this={dialog} aria-labelledby="delete-title">
			<h2 id="delete-title">Delete “{release.title}”?</h2>
			<p>Its songs are deleted for everyone, except those that are also on another album. They also leave everyone's playlists. You can undo this for 30 days.</p>
			<div class="row">
				<button class="danger" disabled={busy} onclick={remove}>Delete album</button>
				<button class="quiet" disabled={busy} onclick={() => dialog?.close()}>Keep it</button>
			</div>
		</dialog>
		{#if combining}
			<Combine kind="album" id={release.id} name={release.title} onclose={() => (combining = false)} ondone={details.reload} />
		{/if}
	{/if}
</main>

<style>
	.artist {
		color: inherit;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.disc h2 {
		margin: 1.5rem 0 0.5rem;
	}
</style>
