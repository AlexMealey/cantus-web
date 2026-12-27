<script lang="ts">
	import { flip } from 'svelte/animate';
	import { fade } from 'svelte/transition';
	import { names } from '#lib/format.js';
	import { calm, RecordChange } from '../change.svelte.js';
	import Details from '../Details.svelte';
	import Disc from '../Disc.svelte';
	import { timedLyrics } from '../timed.svelte.js';
	import type { SceneProps } from './props.js';

	let { song, pressing, playing, settings, shown, words }: SceneProps = $props();
	const change = new RecordChange(() => pressing);
	const lyrics = timedLyrics(() => song?.recordingId ?? '');
	const duration = calm() ? 0 : 500;
	const title = $derived(song && !lyrics.lines && lyrics.missing);
</script>

<div class="scene">
	<div class="stage">
		{#if song && lyrics.lines}
			<div class="lines" role="group" aria-label="Lyrics">
				{#each lyrics.around([-1, 0, 1, 2, 3]) as { step, index, text } (index)}
					<p class={{ now: step === 0 }} animate:flip={{ duration }} transition:fade={{ duration }}>{text || '♪'}</p>
				{/each}
			</div>
		{:else if song && title}
			<!-- Without lyrics to sing along to, the song's name has the stage. -->
			<div class="name" style:--size={Math.max(0.45, Math.min(1, 18 / song.title.length))}>
				<h1>{song.title}</h1>
				<p>{names(song.artists)}</p>
			</div>
		{/if}
	</div>
	<div class="corner">
		<div class={['record', change.phase]}>
			<Disc cover={change.seen.cover} colour={change.seen.colour} vinyl={settings.vinyl} rpm={settings.rpm} turning={playing && change.phase === 'still' && !!song} />
		</div>
		{#if words}<div class="text"><Details {song} shown={{ ...shown, title: shown.title && !title, lyrics: false }} /></div>{/if}
	</div>
</div>

<style>
	.scene {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		gap: 4vmin;
		padding: 8vmin 7vw var(--floor);
	}
	.stage {
		display: grid;
		align-items: center;
		min-height: 0;
	}
	.lines {
		position: relative;
		display: grid;
		align-content: start;
		gap: 0.45em;
		max-height: 100%;
		overflow: hidden;
		padding-bottom: 0.5em;
		font-size: clamp(1.7rem, 7vmin, 7rem);
		font-weight: 600;
		line-height: 1.2;
		letter-spacing: -0.02em;
		mask-image: linear-gradient(#000 80%, transparent);
	}
	.lines p {
		margin: 0;
		opacity: 0.32;
		text-wrap: balance;
		transition: opacity 0.4s;
	}
	.lines .now {
		opacity: 1;
	}
	.name h1 {
		margin: 0;
		font-size: max(2rem, calc(clamp(3rem, 16vmin, 15rem) * var(--size)));
		font-weight: 600;
		line-height: 1.1;
	}
	.name p {
		margin: 0.4em 0 0;
		font-size: clamp(1.3rem, 5vmin, 4rem);
	}
	.corner {
		display: flex;
		align-items: center;
		gap: 3vmin;
	}
	.record {
		position: relative;
		flex-shrink: 0;
		width: clamp(5rem, 17vmin, 14rem);
		aspect-ratio: 1;
		border-radius: 50%;
		box-shadow: 0 0.5vmin 2vmin #0009;
	}
	/* Turned over like a coin */
	.leaving {
		animation: turn 0.4s ease-in 0.5s both;
	}
	.arriving {
		animation: turn 0.4s ease-in reverse both;
	}
	@keyframes turn {
		to {
			transform: scaleX(0);
		}
	}
	.text {
		--title: clamp(1.2rem, 3.4vmin, 3rem);
		--by: clamp(1rem, 2.6vmin, 2.2rem);
		flex: 1;
		min-width: 0;
		max-width: 34rem;
	}
	.text :global(.album) {
		display: none;
	}
	.text :global(.progress) {
		margin-top: 1.4vmin;
	}
	@media (prefers-reduced-motion: reduce) {
		.lines p {
			transition: none;
		}
	}
</style>
