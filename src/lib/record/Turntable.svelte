<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import { ARM, armAngle, CENTRE, LABEL, PIVOT, RECORD, REST } from './arm.js';
	import type { Vinyl } from './look.svelte.js';

	type Props = {
		/** Changes with every song */
		song?: object;
		cover: string;
		playing: boolean;
		/** From 0 to 1 */
		progress: number;
		vinyl: Vinyl;
		colour: string;
		rpm: number;
	};
	let { song, cover, playing, progress, vinyl, colour, rpm }: Props = $props();

	const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
	/** The arm goes back to the edge between two songs. */
	let changing = $state(false);
	const down = $derived(playing && !changing && !!song);
	// Tenths of a degree are all anyone can see.
	const angle = $derived(song ? Math.round(armAngle(changing ? 0 : progress) * 10) / 10 : REST);

	let first = true;
	$effect(() => {
		void song;
		if (first) return void (first = false);
		changing = true;
		const timer = setTimeout(() => (changing = false), 1300);
		return () => clearTimeout(timer);
	});

	let disc = $state<HTMLElement>();
	let spin: Animation | undefined;
	onMount(() => {
		if (calm) return;
		spin = disc!.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(1turn)' }], { duration: 1000, iterations: Infinity });
		spin.playbackRate = 0;
		return () => spin?.cancel();
	});
	/** A real one needs a moment to reach its speed, and to stop. */
	$effect(() => {
		const target = playing && song ? (rpm === 45 ? 45 : 100 / 3) / 60 : 0;
		return untrack(() => {
			if (!spin) return;
			let frame: number;
			const from = spin.playbackRate;
			const start = performance.now();
			const step = (now: number) => {
				const part = Math.min(1, (now - start) / 1400);
				spin!.playbackRate = from + (target - from) * (1 - (1 - part) ** 2);
				if (part < 1) frame = requestAnimationFrame(step);
				// Nothing moves, so the browser need not draw either.
				else if (!target) spin!.pause();
			};
			spin.play();
			frame = requestAnimationFrame(step);
			return () => cancelAnimationFrame(frame);
		});
	});

	const percent = (value: number, all: number) => `${(value / all) * 100}%`;
	const round = (radius: number) =>
		`left:${percent(CENTRE.x - radius, 1000)};top:${percent(CENTRE.y - radius, 800)};width:${percent(radius * 2, 1000)};height:${percent(radius * 2, 800)}`;
</script>

