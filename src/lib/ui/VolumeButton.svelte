<script lang="ts">
	import { player } from '#lib/player/player.svelte.js';
	import Icon from './Icon.svelte';

	const silent = $derived(player.muted || player.volume === 0);
	let open = $state(false);
	let box: HTMLElement;
	/** Fingers cannot hover, so their first tap only shows the slider. */
	let touched = false;

	function press() {
		if (touched && !open) open = true;
		else player.toggleMuted();
	}
	const hover = (event: PointerEvent, over: boolean) => event.pointerType !== 'touch' && (open = over);
</script>

<svelte:window onpointerdown={(e) => !box.contains(e.target as Node) && (open = false)} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class={{ open }}
	bind:this={box}
	onpointerenter={(e) => hover(e, true)}
	onpointerleave={(e) => hover(e, false)}
	onpointerdowncapture={(e) => (touched = e.pointerType === 'touch')}
	onfocusin={(e) => (e.target as Element).matches(':focus-visible') && (open = true)}
	onfocusout={(e) => !box.contains(e.relatedTarget as Node | null) && (open = false)}
	onkeydown={(e) => {
		touched = false;
		if (e.key === 'Escape') open = false;
	}}
>
	<button type="button" class="icon control" aria-label="Mute" aria-pressed={player.muted} onclick={press}>
		<Icon name={silent ? 'muted' : 'volume'} />
	</button>
	<!-- Its padding reaches down to the button, so that the pointer never leaves on its way up. -->
	<span class="above">
		<span class="slot">
			<input
				class="slider"
				type="range"
				aria-label="Volume"
				aria-orientation="vertical"
				aria-valuetext="{Math.round((player.muted ? 0 : player.volume) * 100)}%"
				min="0"
				max="1"
				step="0.05"
				value={player.muted ? 0 : player.volume}
				oninput={(e) => player.setVolume(e.currentTarget.valueAsNumber)}
			/>
		</span>
	</span>
</div>

<style>
	div {
		position: relative;
		flex-shrink: 0;
	}
	.above {
		position: absolute;
		z-index: 2;
		bottom: 100%;
		left: 0;
		width: 100%;
		padding-bottom: 0.4rem;
		opacity: 0;
		visibility: hidden;
		transition: opacity 0.15s, visibility 0s 0.15s;
	}
	.open .above,
	div:active .above {
		opacity: 1;
		visibility: visible;
		transition: opacity 0.15s;
	}
	.slot {
		display: grid;
		place-items: center;
		padding: 0.9rem 0;
		border: 1px solid var(--glass-line);
		border-radius: var(--pill);
		background: var(--raised);
	}
	input {
		writing-mode: vertical-lr;
		direction: rtl;
		width: 24px;
		height: 8rem;
	}
	/* Phones have buttons for their own volume. */
	@media (width < 800px) {
		div {
			display: none;
		}
	}
</style>
