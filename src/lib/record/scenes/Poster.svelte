<script lang="ts">
	import { cubicInOut } from 'svelte/easing';
	import { darkened } from '#lib/theme/colour.js';
	import Cover from '#lib/ui/Cover.svelte';
	import { calm } from '../change.svelte.js';
	import Details from '../Details.svelte';
	import type { SceneProps } from './props.js';

	let { song, pressing, colour, shown, words }: SceneProps = $props();
	/** White words must be readable on it. Grey covers have no colour of their own. */
	const paper = $derived(colour ? darkened(colour, '#ffffff', 4.5) : '#2b2b33');
	const duration = calm() ? 0 : 800;

	/** The old poster leaves to the left while the new one follows. */
	const wipe = (_: Element, { from }: { from: number }) => ({ duration, easing: cubicInOut, css: (t: number) => `transform: translateX(${(1 - t) * from}%)` });
</script>

<div class="paper" style:background={paper}>
	{#key pressing.id}
		<div class={['poster', words && 'split']} in:wipe={{ from: 100 }} out:wipe={{ from: -100 }}>
			<div class="cover"><Cover id={song?.coverId} /></div>
			{#if words}<div class="text"><Details {song} {shown} fit /></div>{/if}
		</div>
	{/key}
</div>

<style>
	.paper {
		position: absolute;
		/* The picture moves a little now and then, and must still reach the edges. */
		inset: -20px;
		overflow: hidden;
		text-shadow: none;
		transition: background 0.8s;
	}
	.poster {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		align-content: center;
		gap: 4vmin;
		padding: calc(6vmin + 20px) calc(7vw + 20px) calc(var(--floor) + 20px);
	}
	.cover {
		width: min(100%, 78vh);
		--cover-radius: 0.6vmin;
	}
	.split .cover {
		width: max(9rem, min(100%, 46vh, 100vh - 27rem));
	}
	.text {
		--title: clamp(2.2rem, 13vmin, 11rem);
		--by: clamp(1.2rem, 4.4vmin, 3.6rem);
		--soft: #fff;
		width: 100%;
	}
	@media (orientation: landscape) {
		.split {
			grid-template-columns: auto minmax(0, 1fr);
			gap: 6vw;
		}
		.split .cover {
			width: min(40vw, 74vh, 100vh - 8rem);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.paper {
			transition: none;
		}
	}
</style>
