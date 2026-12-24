<script lang="ts">
	import { downloads } from '#lib/offline/downloads.svelte.js';
	import type { Quality } from '#lib/offline/types.js';
</script>

<div class="field">
	<label for="quality">Quality of new downloads</label>
	<select id="quality" aria-describedby="quality-hint" bind:value={() => downloads.quality, (quality: Quality) => downloads.set({ quality })}>
		<option value="original">Original files</option>
		<option value="opus" disabled={!downloads.canConvert}>Smaller files (Opus, 128 kbps)</option>
	</select>
	<small id="quality-hint">
		{#if downloads.canConvert}
			This device makes the smaller files itself, from the FLAC originals. That saves space here, but not mobile data. MP3 and M4A stay as they are.
		{:else}
			This browser cannot make smaller files.
		{/if}
	</small>
</div>
{#if downloads.knowsWifi}
	<label class="check"><input type="checkbox" bind:checked={() => downloads.wifiOnly, (wifiOnly) => downloads.set({ wifiOnly })} /> Download on Wi-Fi only</label>
{/if}

<style>
	.field {
		max-width: 26rem;
		margin-bottom: 1rem;
	}
</style>
