<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { fade } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { before, clock } from '#lib/format.js';
	import { party } from '#lib/party/party.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import { openRecord } from '#lib/record/open.js';
	import { contextMenu } from '#lib/ui/contextMenu.js';
	import Controls from '#lib/ui/Controls.svelte';
	import Cover from '#lib/ui/Cover.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import IconButton from '#lib/ui/IconButton.svelte';
	import LyricsView from '#lib/ui/LyricsView.svelte';
	import { menu } from '#lib/ui/menu.svelte.js';
	import PartyButton from '#lib/ui/PartyButton.svelte';
	import { playingView as view } from '#lib/ui/playingView.svelte.js';
	import Seek from '#lib/ui/Seek.svelte';
	import SongList from '#lib/ui/SongList.svelte';
	import { Swipe } from '#lib/ui/swipe.svelte.js';
	import { playingTarget } from '#lib/ui/targets.js';
	import Volume from '#lib/ui/Volume.svelte';

	const song = $derived(player.current);
	const showLyrics = $derived(view.now === 'lyrics');
	const showQueue = $derived(view.now === 'queue');
	const large = new MediaQuery('width >= 800px');
	const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
	/** Of the whole player, without the navigation next to it */
	let width = $state(0);
	/** Room for the queue or lyrics next to the art. Otherwise they take its place. */
	const beside = $derived(large.current && width >= 680);
	const open = $derived(beside && view.now !== 'art');
	const column = $derived(open ? Math.max(336, Math.round(width * 0.42)) : width);
	/** Things only slide after someone pressed a button, not while the page opens or the window changes. */
	let sliding = $state(false);
	let restored = false;
	$effect.pre(() => {
		if (!beside || restored) return;
		restored = true;
		untrack(() => view.restore());
	});

	function toggle(which: 'lyrics' | 'queue') {
		sliding = beside;
		view.toggle(which, beside);
		if (sliding) setTimeout(() => (sliding = false), 350);
	}
	onDestroy(() => (view.now = 'art'));

	function back() {
		if (view.direct) history.back();
		else void goto(view.origin);
	}

	const swipe = new Swipe();
	const swiping = swipe.attach({
		// The covers beside it wait just outside the screen.
		width: (art) => (innerWidth + art.clientWidth) / 2,
		down: back
	});

	/** Scrolls only the list, so that the controls stay where they are. */
	function showCurrent(list: HTMLElement) {
		const row = list.querySelector('[aria-current=true]');
		if (!row) return;
		const [at, all] = [row.getBoundingClientRect(), list.getBoundingClientRect()];
		if (at.bottom > all.bottom) list.scrollTop += at.top - all.top - all.height / 3;
	}
</script>