<div class="deck" role="img" aria-label={playing ? 'A record is playing' : 'A record player'} data-needle={down ? 'down' : 'up'}>
	<div class="platter" style={round(RECORD + 14)}></div>
	<div class={['disc', vinyl]} style={round(RECORD)} style:--vinyl={vinyl === 'black' ? '#15151a' : colour} bind:this={disc}>
		<div class="marks"></div>
		<div class="label" style:width={percent(LABEL, RECORD)}>
			{#key song}
				<div class="art" transition:fade={{ duration: calm ? 0 : 700 }}>
					{#if cover}<img src={cover} alt="" />{/if}
				</div>
			{/key}
			<div class="hole"></div>
		</div>
	</div>
	<!-- Light stays where it is while the record turns. -->
	<div class="shine" style={round(RECORD)}></div>
	<svg viewBox="0 0 1000 800" aria-hidden="true">
		<circle cx={PIVOT.x} cy={PIVOT.y} r="62" fill="#0006" />
		<circle cx={PIVOT.x} cy={PIVOT.y} r="56" fill="url(#metal)" stroke="#0008" stroke-width="2" />
		<rect x="895" y="640" width="46" height="100" rx="10" fill="#0005" />
		<rect x="909" y="652" width="18" height="76" rx="6" fill="#111" />
		<rect x="901" y="680" width="34" height="16" rx="4" fill="url(#metal)" />
		{#snippet arm()}
			<line x1={PIVOT.x} y1={PIVOT.y - 88} x2={PIVOT.x} y2={PIVOT.y + ARM - 74} stroke-width="13" stroke-linecap="round" />
			<rect x={PIVOT.x - 25} y={PIVOT.y - 116} width="50" height="60" rx="10" />
			<path d="M{PIVOT.x - 15} {PIVOT.y + ARM - 84}h30l5 84h-40z" />
		{/snippet}
		<g class={['arm', 'shadow', down && 'down']} style:rotate="{angle}deg" style:transform-origin="{PIVOT.x}px {PIVOT.y}px">{@render arm()}</g>
		<g class={['arm', down && 'down']} style:rotate="{angle}deg" style:transform-origin="{PIVOT.x}px {PIVOT.y}px" stroke="url(#tube)" fill="#26262c">
			{@render arm()}
			<rect x={PIVOT.x - 4} y={PIVOT.y + ARM - 12} width="8" height="14" fill="#e8c36a" stroke="none" />
		</g>
		<circle cx={PIVOT.x} cy={PIVOT.y} r="24" fill="url(#metal)" stroke="#0008" stroke-width="2" />
		<defs>
			<linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1efe9" /><stop offset="0.5" stop-color="#9c9a96" /><stop offset="1" stop-color="#55534f" /></linearGradient>
			<linearGradient id="tube" gradientUnits="userSpaceOnUse" x1={PIVOT.x - 8} y1="0" x2={PIVOT.x + 8} y2="0"><stop offset="0" stop-color="#8b8985" /><stop offset="0.4" stop-color="#f6f4ee" /><stop offset="1" stop-color="#6b6965" /></linearGradient>
		</defs>
	</svg>
</div>

<style>
	.deck {
		position: relative;
		width: 100%;
		aspect-ratio: 1000 / 800;
		border-radius: 3.5%/4.4%;
		background:
			linear-gradient(160deg, #ffffff1f, transparent 30%, #00000059),
			repeating-linear-gradient(92deg, #0000 0 7px, #2a140a26 7px 9px, #0000 9px 17px, #5b331c33 17px 18px),
			linear-gradient(95deg, #6b4229, #81523a 30%, #6a4029 55%, #7c4e34 80%, #5f3823);
		box-shadow: 0 1.5rem 4rem #000000a6, inset 0 0 0 1px #ffffff1a, inset 0 -0.4rem 0.6rem #0005;
	}
	.deck > div {
		position: absolute;
		border-radius: 50%;
	}
	.platter {
		background: conic-gradient(#8b8985, #d8d6d0, #77756f, #cfcdc7, #6d6b66, #d3d1cb, #8b8985);
		box-shadow: 0 0.4rem 1.2rem #000000b3;
	}
	.disc {
		overflow: hidden;
		background:
			repeating-radial-gradient(circle, #ffffff0f 0 1px, #0000 1px 3px, #00000038 3px 4px, #0000 4px 5px),
			radial-gradient(circle, #0000 60%, #00000040 99%),
			var(--vinyl);
		will-change: transform;
	}
	.clear {
		background:
			repeating-radial-gradient(circle, #ffffff1c 0 1px, #0000 1px 4px, #00000026 4px 5px),
			color-mix(in srgb, var(--vinyl) 45%, transparent);
	}
	/* The gaps between songs, and specks that show that it turns */
	.marks {
		position: absolute;
		inset: 0;
		background:
			conic-gradient(from 20deg, #ffffff0a, #0000 9% 47%, #ffffff0d 52%, #0000 60%),
			radial-gradient(circle, #0000 44.6%, #0006 44.8% 45.4%, #0000 45.6% 56%, #0006 56.2% 56.8%, #0000 57% 61%, #0005 61.2% 61.6%, #0000 61.8%);
	}
	.label {
		position: absolute;
		inset: 0;
		margin: auto;
		aspect-ratio: 1;
		overflow: hidden;
		border-radius: 50%;
		background: #d9cdb4;
		box-shadow: 0 0 0 2px #0006;
	}
	.art {
		position: absolute;
		inset: 0;
		background: radial-gradient(circle, #d9cdb4 30%, #c4b594);
	}
	.art img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.hole {
		position: absolute;
		inset: 0;
		margin: auto;
		width: 7%;
		aspect-ratio: 1;
		border-radius: 50%;
		background: radial-gradient(circle at 35% 30%, #fff, #8d8b86 60%, #55534f);
		box-shadow: 0 0 0 2px #0008;
	}
	.shine {
		background: conic-gradient(from 35deg, #ffffff2b, #0000 11% 39%, #ffffff17 50%, #0000 61% 89%, #ffffff2b);
		mask: radial-gradient(circle, #0000 37.5%, #000 38%);
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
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
