<script lang="ts">
	import ColourPicker from '#lib/ui/ColourPicker.svelte';
	import IconButton from '#lib/ui/IconButton.svelte';
	import { look, type Background, type Settings, type Vinyl } from './look.svelte.js';

	let { onclose }: { onclose: () => void } = $props();
	const backgrounds: Record<Background, string> = { cover: 'Blurred cover', lamp: 'Warm lamp', drift: 'Drifting colours', plain: 'One colour' };
	const vinyls: Record<Vinyl, string> = { black: 'Black', cover: 'Colour of the cover', coloured: 'My colour', clear: 'See-through' };
	const dark: [string, string][] = [['#2a1c16', 'Brown'], ['#101014', 'Black'], ['#14213a', 'Navy'], ['#14291f', 'Forest'], ['#2b1630', 'Plum']];
	const rich: [string, string][] = [['#b0413e', 'Brick'], ['#d98e32', 'Amber'], ['#3f7d58', 'Green'], ['#2f6f9f', 'Blue'], ['#6a4c93', 'Violet']];
	type Switch = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
	const shown: [Switch, string][] = [['title', 'Title and artist'], ['progress', 'Progress'], ['next', 'Next song'], ['lyrics', 'Lyrics'], ['clock', 'Clock']];
	const effects: [Switch, string][] = [['grain', 'Film grain'], ['dust', 'Dust in the light'], ['flicker', 'Flickering light'], ['crackle', 'Quiet crackle']];
</script>

{#snippet switches(title: string, list: [Switch, string][])}
	<fieldset>
		<legend>{title}</legend>
		{#each list as [key, label] (key)}
			<label class="check"><input type="checkbox" role="switch" checked={look.now[key]} onchange={(e) => look.set({ [key]: e.currentTarget.checked })} />{label}</label>
		{/each}
	</fieldset>
{/snippet}

<section aria-label="Customise">
	<div class="top"><h2>Customise</h2><IconButton label="Close" icon="remove" class="bare" onclick={onclose} /></div>
	<div class="field">
		<label for="background">Background</label>
		<select id="background" bind:value={() => look.now.background, (background) => look.set({ background })}>
			{#each Object.entries(backgrounds) as [value, label] (value)}<option {value}>{label}</option>{/each}
		</select>
		{#if look.now.background === 'plain'}<ColourPicker label="Background colour" colours={dark} bind:value={() => look.now.backgroundColour, (backgroundColour) => look.set({ backgroundColour })} />{/if}
	</div>
	<div class="field">
		<label for="vinyl">Record</label>
		<select id="vinyl" bind:value={() => look.now.vinyl, (vinyl) => look.set({ vinyl })}>
			{#each Object.entries(vinyls) as [value, label] (value)}<option {value}>{label}</option>{/each}
		</select>
		{#if look.now.vinyl === 'coloured' || look.now.vinyl === 'clear'}<ColourPicker label="Record colour" colours={rich} bind:value={() => look.now.vinylColour, (vinylColour) => look.set({ vinylColour })} />{/if}
	</div>
	<div class="field">
		<label for="rpm">Speed</label>
		<select id="rpm" bind:value={() => look.now.rpm, (rpm) => look.set({ rpm })}>
			<option value={33}>33 turns a minute</option>
			<option value={45}>45 turns a minute</option>
		</select>
	</div>
	{@render switches('Show', shown)}
	{@render switches('Effects', effects)}
	<button class="link" onclick={() => look.reset()}>Back to how it was at first</button>
</section>

<style>
	section {
		position: absolute;
		z-index: 2;
		inset: 1rem 1rem 1rem auto;
		width: min(22rem, 100% - 2rem);
		margin: 0;
		padding: 1.25rem;
		overflow-y: auto;
		border: 1px solid var(--glass-line);
		border-radius: var(--radius);
		background: #16161df2;
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	h2 {
		margin: 0;
	}
	.field {
		margin-top: 0.75rem;
	}
	fieldset {
		gap: 0;
		margin-top: 1.25rem;
	}
	legend {
		padding: 0;
		font-weight: 600;
	}
	.check + .check {
		margin: 0;
	}
	.link {
		margin-top: 1rem;
	}
</style>
