<script module lang="ts">
	/** Each is light enough to be used as it is. */
	export const ACCENTS: [string, string][] = [
		['#ff7d5c', 'Coral'],
		['#ffb84d', 'Amber'],
		['#ffd95a', 'Yellow'],
		['#c8dc55', 'Lime'],
		['#7fd69a', 'Green'],
		['#5fd3c8', 'Teal'],
		['#7fb8ff', 'Sky'],
		['#a5a0ff', 'Periwinkle'],
		['#cf9df2', 'Lilac'],
		['#ff9fbd', 'Pink'],
		['#f4e3cf', 'Cream']
	];
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { fromHsv, hexIn, toHsv, type Hsv } from '#lib/theme/colour.js';

	type Props = { label: string; value: string; colours?: [string, string][]; hint?: string };
	let { label, value = $bindable(), colours = ACCENTS, hint }: Props = $props();
	const id = $props.id();

	// Kept beside the value, because grey and black have no hue of their own.
	let hsv = $state.raw<Hsv>(untrack(() => toHsv(value)));
	let mixing = $state(false);
	let typed = $state<string>();
	let picked = untrack(() => value);
	const custom = $derived(mixing || !colours.some(([colour]) => colour === value));
	const pure = $derived(fromHsv([hsv[0], 1, 1]));

	// Someone else changed the colour, for example by resetting everything.
	$effect(() => {
		if (value === picked) return;
		picked = value;
		hsv = toHsv(value);
		mixing = false;
	});

	function pick(colour: string) {
		value = picked = colour;
	}
	function choose(colour: string) {
		mixing = false;
		hsv = toHsv(colour);
		pick(colour);
	}
	function mix(next: Hsv) {
		mixing = true;
		hsv = next;
		pick(fromHsv(next));
	}

	const within = (part: number) => Math.min(1, Math.max(0, part));
	function drag(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (event.type === 'pointerdown') {
			if (event.button) return;
			event.currentTarget.setPointerCapture(event.pointerId);
		} else if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
		const box = event.currentTarget.getBoundingClientRect();
		mix([hsv[0], within((event.clientX - box.left) / box.width), 1 - within((event.clientY - box.top) / box.height)]);
	}
	function nudge(event: KeyboardEvent) {
		const step = event.shiftKey ? 0.1 : 0.02;
		const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowDown: [0, -step], ArrowUp: [0, step] }[event.key];
		if (!move) return;
		event.preventDefault();
		mix([hsv[0], within(hsv[1] + move[0]), within(hsv[2] + move[1])]);
	}
	/** Short codes wait until typing ends: they are also the start of long ones. */
	function type(text: string, done = false) {
		typed = done ? undefined : text;
		const colour = hexIn(text, done);
		if (colour && colour !== value) mix(toHsv(colour));
	}
</script>

<div class="picker" role="group" aria-labelledby="{id}-label" aria-describedby={hint && `${id}-hint`}>
	<span id="{id}-label">{label}</span>
	<div class="swatches">
		{#each colours as [colour, name] (colour)}
			<input type="radio" name={id} aria-label={name} title={name} style:--swatch={colour}
				checked={!custom && colour === value} onchange={() => choose(colour)} />
		{/each}
		<input type="radio" name={id} class="any" aria-label="Custom colour" title="Custom colour" checked={custom} onchange={() => (mixing = true)} />
	</div>
	{#if custom}
		<div class="mixer">
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="shades" style:--pure={pure} onpointerdown={drag} onpointermove={drag}>
				<div class="handle" role="slider" tabindex="0" aria-label="Shade" aria-valuemin="0" aria-valuemax="100"
					aria-valuenow={Math.round(hsv[1] * 100)}
					aria-valuetext="{Math.round(hsv[1] * 100)}% strong, {Math.round(hsv[2] * 100)}% bright"
					style:left="{hsv[1] * 100}%" style:top="{100 - hsv[2] * 100}%" style:background={value} onkeydown={nudge}></div>
			</div>
			<input class="hue" type="range" aria-label="Hue" min="0" max="359" step="1" style:--pure={pure}
				value={Math.round(hsv[0])} oninput={(e) => mix([e.currentTarget.valueAsNumber, hsv[1], hsv[2]])} />
			<div class="code">
				<span class="sample" style:background={value}></span>
				<label for="{id}-code">Colour code</label>
				<input id="{id}-code" value={typed ?? value} aria-invalid={typed !== undefined && !hexIn(typed, true)} maxlength="7"
					autocomplete="off" autocapitalize="none" spellcheck="false"
					oninput={(e) => type(e.currentTarget.value)} onchange={(e) => type(e.currentTarget.value, true)} onblur={() => (typed = undefined)} />
			</div>
		</div>
	{/if}
	{#if hint}<small id="{id}-hint">{hint}</small>{/if}
</div>

<style>
	.picker {
		display: grid;
		gap: 0.6rem;
		min-width: 0;
	}
	.swatches {
		display: grid;
		grid-template-columns: repeat(auto-fill, 44px);
		gap: 0.5rem;
		max-width: 19.5rem;
	}
	.swatches input {
		appearance: none;
		width: 44px;
		height: 44px;
		min-height: 0;
		margin: 0;
		padding: 0;
		border: 1px solid #ffffff40;
		border-radius: 50%;
		background: var(--swatch);
		cursor: pointer;
	}
	.swatches input:checked {
		border: 4px solid var(--surface);
		box-shadow: 0 0 0 2px var(--text);
	}
	.swatches .any {
		background: conic-gradient(#ff6b6b, #ffd95a, #7fd69a, #5fd3c8, #7fb8ff, #cf9df2, #ff6b6b) border-box;
	}
	.mixer {
		display: grid;
		gap: 0.85rem;
		max-width: 19.5rem;
		margin-top: 0.8rem;
	}
	.shades {
		position: relative;
		height: 10rem;
		border-radius: 20px;
		background:
			linear-gradient(transparent, #000),
			linear-gradient(90deg, #fff, var(--pure));
		cursor: crosshair;
		touch-action: none;
	}
	.handle {
		position: absolute;
		width: 26px;
		height: 26px;
		border: 3px solid #fff;
		border-radius: 50%;
		box-shadow: 0 0 0 1px #0008;
		translate: -50% -50%;
	}
	.hue {
		appearance: none;
		height: 24px;
		min-height: 24px;
		margin: 0;
		padding: 0;
		border: 0;
		background: linear-gradient(90deg, #f00, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00);
		cursor: pointer;
	}
	.hue::-webkit-slider-thumb {
		appearance: none;
		width: 26px;
		height: 26px;
		border: 3px solid #fff;
		border-radius: 50%;
		background: var(--pure);
		box-shadow: 0 0 0 1px #0008;
	}
	.hue::-moz-range-thumb {
		box-sizing: border-box;
		width: 26px;
		height: 26px;
		border: 3px solid #fff;
		border-radius: 50%;
		background: var(--pure);
		box-shadow: 0 0 0 1px #0008;
	}
	.code {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.code input {
		flex: 1;
		min-width: 0;
	}
	.code [aria-invalid='true'] {
		border-color: var(--danger);
	}
	.sample {
		flex-shrink: 0;
		width: 44px;
		height: 44px;
		border: 1px solid #ffffff40;
		border-radius: 50%;
	}
</style>
