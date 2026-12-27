<script lang="ts">
	import { page } from '$app/state';
	import { refreshAlbum } from '#lib/albums/refresh.js';
	import { app } from '#lib/app.svelte.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import { count, kinds, length, quality } from '#lib/format.js';
	import { getAlbum } from '#lib/offline/library.js';
	import { fromAlbum } from '#lib/player/items.js';
	import { player } from '#lib/player/player.svelte.js';
	import { quality as choice } from '#lib/player/quality.svelte.js';
	import { commonTags } from '#lib/tags.js';
	import Combine from '#lib/ui/Combine.svelte';
	import Cover from '#lib/ui/Cover.svelte';
	import DownloadButton from '#lib/ui/DownloadButton.svelte';
	import { menu } from '#lib/ui/menu.svelte.js';
	import { requested } from '#lib/ui/requested.svelte.js';
	import { albumTarget, deleteAlbum, mayDelete } from '#lib/ui/targets.js';
	import TagLinks from '#lib/ui/TagLinks.svelte';
	import SongRow from '#lib/ui/SongRow.svelte';

	const id = $derived(page.params.id!);
	const details = fetched(() => getAlbum(id));
	const album = $derived(details.data);
	const release = $derived(album?.release);
	const discs = $derived(new Set(album?.tracks.map((track) => track.disc)).size);
	const songs = $derived(album ? fromAlbum(album) : []);
	let combining = $state(false);

	requested(() => !!album, { combine: () => (combining = true) });
	import Icon from '#lib/ui/Icon.svelte';
	import IconButton from '#lib/ui/IconButton.svelte';
</script>

<main class="wide">
	<p class="error" role="alert">{details.error}</p>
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
				<TagLinks tags={commonTags(album.tracks)} />
				<div class="row actions">
					<button onclick={() => player.play(app.server!, songs)}><Icon name="play" size={18} />Play</button>
					<DownloadButton content={{ kind: 'album', details: album }} />
					{#if app.canEdit(release.added_by)}<IconButton label="Edit" icon="edit" class="quiet roomy" href="/album/{release.id}/edit" />{/if}
					{#if app.canEdit(release.added_by)}<IconButton label="Update details" icon="refresh" class="quiet roomy" onclick={() => refreshAlbum(release.id)} />{/if}
					{#if app.can('merge')}<IconButton label="Combine" icon="combine" class="quiet roomy" onclick={() => (combining = true)} />{/if}
					{#if mayDelete(release)}<IconButton label="Delete" icon="delete" class="quiet roomy" onclick={() => deleteAlbum(release)} />{/if}
					<IconButton label="More" icon="more" onclick={(e) => menu.openAt(albumTarget(release), e)} />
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
					<SongRow item={songs[index]} number={track.number} detail={quality(track.audio) + (choice.small(songs[index]) ? ' → Opus' : '')}
						onplay={() => player.play(app.server!, songs, index)} />
				</li>
			{/each}
		</ol>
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
