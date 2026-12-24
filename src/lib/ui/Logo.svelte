<script lang="ts">
	import { logo } from '#lib/logo/logo.svelte.js';
	import { player } from '#lib/player/player.svelte.js';

	let { size = 40 }: { size?: number } = $props();
	const id = $props.id();
</script>

<span class={['logo', { playing: player.playing }]} style:width="{size}px" style:height="{size}px" aria-hidden="true">
	<!-- Drawn by this app; only its colours vary, and they are always hex colours. -->
	{@html logo.svg(id)}
</span>

<style>
	.logo {
		display: block;
		flex-shrink: 0;
	}
	.logo :global(svg) {
		display: block;
	}
	/* Paused rather than removed, so that it stops where it is. */
	.logo :global(.turns) {
		animation: turn 6s linear infinite paused;
	}
	.logo :global(.pulses) {
		animation: pulse 2.4s ease-in-out infinite paused;
	}
	.logo :global(.pulses:nth-of-type(2)) {
		animation-delay: 0.15s;
	}
	.logo :global(.pulses:nth-of-type(3)) {
		animation-delay: 0.3s;
	}
	.logo :global(.pulses:nth-of-type(4)) {
		animation-delay: 0.45s;
	}
	.playing :global(:is(.turns, .pulses)) {
		animation-play-state: running;
	}
	@keyframes turn {
		to {
			rotate: 1turn;
		}
	}
	@keyframes pulse {
		50% {
			scale: 1.05;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.logo :global(:is(.turns, .pulses)) {
			animation: none;
		}
	}
</style>
