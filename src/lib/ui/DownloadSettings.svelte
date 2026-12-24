<script lang="ts">
	import { downloads } from '#lib/offline/downloads.svelte.js';
	import type { Quality } from '#lib/offline/types.js';
</script>

<div class="field">
	<label for="quality">Quality of new downloads</label>
	<select id="quality" aria-describedby="quality-hint" bind:value={() => downloads.quality, (quality: Quality) => downloads.set({ quality })}>
		<option value="original">Original files</option>
		<option value="opus">Smaller files (Opus)</option>
	</select>
	<small id="quality-hint">
		Smaller files come from the server if it has them, which also saves mobile data.
		{#if downloads.canConvert}
			Otherwise this device makes them itself from FLAC originals. Other songs stay as they are.
		{:else}
			Other songs stay as they are, because this browser cannot make smaller files itself.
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
