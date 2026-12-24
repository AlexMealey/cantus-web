<script lang="ts">
	import { media } from '#lib/media.svelte.js';

	let { id }: { id?: string | null } = $props();
	const url = $derived(id ? media.url('images', id) : '');
</script>

<div class="cover">
	{#if url}
		<img src={url} alt="" loading="lazy" />
	{:else}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v11" fill="none" stroke="currentColor" stroke-width="1.5" /><circle cx="6.5" cy="18" r="2.5" fill="currentColor" /><circle cx="16.5" cy="15" r="2.5" fill="currentColor" /></svg>
	{/if}
</div>

<style>
	.cover {
		aspect-ratio: 1;
		width: 100%;
		display: grid;
		place-items: center;
		overflow: hidden;
		border-radius: var(--cover-radius, 20px);
		background: var(--surface);
		color: var(--muted);
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	svg {
		width: 40%;
	}
</style>
