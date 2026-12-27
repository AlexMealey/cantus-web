<script lang="ts">
	import { timedLyrics } from './timed.svelte.js';

	let { id }: { id: string } = $props();
	const lyrics = timedLyrics(() => id);
</script>

{#if lyrics.lines}
	<div class="lines" aria-label="Lyrics" role="group">
		{#each lyrics.around([-1, 0, 1, 2]) as { step, index, text } (index)}<p class={{ now: step === 0 }}>{text || '♪'}</p>{/each}
	</div>
{:else if lyrics.missing}
	<p class="none">{lyrics.missing}</p>
{/if}

<style>
	.lines {
		display: grid;
		gap: 0.5em;
		font-size: clamp(1.1rem, 2.9vmin, 2.4rem);
	}
	p {
		margin: 0;
		opacity: 0.45;
		font-weight: 500;
		transition: opacity 0.4s;
	}
	.now {
		opacity: 1;
	}
	.none {
		font-size: clamp(0.95rem, 2vmin, 1.4rem);
	}
</style>
