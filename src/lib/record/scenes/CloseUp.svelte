<script lang="ts">
	import Arm from '../Arm.svelte';
	import { armAngle, CLOSEUP as DECK } from '../arm.js';
	import { RecordChange } from '../change.svelte.js';
	import Details from '../Details.svelte';
	import Disc from '../Disc.svelte';
	import type { SceneProps } from './props.js';

	let { song, pressing, playing, progress, settings, shown, words }: SceneProps = $props();
	const change = new RecordChange(() => pressing);
	const settled = $derived(change.phase === 'still');
	const down = $derived(playing && settled && !!song);
	const angle = $derived(song && settled ? armAngle(progress, DECK) : DECK.rest);
</script>

<!-- arm.test.ts checks that the needle stays on the screen. Change the places there too. -->
<div class="place" role="img" aria-label={playing ? 'A record is playing' : 'A record'} data-needle={down ? 'down' : 'up'}>
	<div class={['record', change.phase]}>
		<Disc cover={change.seen.cover} colour={change.seen.colour} vinyl={settings.vinyl} rpm={settings.rpm} turning={playing && settled && !!song} />
	</div>
	<svg viewBox="0 0 1000 1000" aria-hidden="true"><Arm deck={DECK} {angle} {down} /></svg>
</div>
{#if words}
	<div class="shade"></div>
	<div class="text"><Details {song} {shown} fit /></div>
{/if}

<style>
	.place {
		position: absolute;
		top: calc(45vh - 80vmin);
		left: 34vw;
		width: 160vmin;
		height: 160vmin;
	}
	.record {
		position: absolute;
		inset: 1%;
		border-radius: 50%;
		box-shadow: 0 0 9vmin #000000b3;
	}
	/* Rolls out of the picture once the arm has lifted, and the next one rolls in. */
	.leaving {
		animation: roll 0.6s cubic-bezier(0.6, 0, 0.9, 0.5) 0.3s both;
	}
	.arriving {
		animation: roll 0.85s cubic-bezier(0.7, 0, 0.8, 0.3) reverse both;
	}
	@keyframes roll {
		to {
			transform: translateX(max(75vw, 170vmin)) rotate(110deg);
		}
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.shade {
		position: absolute;
		inset: -20px;
		background: linear-gradient(75deg, #000000b3 12%, transparent 48%);
	}
	.text {
		--title: clamp(2.2rem, 11vmin, 9rem);
		--by: clamp(1.1rem, 3.8vmin, 3rem);
		position: absolute;
		bottom: var(--floor);
		left: 5vw;
		width: min(38vw, 90vmin);
	}
	@media (orientation: portrait) {
		.place {
			top: 44vh;
			left: calc(50vw - 80vmin);
		}
		/* The arm comes from the right instead, away from the words. */
		svg {
			rotate: 90deg;
		}
		.shade {
			background: linear-gradient(#000000b3 15%, transparent 48%);
		}
		.text {
			inset: 7vmin 7vw auto;
			width: auto;
			max-height: 42vh;
		}
	}
</style>
