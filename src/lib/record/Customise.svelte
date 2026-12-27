<script lang="ts">
	import ColourPicker from '#lib/ui/ColourPicker.svelte';
	import IconButton from '#lib/ui/IconButton.svelte';
	import { look } from './look.svelte.js';
	import { sceneNames, scenes, speeds, type Background, type Settings, type Shown, type Vinyl } from './settings.js';

	let { onclose }: { onclose: () => void } = $props();
	const backgrounds: Record<Background, string> = { cover: 'Blurred cover', lamp: 'Warm lamp', drift: 'Drifting colours', plain: 'One colour' };
	const vinyls: Record<Vinyl, string> = { black: 'Black', cover: 'Colour of the cover', coloured: 'My colour', clear: 'See-through' };
	const dark: [string, string][] = [['#2a1c16', 'Brown'], ['#101014', 'Black'], ['#14213a', 'Navy'], ['#14291f', 'Forest'], ['#2b1630', 'Plum']];
	const rich: [string, string][] = [['#b0413e', 'Brick'], ['#d98e32', 'Amber'], ['#3f7d58', 'Green'], ['#2f6f9f', 'Blue'], ['#6a4c93', 'Violet']];
	type Switch = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
	const details: [keyof Shown, string][] = [['title', 'Title and artist'], ['progress', 'Progress'], ['next', 'Next song'], ['lyrics', 'Lyrics'], ['clock', 'Clock']];
	const effects: [Switch, string][] = [['grain', 'Film grain'], ['dust', 'Dust in the light'], ['flicker', 'Flickering light'], ['crackle', 'Quiet crackle']];
	const scene = $derived(look.now.scene);
	/** A poster has no record, and its own background. */
	const record = $derived(scene !== 'poster');
</script>

{#snippet toggle(label: string, checked: boolean, set: (on: boolean) => void)}
	<label class="check"><input type="checkbox" role="switch" {checked} onchange={(e) => set(e.currentTarget.checked)} />{label}</label>
{/snippet}

<section aria-label="Customise">
	<div class="top"><h2>Customise</h2><IconButton label="Close" icon="remove" class="bare" onclick={onclose} /></div>
	<fieldset class="scenes">
		<legend>Scene</legend>
		{#each scenes as name (name)}
			<label>
				<input type="radio" name="scene" value={name} checked={scene === name} onchange={() => look.set({ scene: name })} />
				<svg viewBox="0 0 64 36" aria-hidden="true">
					{#if name === 'turntable'}
						<rect x="4" y="5" width="33" height="26" rx="2" fill="#81523a" /><circle cx="17" cy="18" r="11" fill="#111" /><circle cx="17" cy="18" r="4" class="tint" />
						<path d="M32 9 25 24" stroke="#eee" stroke-width="1.5" /><path d="M42 15h16M42 21h10" stroke="#fff" stroke-width="2" />
					{:else if name === 'closeup'}
						<circle cx="50" cy="17" r="27" fill="#111" stroke="#444" /><circle cx="50" cy="17" r="10" class="tint" /><path d="M40-2 32 14" stroke="#eee" stroke-width="2" />
						<path d="M5 24h16M5 30h9" stroke="#fff" stroke-width="2.5" />
					{:else if name === 'lyrics'}
						<path d="M6 7h30M6 21h26" stroke="#fff6" stroke-width="3" /><path d="M6 14h42" stroke="#fff" stroke-width="3.5" />
						<circle cx="10" cy="29" r="4" fill="#111" /><circle cx="10" cy="29" r="1.5" class="tint" />
					{:else}
						<rect width="64" height="36" class="tint" /><rect x="7" y="7" width="22" height="22" fill="#fff" /><path d="M35 15h22M35 22h13" stroke="#fff" stroke-width="3.5" />
					{/if}
				</svg>
				{sceneNames[name]}
			</label>
		{/each}
	</fieldset>
	<fieldset>
		<legend>Show in this scene</legend>
		{#each details as [key, label] (key)}
			{#if !(scene === 'lyrics' && key === 'lyrics')}{@render toggle(label, look.shown[key], (on) => look.show({ [key]: on }))}{/if}
		{/each}
	</fieldset>
	{#if record}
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
				{#each speeds as speed (speed)}<option value={speed}>{speed} turns a minute</option>{/each}
			</select>
		</div>
		<fieldset>
			<legend>Effects</legend>
			{#each effects as [key, label] (key)}{@render toggle(label, look.now[key], (on) => look.set({ [key]: on }))}{/each}
		</fieldset>
	{:else}
		<p class="muted">The poster takes its colour from the cover.</p>
	{/if}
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
	.scenes {
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
	}
	.scenes legend {
		margin-bottom: 0.5rem;
	}
	.scenes label {
		position: relative;
		display: grid;
		gap: 0.3rem;
		font-size: 0.9rem;
		cursor: pointer;
	}
	.scenes input {
		position: absolute;
		inset: 0;
		min-height: 0;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.scenes svg {
		width: 100%;
		border-radius: 10px;
		background: #33262c;
		outline: 1px solid var(--glass-line);
	}
	.scenes :checked + svg {
		outline: 3px solid var(--accent);
	}
	.scenes :focus-visible + svg {
		outline: 3px solid var(--text);
		outline-offset: 3px;
	}
	.tint {
		fill: var(--accent);
	}
	.link {
		margin-top: 1rem;
	}
</style>
