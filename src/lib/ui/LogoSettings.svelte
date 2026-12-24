<script lang="ts">
	import type { Shape } from '#lib/logo/draw.js';
	import { logo } from '#lib/logo/logo.svelte.js';
	import type { LogoLook } from '#lib/logo/look.js';
	import Logo from './Logo.svelte';
</script>

<h3>Logo</h3>
<div class="logo-settings">
	<Logo size={96} />
	<div class="fields">
		<div class="field">
			<label for="logo-shape">Logo shape</label>
			<select id="logo-shape" bind:value={() => logo.now.shape, (shape: Shape) => logo.set({ shape })}>
				<option value="record">Glow record</option>
				<option value="cropped">Cropped record</option>
				<option value="cassette">Glass cassette</option>
			</select>
		</div>
		<div class="field">
			<label for="logo-look">Logo colours</label>
			<select id="logo-look" aria-describedby="logo-hint" bind:value={() => logo.now.look, (look: LogoLook) => logo.set({ look })}>
				<option value="auto">Automatic</option>
				<option value="dusk">Dusk</option>
				<option value="paper">Paper</option>
				<option value="spring">Spring</option>
				<option value="summer">Summer</option>
				<option value="autumn">Autumn</option>
				<option value="winter">Winter</option>
			</select>
			<small id="logo-hint">Automatic follows the season and is light or dark like this device. The icon of the installed app stays the same.</small>
		</div>
		{#if logo.now.look === 'auto'}
			<div class="field">
				<label for="logo-south">Seasons of the</label>
				<select id="logo-south" bind:value={() => (logo.now.south ? 'south' : 'north'), (half: string) => logo.set({ south: half === 'south' })}>
					<option value="north">Northern hemisphere</option>
					<option value="south">Southern hemisphere</option>
				</select>
			</div>
		{/if}
	</div>
</div>

<style>
	.logo-settings {
		display: flex;
		flex-wrap: wrap;
		align-items: start;
		gap: 1.25rem;
	}
	.fields {
		display: grid;
		flex: 1 1 16rem;
		gap: 1.25rem;
		max-width: 26rem;
	}
</style>
