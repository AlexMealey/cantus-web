<script lang="ts" generics="T extends TrackForm">
	import { onMount, type Snippet } from 'svelte';
	import type { AlbumForm, TrackForm } from '#lib/albums/form.svelte.js';
	import { ApiError, messageOf } from '#lib/api/client.js';
	import { count, kinds } from '#lib/format.js';
	import { lookup } from '#lib/lookup.svelte.js';
	import { findLyrics, lyrics } from '#lib/lyrics/lyrics.svelte.js';
	import { splitArtists } from '#lib/upload/albums.js';
	import FindAlbum from './FindAlbum.svelte';
	import Icon from './Icon.svelte';

	type Props = { album: AlbumForm<T>; onremove: (track: T) => void; note?: Snippet<[T]> };
	let { album, onremove, note }: Props = $props();
	const id = $props.id();
	let finding = $state(false);
	let artists = $state('');
	let status = $state('');
	let searching = $state(false);
	onMount(() => void lookup.check().catch(() => {}));

	async function chooseCover(event: Event & { currentTarget: HTMLInputElement }) {
		const file = event.currentTarget.files?.[0];
		event.currentTarget.value = '';
		album.error = '';
		try {
			if (file) await album.setCover(file);
		} catch (e) {
			album.error = messageOf(e);
		}
	}

	const mainArtist = (track: TrackForm) => splitArtists(track.artists || album.artists)[0] ?? '';

	const editLyrics = (track: TrackForm) =>
		lyrics.edit({
			title: track.title,
			artist: mainArtist(track),
			seconds: track.seconds,
			load: () => track.loadLyrics(),
			save: (text) => track.saveLyrics(text)
		});

	/** Only takes lyrics of recordings that are exactly as long. The rest is for a person to judge. */
	async function findAllLyrics() {
		searching = true;
		let [found, had] = [0, 0];
		try {
			for (const [index, track] of album.tracks.entries()) {
				status = `Looking for lyrics, song ${index + 1} of ${album.tracks.length}…`;
				if (await track.loadLyrics()) {
					had++;
					continue;
				}
				const [best] = await findLyrics(track.title, mainArtist(track), track.seconds);
				if (!best?.same_length) continue;
				await track.saveLyrics(best.text);
				found++;
			}
			const missing = album.tracks.length - found - had;
			status = `Found lyrics for ${count(found, 'song')}.${missing ? ` ${missing} still ${missing === 1 ? 'has' : 'have'} none.` : ''}`;
		} catch (e) {
			status = `Stopped after ${count(found, 'song')}. ${e instanceof ApiError ? e.message : messageOf(e)}`;
		}
		searching = false;
	}
</script>

<div class="details">
	<div class="cover">
		{#if album.coverUrl}<img src={album.coverUrl} alt="Cover" />{/if}
		<label class="button quiet">{album.coverUrl ? 'Change' : 'Add cover'}
			<input type="file" accept="image/jpeg,image/png,image/webp" onchange={chooseCover} /></label>
	</div>
	<div class="fields">
		<div class="field"><label for="{id}-title">Album title</label><input id="{id}-title" bind:value={album.title} required maxlength="300" /></div>
		<div class="field">
			<label for="{id}-artists">Album artists</label>
			<input id="{id}-artists" bind:value={album.artists} required aria-describedby="{id}-hint" />
			<small id="{id}-hint">Separate several artists with a semicolon.</small>
		</div>
		<div class="row">
			<div class="field">
				<label for="{id}-kind">Type</label>
				<select id="{id}-kind" bind:value={album.kind}>
					{#each Object.entries(kinds) as [value, label] (value)}<option {value}>{label}</option>{/each}
				</select>
			</div>
			<div class="field short"><label for="{id}-year">Year</label><input id="{id}-year" bind:value={album.year} inputmode="numeric" pattern="[0-9]{'{4}'}" title="Four digits" /></div>
		</div>
	</div>
</div>

<div class="row">
	{#if lookup.enabled}
		<button type="button" class="quiet" onclick={() => (finding = true)}>Find on MusicBrainz</button>
		<button type="button" class="quiet" disabled={searching} onclick={findAllLyrics}>Find all lyrics</button>
	{/if}
	<details>
		<summary>Change all songs</summary>
		<div class="row bulk">
			<input aria-label="Artists for all songs" placeholder="Artists for all songs" bind:value={artists} />
			<button type="button" class="quiet" disabled={!artists.trim()} onclick={() => {
				for (const track of album.tracks) track.artists = artists;
				artists = '';
			}}>Use for all</button>
			<button type="button" class="quiet" onclick={() => album.renumber()}>Number in this order</button>
		</div>
	</details>
</div>
<p role="status">{status}</p>

<ol>
	{#each album.tracks as track (track)}
		<li>
			<div class="track">
				<label class="tiny"><small aria-hidden="true">Disc</small><input aria-label="Disc" type="number" min="1" max="999" required bind:value={track.disc} /></label>
				<label class="tiny"><small aria-hidden="true">Track</small><input aria-label="Track number" type="number" min="1" max="9999" required bind:value={track.number} /></label>
				<label class="grow"><small aria-hidden="true">Title</small><input aria-label="Song title" bind:value={track.title} required maxlength="300" /></label>
				<label class="grow"><small aria-hidden="true">Artists</small><input aria-label="Song artists" bind:value={track.artists} placeholder={album.artists} /></label>
				<button type="button" class="quiet icon" aria-label="Lyrics of {track.title}" onclick={() => editLyrics(track)}><Icon name="lyrics" /></button>
				<button type="button" class="quiet icon" aria-label="Leave out {track.title}" onclick={() => onremove(track)}><Icon name="remove" /></button>
			</div>
			{@render note?.(track)}
		</li>
	{/each}
</ol>

{#if finding}
	<FindAlbum {album} onclose={(message) => {
		finding = false;
		if (message) status = message;
	}} />
{/if}

<style>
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
	.bulk {
		margin-top: 0.5rem;
	}
	.bulk input {
		flex: 1 1 12rem;
		width: auto;
	}
	p {
		margin: 0;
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
</style>
