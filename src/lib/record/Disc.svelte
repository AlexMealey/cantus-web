<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import { calm } from './change.svelte.js';
	import type { Speed, Vinyl } from './settings.js';

	/** A turning record that fills its box */
	type Props = { cover: string; turning: boolean; vinyl: Vinyl; colour: string; rpm: Speed };
	let { cover, turning, vinyl, colour, rpm }: Props = $props();

	const still = calm();
	let disc = $state<HTMLElement>();
	let spin: Animation | undefined;
	onMount(() => {
		if (still) return;
		spin = disc!.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(1turn)' }], { duration: 1000, iterations: Infinity });
		spin.playbackRate = 0;
		return () => spin?.cancel();
	});
	/** A real one needs a moment to reach its speed, and to stop. */
	$effect(() => {
		// What is called 33 is really 33⅓.
		const target = turning ? (rpm === 33 ? 100 / 3 : rpm) / 60 : 0;
		return untrack(() => {
			if (!spin) return;
			let frame: number;
			const from = spin.playbackRate;
			const start = performance.now();
			const step = (now: number) => {
				// A frame can be dated just before the start. Browsers refuse to play backwards forever.
				const part = Math.min(1, Math.max(0, (now - start) / 1400));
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
</script>

<div class="round">
	<div class={['disc', vinyl]} style:--vinyl={vinyl === 'black' ? '#15151a' : colour} bind:this={disc}>
		<div class="marks"></div>
		<div class="label">
			{#key cover}
				<div class="art" transition:fade={{ duration: still ? 0 : 400 }}>
					{#if cover}<img src={cover} alt="" />{/if}
				</div>
			{/key}
			<div class="hole"></div>
		</div>
	</div>
	<!-- Light stays where it is while the record turns. -->
	<div class="shine"></div>
</div>

<style>
	.round,
	.round > * {
		position: absolute;
		inset: 0;
		border-radius: 50%;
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
		width: 37.1%;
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
</style>
