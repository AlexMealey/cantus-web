<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { clock } from '#lib/format.js';
	import { party } from '#lib/party/party.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import { openRecord } from '#lib/record/open.js';
	import { contextMenu } from '#lib/ui/contextMenu.js';
	import IconButton from '#lib/ui/IconButton.svelte';
	import { playingTarget } from '#lib/ui/targets.js';
	import Controls from '#lib/ui/Controls.svelte';
	import Cover from '#lib/ui/Cover.svelte';
	import LyricsView from '#lib/ui/LyricsView.svelte';
	import PartyButton from '#lib/ui/PartyButton.svelte';
	import Seek from '#lib/ui/Seek.svelte';
	import SongList from '#lib/ui/SongList.svelte';
	import Volume from '#lib/ui/Volume.svelte';

	const song = $derived(player.current);
	let showLyrics = $state(untrack(() => page.url.searchParams.has('lyrics')));
	import Icon from '#lib/ui/Icon.svelte';
</script>

<main class="wide">
	{#if song}
		<div class="columns">
			<section aria-label="Player">
				<div class="art" {@attach contextMenu(() => playingTarget(song))}>
					<Cover id={song.coverId} />
					<IconButton label="Record view" icon="record" class="quiet record" onclick={openRecord} />
				</div>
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
					<button class={{ quiet: showLyrics }} aria-pressed={!showLyrics} onclick={() => (showLyrics = false)}><Icon name="queue" size={20} />Queue</button>
					<button class={{ quiet: !showLyrics }} aria-pressed={showLyrics} onclick={() => (showLyrics = true)}><Icon name="lyrics" size={20} />Lyrics</button>
				</div>
				{#if showLyrics}
					<LyricsView {song} />
				{:else}
				{#if player.independent || party.role === 'speaker'}
					<label class="check">
						<input type="checkbox" role="switch" checked={player.autoplay} onchange={() => player.toggleAutoplay()} />
						<span>Autoplay <small>Related songs follow when the queue ends.</small></span>
					</label>
					{#if player.station}<p class="muted station"><Icon name="radio" size={20} />Radio from “{player.station.title}”</p>{/if}
				{/if}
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
		<a class="button" href="/"><Icon name="home" size={20} />Go to Home</a>
	{/if}
</main>

<style>
	.check {
		margin-bottom: 0.5rem;
	}
	.check small {
		display: block;
	}
	.station {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin: 0 0 0.5rem;
	}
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
	.art :global(.record) {
		position: absolute;
		right: 0.75rem;
		bottom: 0.75rem;
		background: #16161de6;
	}
	.art {
		position: relative;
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
