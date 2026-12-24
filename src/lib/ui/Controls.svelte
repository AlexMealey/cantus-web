<script lang="ts">
	import { player } from '#lib/player/player.svelte.js';
	import type { IconName } from './Icon.svelte';
	import IconButton from './IconButton.svelte';

	/** The phone's small bar only has room for the main three. */
	let { compact = false }: { compact?: boolean } = $props();
	/** In a listening party that someone else controls */
	const fixed = $derived(!player.canControl);
	const loops = { off: 'Loop: off', all: 'Loop: all songs', one: 'Loop: this song' };
</script>

{#snippet control(label: string, icon: IconName, onclick: () => void, look?: unknown, disabled = false, pressed?: boolean)}
	<IconButton {label} {icon} class={['control', look as string]} aria-pressed={pressed} {onclick} {disabled} />
{/snippet}

<div class={['controls', compact && 'compact']}>
	{@render control('Shuffle', 'shuffle', () => player.toggleShuffle(), ['extra', player.shuffle && 'on'], fixed, player.shuffle)}
	{@render control('Previous', 'previous', () => player.previous(), '', fixed)}
	{@render control(player.playing ? 'Pause' : 'Play', player.playing ? 'pause' : 'play', () => player.toggle(), 'main')}
	{@render control('Next', 'next', () => player.next(), '', fixed || !player.hasNext)}
	{@render control(loops[player.loop], player.loop === 'one' ? 'loopOne' : 'loop', () => player.cycleLoop(), ['extra', player.loop !== 'off' && 'on'], fixed)}
</div>

<style>
	.controls {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
	}
	.controls :global(button) {
		position: relative;
		background: none;
		color: var(--text);
	}
	.controls :global(.main) {
		background: var(--accent-fill);
		color: var(--on-accent);
	}
	.controls :global(.on) {
		color: var(--accent);
	}
	/* Not only colour shows that it is on. */
	.controls :global(.on::after) {
		content: '';
		position: absolute;
		bottom: 5px;
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: currentColor;
	}
	.controls:not(.compact) {
		gap: 0.75rem;
	}
	.controls:not(.compact) :global(.main) {
		width: 68px;
		height: 68px;
	}
	@media (width < 800px) {
		.compact {
			gap: 0;
		}
		.compact :global(button) {
			width: 44px;
			min-height: 44px;
		}
		.compact :global(.extra) {
			display: none;
		}
	}
</style>
