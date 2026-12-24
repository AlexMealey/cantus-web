<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { clock } from '#lib/format.js';
	import { player } from '#lib/player/player.svelte.js';
	import Controls from '#lib/ui/Controls.svelte';
	import Cover from '#lib/ui/Cover.svelte';
	import LyricsView from '#lib/ui/LyricsView.svelte';
	import PartyButton from '#lib/ui/PartyButton.svelte';
	import Seek from '#lib/ui/Seek.svelte';
	import SongList from '#lib/ui/SongList.svelte';
	import Volume from '#lib/ui/Volume.svelte';

	const song = $derived(player.current);
	let showLyrics = $state(untrack(() => page.url.searchParams.has('lyrics')));
</script>

<main class="wide">
	{#if song}
		<div class="columns">
			<section aria-label="Player">
				<div class="art"><Cover id={song.coverId} /></div>
				<h1>{song.title}</h1>
				<p class="credits">
					{#each song.artists as artist, index (artist.id)}{index ? ', ' : ''}<a href="/artist/{artist.id}">{artist.name}</a>{/each}
					· <a href="/album/{song.albumId}">{song.album}</a>
				</p>
				<p class="error" role="alert">{player.error}</p>
				<Seek />
				<div class="times"><small>{clock(player.position)}</small><small>{clock(song.duration)}</small></div>
				<Controls />
				<div class="volume"><Volume /></div>
				<PartyButton />
			</section>
			<section aria-label={showLyrics ? 'Lyrics' : 'Queue'}>
				<div class="row tabs">
					<button class={{ quiet: showLyrics }} aria-pressed={!showLyrics} onclick={() => (showLyrics = false)}>Queue</button>
					<button class={{ quiet: !showLyrics }} aria-pressed={showLyrics} onclick={() => (showLyrics = true)}>Lyrics</button>
				</div>
				{#if showLyrics}
					<LyricsView {song} />
				{:else}
				<SongList
					items={player.queue.items}
					current={player.queue.index}
					onplay={(index) => player.jump(index)}
					onmove={player.canControl ? (from, to) => player.move(from, to) : undefined}
					onremove={!player.canControl ? undefined : (index) => {
						const unwanted = player.queue.items[index];
						player.remove((item) => item === unwanted);
					}}
					removeLabel="Remove from queue"
				/>
				{/if}
			</section>
		</div>
	{:else}
		<h1>Nothing is playing</h1>
		<p class="muted">Choose a song or an album to start.</p>
		<a class="button" href="/">Go to Home</a>
	{/if}
</main>

<style>
	.tabs {
		margin-bottom: 1rem;
	}
	.columns {
		display: grid;
		gap: 1rem 3rem;
	}
	.columns > * {
		min-width: 0;
		margin-top: 0;
	}
	[aria-label='Player'] {
		width: 100%;
		max-width: 26rem;
		margin-inline: auto;
		text-align: center;
	}
	.art {
		width: min(100%, 38vh);
		min-width: 12rem;
		margin: 0 auto 1.5rem;
		--cover-radius: 32px;
	}
	h1 {
		margin-bottom: 0.35rem;
		font-size: 1.6rem;
	}
	.credits {
		margin: 0 0 1rem;
		color: var(--muted);
	}
	.credits a {
		color: inherit;
	}
	.times {
		display: flex;
		justify-content: space-between;
		margin-bottom: 0.75rem;
		font-variant-numeric: tabular-nums;
	}
	.volume {
		display: flex;
		justify-content: center;
		margin-top: 1rem;
	}
	@media (width >= 1000px) {
		.columns {
			grid-template-columns: minmax(0, 24rem) minmax(0, 1fr);
		}
		[aria-label='Player'] {
			position: sticky;
			top: 2rem;
			align-self: start;
		}
	}
</style>