{#snippet queue()}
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
{/snippet}

<main class={['wide', song && 'filled']}>
	{#if song}
		<div class={{ columns: true, sliding }} bind:clientWidth={width}
			style:--column="{column}px" style:--rest="{width - column}px" style:--panel="{width - Math.max(336, Math.round(width * 0.42))}px">
			<section class="player" aria-label="Player">
				<div class="top">
					<div class="back"><IconButton label="Back" icon="collapse" class="bare" onclick={back} /></div>
					{#if !song.loose}<a href="/album/{song.albumId}">{song.album}</a>{/if}
					<IconButton label="More" icon="more" class="bare" onclick={(e) => menu.openAt(playingTarget(song), e)} />
				</div>
				<div class="stage">
					{#if beside || view.now === 'art'}
						<div class="art" {@attach contextMenu(() => playingTarget(song))} {@attach swiping}>
							<div class={['strip', swipe.settling && 'settling']} style:translate={swipe.x || swipe.y ? `${swipe.x}px ${swipe.y}px` : undefined}>
								{#each swipe.songs as { item, left, key } (key)}
									<div class={[left && 'beside']} style:left={left ? `${left}px` : undefined}><Cover id={item.coverId} /></div>
								{/each}
							</div>
						</div>
					{:else if showLyrics}
						<section class="panel" aria-label="Lyrics"><LyricsView {song} /></section>
					{:else}
						<section class="panel" aria-label="Queue" {@attach showCurrent}>{@render queue()}</section>
					{/if}
				</div>
				<div class="about">
					<h1>{song.title}</h1>
					<p class="credits">
						{#each song.artists as artist, index (artist.id)}{before(song.artists, index)}<a href="/artist/{artist.id}">{artist.name}</a>{/each}
					</p>
					<p class="error" role="alert">{player.error}</p>
				</div>
				<div>
					<Seek />
					<div class="times"><small>{clock(player.position)}</small><small>{clock(song.duration)}</small></div>
				</div>
				<Controls />
				<div class="volume"><Volume /></div>
				<div class="extras">
					<PartyButton compact />
					<IconButton label="Record view" icon="record" class="bare" onclick={openRecord} />
					<IconButton label="Lyrics" icon="lyrics" class={['bare', showLyrics && 'on']} aria-pressed={showLyrics} onclick={() => toggle('lyrics')} />
					<IconButton label="Queue" icon="queue" class={['bare', showQueue && 'on']} aria-pressed={showQueue} onclick={() => toggle('queue')} />
				</div>
			</section>
			{#if open}
				<div class="aside" transition:fade={{ duration: calm ? 0 : 250 }}>
					<section class="panelled" aria-label={showLyrics ? 'Lyrics' : 'Queue'} {@attach showCurrent}>
						<div class="heading">
							<h2>{showLyrics ? 'Lyrics' : 'Queue'}</h2>
							<IconButton label="Close" icon="remove" class="bare" onclick={() => toggle(showLyrics ? 'lyrics' : 'queue')} />
						</div>
						{#if showLyrics}<LyricsView {song} />{:else}{@render queue()}{/if}
					</section>
				</div>
			{/if}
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
	.columns {
		display: grid;
		gap: 1rem 3rem;
	}
	.columns > * {
		min-width: 0;
		margin-top: 0;
	}
	.player {
		/* The art, or what takes its place. Its height never changes, so neither do the places of the controls. */
		--stage: clamp(11rem, min(100vw - 2.5rem, 100svh - 24.5rem), 26rem);
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		width: 100%;
		max-width: 26rem;
		margin-inline: auto;
		text-align: center;
	}
	.top > :global(:last-child) {
		grid-column: 3;
	}
	.top {
		display: grid;
		grid-template-columns: 48px minmax(0, 1fr) 48px;
		align-items: center;
	}
	.top a {
		grid-column: 2;
		overflow: hidden;
		padding: 0.6rem 0.5rem;
		color: var(--muted);
		font-size: 0.95rem;
		text-decoration: none;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* Also without an album between them */
	.top > :global(:last-child) {
		grid-column: 3;
	}
	.stage {
		height: var(--stage);
	}
	.art {
		width: min(100%, var(--stage));
		margin: 0 auto;
		--cover-radius: 32px;
	}
	.strip {
		position: relative;
	}
	.settling {
		transition: translate var(--slide);
	}
	/* The song that a swipe leads to */
	.beside {
		position: absolute;
		top: 0;
		width: 100%;
	}
	.panel {
		height: 100%;
		margin: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		text-align: left;
		--lyrics-height: calc(var(--stage) - 4rem);
	}
	h1 {
		margin-bottom: 0.35rem;
		font-size: 1.6rem;
	}
	.about {
		margin-top: 0.5rem;
	}
	.about p {
		margin: 0;
	}
	.credits {
		color: var(--muted);
	}
	.credits a {
		color: inherit;
	}
	.times {
		display: flex;
		justify-content: space-between;
		font-variant-numeric: tabular-nums;
	}
	.volume {
		display: flex;
		justify-content: center;
	}
	.extras {
		display: flex;
		justify-content: space-around;
	}
	.extras > :global(.icon) {
		position: relative;
		background: none;
		box-shadow: none;
		color: var(--muted);
	}
	.extras > :global(.on) {
		color: var(--accent);
	}
	/* Not only colour shows that it is on. */
	.extras > :global(.on::after) {
		content: '';
		position: absolute;
		bottom: 3px;
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: currentColor;
	}
	@media (width < 800px) {
		.filled {
			flex: 1;
			display: flex;
			width: 100%;
			padding-block: 0.5rem 1rem;
			overflow-x: clip;
		}
		.art {
			touch-action: pinch-zoom;
		}
		.filled .columns {
			flex: 1;
			min-width: 0;
		}
		.player {
			justify-content: space-between;
		}
	}
	@media (width >= 800px) {
		.filled {
			padding-block: 1.5rem 1rem;
		}
		.columns {
			grid-template-columns: var(--column) var(--rest);
			gap: 0;
			align-items: center;
			min-height: calc(100svh - 2.5rem);
		}
		.player {
			--stage: clamp(11rem, min(var(--column), 100svh - 24.5rem), 34rem);
			max-width: max(26rem, var(--stage));
		}
		.back,
		.volume {
			display: none;
		}
		.sliding {
			transition: grid-template-columns var(--slide);
		}
		.sliding .stage {
			transition: height var(--slide);
		}
		.sliding .art {
			transition: width var(--slide);
		}
	}
	/* The player stays where it is, however long the queue. */
	.aside {
		overflow: hidden;
		height: calc(100svh - 2.5rem);
	}
	.panelled {
		/* Keeps its width while the column opens and closes */
		width: var(--panel);
		height: 100%;
		margin: 0;
		padding: 0 0.25rem 0 2.5rem;
		overflow-y: auto;
		overscroll-behavior: contain;
		--lyrics-height: calc(100svh - 11rem);
	}
	.heading {
		position: sticky;
		z-index: 1;
		top: 0;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding-bottom: 0.5rem;
		background: var(--bg);
	}
	.heading h2 {
		margin: 0;
	}
</style>
