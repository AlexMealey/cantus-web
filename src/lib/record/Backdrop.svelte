<script lang="ts">
	import { fade } from 'svelte/transition';
	import type { Settings } from './look.svelte.js';

	/** `colours` are those of the cover, the most striking first. */
	let { settings, cover, colours }: { settings: Settings; cover: string; colours: string[] } = $props();
	const drifting = $derived([0, 1, 2].map((at) => colours[at % Math.max(1, colours.length)] ?? ['#7a4a2b', '#4b3a63', '#25424a'][at]));
	/** The same for every visit, but irregular enough */
	const specks = Array.from({ length: 22 }, (_, i) => {
		const pick = (seed: number) => (Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453) % 1;
		const part = (seed: number) => Math.abs(pick(seed));
		return `left:${part(1) * 100}%;top:${part(2) * 100}%;--size:${1.5 + part(3) * 3}px;--time:${22 + part(4) * 30}s;--late:${-part(5) * 50}s;--far:${(part(6) - 0.5) * 24}vw`;
	});
</script>

<div class={['back', settings.background]} style:--plain={settings.backgroundColour} aria-hidden="true">
	{#if settings.background === 'cover'}
		{#key cover}
			{#if cover}<img src={cover} alt="" transition:fade={{ duration: 1500 }} />{/if}
		{/key}
	{:else if settings.background === 'drift'}
		{#each drifting as colour, index (index)}<i class="blob" style:--colour={colour} style:--turn="{index * 120}deg" style:--time="{70 + index * 23}s"></i>{/each}
	{/if}
	<div class="shade"></div>
	{#if settings.flicker}<div class="flicker"></div>{/if}
	{#if settings.dust}{#each specks as speck (speck)}<i class="speck" style={speck}></i>{/each}{/if}
	{#if settings.grain}<div class="grain"></div>{/if}
</div>

<style>
	.back {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: #0c0a0b;
	}
	.back > * {
		position: absolute;
	}
	.lamp {
		background:
			radial-gradient(60% 75% at 82% 8%, #ffb45ec9, #b4552a80 40%, transparent 75%),
			radial-gradient(70% 80% at 10% 100%, #5a2618b3, transparent),
			#1a0f0c;
	}
	.plain {
		background: var(--plain);
	}
	/* Small and then enlarged, because blurring a whole screen is a lot of work. */
	img {
		inset: 0;
		margin: auto;
		width: 12vmax;
		height: 12vmax;
		object-fit: cover;
		filter: blur(1.2vmax) saturate(1.3);
		scale: 11;
	}
	.shade {
		inset: 0;
		background: radial-gradient(circle at 50% 45%, #0000004d, #000000a6);
	}
	.lamp .shade,
	.plain .shade {
		background: radial-gradient(circle at 50% 45%, #0000001a, #00000080);
	}
	.blob {
		inset: 0;
		margin: auto;
		width: 90vmax;
		height: 90vmax;
		border-radius: 50%;
		background: radial-gradient(circle, var(--colour), transparent 65%);
		opacity: 0.6;
		transform: rotate(var(--turn)) translate(32vmax);
		animation: drift var(--time) linear infinite;
	}
	@keyframes drift {
		to {
			transform: rotate(calc(var(--turn) + 1turn)) translate(32vmax);
		}
	}
	.speck {
		width: var(--size);
		height: var(--size);
		border-radius: 50%;
		background: #ffe9c9;
		opacity: 0;
		animation: float var(--time) linear var(--late) infinite;
	}
	@keyframes float {
		20%,
		75% {
			opacity: 0.45;
		}
		to {
			transform: translate(var(--far), -35vh);
			opacity: 0;
		}
	}
	/* Slow and faint, so that it is safe for people who react to flashing light */
	.flicker {
		inset: 0;
		background: radial-gradient(80% 90% at 80% 10%, #ffc98a, transparent 70%);
		opacity: 0.1;
		animation: flicker 7s ease-in-out infinite;
	}
	@keyframes flicker {
		17% { opacity: 0.16; }
		31% { opacity: 0.09; }
		52% { opacity: 0.14; }
		70% { opacity: 0.08; }
		86% { opacity: 0.13; }
	}
	.grain {
		inset: -100px;
		opacity: 0.13;
		background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 1.4 -.4'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)'/%3E%3C/svg%3E");
		animation: grain 1.1s steps(1) infinite;
	}
	@keyframes grain {
		20% { transform: translate(37px, -61px); }
		40% { transform: translate(-83px, 24px); }
		60% { transform: translate(59px, 78px); }
		80% { transform: translate(-41px, -35px); }
	}
	@media (prefers-reduced-motion: reduce) {
		.back * {
			animation: none;
		}
	}
</style>
