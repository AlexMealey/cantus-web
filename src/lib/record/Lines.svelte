<script lang="ts">
	import { fetched } from '#lib/fetched.svelte.js';
	import { lineAt, parseLrc } from '#lib/lyrics/lrc.js';
	import { getLyrics } from '#lib/offline/library.js';
	import { player } from '#lib/player/player.svelte.js';

	/** Only lyrics with times fit here, since nobody scrolls on a screen across the room. */
	let { id }: { id: string } = $props();
	const loaded = fetched(() => getLyrics(id));
	const lines = $derived(parseLrc(loaded.data?.text ?? ''));
	const at = $derived(lines ? lineAt(lines, player.position) : -1);
	const shown = $derived([-1, 0, 1, 2].map((step) => ({ step, index: at + step, text: lines?.[at + step]?.text })).filter(({ text }) => text !== undefined));
</script>

{#if lines}
	<div class="lines" aria-label="Lyrics" role="group">
		{#each shown as { step, index, text } (index)}<p class={{ now: step === 0 }}>{text || '♪'}</p>{/each}
	</div>
{:else if loaded.data}
	<p class="none">{loaded.data.text ? 'The lyrics of this song have no times.' : 'No lyrics'}</p>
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
