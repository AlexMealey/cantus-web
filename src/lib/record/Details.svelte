<script lang="ts">
	import { onMount } from 'svelte';
	import { clock, names } from '#lib/format.js';
	import type { QueueItem } from '#lib/player/items.js';
	import { player } from '#lib/player/player.svelte.js';
	import Lines from './Lines.svelte';
	import { lock } from './lock.svelte.js';
	import type { Shown } from './settings.js';

	/**
	 * The words of a scene, which sets their sizes with --title, --by and --small.
	 * With `fit`, long titles get smaller.
	 */
	let { song, shown, fit = false }: { song?: QueueItem; shown: Shown; fit?: boolean } = $props();
	const next = $derived(player.queue.items[player.queue.index + 1]);
	const size = $derived(fit && song ? Math.max(0.45, Math.min(1, 16 / song.title.length)) : 1);
	let now = $state(new Date());
	onMount(() => {
		const timer = setInterval(() => (now = new Date()), 5000);
		return () => clearInterval(timer);
	});
</script>

{#if shown.clock}<p class="clock">{now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</p>{/if}
{#if song}
	{#if shown.title}
		<h1 style:--size={size}>{song.title}</h1>
		<p class="by">{names(song.artists)}</p>
		{#if song.album}<p class="album">{song.album}</p>{/if}
	{/if}
	{#if player.error}<p class="error" role="alert">{player.error}</p>{/if}
	{#if shown.progress}
		<div class="progress"><div style:width="{Math.min(100, (player.position / song.duration) * 100)}%"></div></div>
		<p class="times"><span>{clock(player.position)}</span><span>{clock(song.duration)}</span></p>
	{/if}
	{#if shown.lyrics}<Lines id={song.recordingId} />{/if}
	{#if shown.next && next}<p class="next">Next: {next.title} · {names(next.artists)}</p>{/if}
{:else}
	<h1>Nothing is playing</h1>
	{#if !lock.on}<p><a href="/">Choose some music</a></p>{/if}
{/if}

<style>
	h1 {
		display: -webkit-box;
		overflow: hidden;
		margin: 0;
		font-size: max(1.5rem, calc(var(--title, clamp(1.7rem, 5.6vmin, 5rem)) * var(--size, 1)));
		font-weight: 600;
		line-height: 1.15;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
	}
	.by {
		margin: 0.2em 0 0;
		font-size: var(--by, clamp(1.1rem, 3.3vmin, 2.8rem));
	}
	.album,
	.next,
	.times {
		margin: 0.3em 0 0;
		color: var(--soft, #ffffffbf);
		font-size: var(--small, clamp(0.95rem, 2.2vmin, 1.8rem));
	}
	.next {
		margin-top: 1.4em;
	}
	.clock {
		margin: 0 0 0.3em;
		font-size: clamp(1.5rem, 6vmin, 5rem);
		font-weight: 300;
		font-variant-numeric: tabular-nums;
	}
	.progress {
		height: max(4px, 0.6vmin);
		margin-top: 3vmin;
		overflow: hidden;
		border-radius: 9px;
		background: #ffffff33;
	}
	.progress div {
		height: 100%;
		border-radius: 9px;
		background: #fff;
	}
	.times {
		display: flex;
		justify-content: space-between;
		font-variant-numeric: tabular-nums;
	}
	.times + :global(*) {
		margin-top: 1.4em;
	}
</style>
