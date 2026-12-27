<script lang="ts">
	import { count, size } from '#lib/format.js';
	import { convertible, type Sizes, type TrackUpload } from '#lib/upload/uploads.svelte.js';

	/** Whether the server should make smaller files of these songs */
	let { tracks, sizes }: { tracks: TrackUpload[]; sizes: Sizes } = $props();
	const id = $props.id();
	const { count: songs, size: before, smaller, others, lossless, lossy } = $derived(convertible(tracks));
	const replaced = $derived([...(lossless && !sizes.keepLossless ? ['flac'] : []), ...(sizes.keepLossy ? [] : lossy)]);
	const names = (formats: string[]) => formats.map((format) => format.toUpperCase()).join(' and ');
</script>

{#if songs}
	<div class="convert">
		<label class="check"><input type="checkbox" bind:checked={sizes.convert} aria-describedby="{id}-about" /> Convert to Opus</label>
		<small id="{id}-about">
			{count(songs, 'song')}: {size(before)} become about {size(smaller)}. The server does this in the background.
			{#if others}{count(others, 'other song')} {others === 1 ? 'stays as it is' : 'stay as they are'}, because converting would not help.{/if}
		</small>
		{#if sizes.convert}
			{#if lossless}
				<label class="check"><input type="checkbox" bind:checked={sizes.keepLossless} /> Keep the FLAC originals</label>
			{/if}
			{#if lossy.length}
				<label class="check"><input type="checkbox" bind:checked={sizes.keepLossy} /> Keep the {names(lossy)} originals</label>
			{/if}
			{#if lossless && sizes.keepLossless || lossy.length && sizes.keepLossy}
				<small>Opus plays unless someone chooses high quality.</small>
			{/if}
			{#if replaced.length}
				<small>The {names(replaced)} originals are deleted from the server afterwards, which cannot be undone. Keep your own copy of them.</small>
			{/if}
		{/if}
	</div>
{/if}

<style>
	.convert {
		margin-top: 1rem;
	}
	small {
		display: block;
	}
</style>
