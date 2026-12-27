<svelte:options namespace="svg" />

<script lang="ts">
	import type { Deck } from './arm.js';

	/** `angle` as armAngle() gives it. The arm is lifted unless it is `down`. */
	let { deck, angle, down }: { deck: Deck; angle: number; down: boolean } = $props();
	const { pivot, arm: length } = $derived(deck);
	// Tenths of a degree are all anyone can see.
	const turn = $derived(`${Math.round(angle * 10) / 10}deg`);
	const around = $derived(`${pivot.x}px ${pivot.y}px`);
</script>

{#snippet parts()}
	<line x1={pivot.x} y1={pivot.y - 88} x2={pivot.x} y2={pivot.y + length - 74} stroke-width="13" stroke-linecap="round" />
	<rect x={pivot.x - 25} y={pivot.y - 116} width="50" height="60" rx="10" />
	<path d="M{pivot.x - 15} {pivot.y + length - 84}h30l5 84h-40z" />
{/snippet}
<g class={['arm', 'shadow', down && 'down']} style:rotate={turn} style:transform-origin={around}>{@render parts()}</g>
<g class={['arm', down && 'down']} style:rotate={turn} style:transform-origin={around} stroke="url(#tube)" fill="#26262c">
	{@render parts()}
	<rect class="needle" x={pivot.x - 4} y={pivot.y + length - 12} width="8" height="14" fill="#e8c36a" stroke="none" />
</g>
<circle cx={pivot.x} cy={pivot.y} r="24" fill="url(#metal)" stroke="#0008" stroke-width="2" />
<defs>
	<linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1efe9" /><stop offset="0.5" stop-color="#9c9a96" /><stop offset="1" stop-color="#55534f" /></linearGradient>
	<linearGradient id="tube" gradientUnits="userSpaceOnUse" x1={pivot.x - 8} y1="0" x2={pivot.x + 8} y2="0"><stop offset="0" stop-color="#8b8985" /><stop offset="0.4" stop-color="#f6f4ee" /><stop offset="1" stop-color="#6b6965" /></linearGradient>
</defs>

<style>
	/* Lifted, the arm is closer to the eye, and its shadow further away. */
	.arm {
		scale: 1.025;
		transition: rotate 0.9s ease-in-out, scale 0.45s ease-out, translate 0.45s ease-out;
	}
	.shadow {
		translate: 16px 24px;
		stroke: #000;
		fill: #000;
		opacity: 0.3;
	}
	.arm.down {
		scale: 1;
	}
	.shadow.down {
		translate: 5px 8px;
	}
	@media (prefers-reduced-motion: reduce) {
		.arm {
			transition: none;
		}
	}
</style>
