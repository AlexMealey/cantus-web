<script lang="ts">
	import { player } from '#lib/player/player.svelte.js';
	import type { IconName } from './Icon.svelte';
	import IconButton from './IconButton.svelte';
	import VolumeButton from './VolumeButton.svelte';

	/** The phone's small bar only has room for playing and pausing. */
	let { compact = false }: { compact?: boolean } = $props();
	/** In a listening party that someone else controls */
	const fixed = $derived(!player.canControl);
	const loops = { off: 'Loop: off', all: 'Loop: all songs', one: 'Loop: this song' };
</script>

{#snippet control(label: string, icon: IconName, onclick: () => void, look?: unknown, disabled = false, pressed?: boolean)}
	<IconButton {label} {icon} class={['control', look as string]} aria-pressed={pressed} {onclick} {disabled} />
{/snippet}

<div class={['controls', compact && 'compact']}>
	<div class="line">
		<div class="side">
			{@render control('Shuffle', 'shuffle', () => player.toggleShuffle(), ['extra', player.shuffle && 'on'], fixed, player.shuffle)}
			{@render control('Previous', 'previous', () => player.previous(), '', fixed)}
		</div>
		{@render control(player.playing ? 'Pause' : 'Play', player.playing ? 'pause' : 'play', () => player.toggle(), 'main')}
		<div class="side">
			{@render control('Next', 'next', () => player.next(), '', fixed || !player.hasNext)}
			{@render control(loops[player.loop], player.loop === 'one' ? 'loopOne' : 'loop', () => player.cycleLoop(), ['extra', player.loop !== 'off' && 'on'], fixed)}
			{#if !compact}<VolumeButton />{/if}
		</div>
	</div>
</div>

<style>
	.line {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
	}
	.side {
		display: contents;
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
		container-type: inline-size;
	}
	.controls:not(.compact) .line {
		gap: 0.75rem;
	}
	.controls:not(.compact) :global(.main) {
		width: 68px;
		height: 68px;
	}
	@media (width >= 800px) {
		.controls:not(.compact) .line {
			gap: 0;
		}
		/* Playing stays in the middle, although there is one more button on its right. */
		@container (width >= 25rem) {
			.controls:not(.compact) .line {
				display: grid;
				grid-template-columns: 1fr auto 1fr;
				gap: 0.5rem;
			}
			.controls:not(.compact) .side {
				display: flex;
				gap: 0.5rem;
			}
			.controls:not(.compact) .side:first-child {
				justify-content: flex-end;
			}
		}
	}
	@media (width < 800px) {
		.compact :global(button) {
			width: 44px;
			min-height: 44px;
		}
		.compact :global(button:not(.main)) {
			display: none;
		}
	}
</style>
