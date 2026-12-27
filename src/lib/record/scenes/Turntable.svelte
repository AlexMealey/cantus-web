<script lang="ts">
	import Arm from '../Arm.svelte';
	import { armAngle, TURNTABLE as DECK } from '../arm.js';
	import { RecordChange } from '../change.svelte.js';
	import Details from '../Details.svelte';
	import Disc from '../Disc.svelte';
	import type { SceneProps } from './props.js';

	let { song, pressing, playing, progress, settings, shown, words }: SceneProps = $props();
	const change = new RecordChange(() => pressing);
	const settled = $derived(change.phase === 'still');
	const down = $derived(playing && settled && !!song);
	const angle = $derived(song && settled ? armAngle(progress) : DECK.rest);

	const { centre, record, pivot } = DECK;
	const percent = (value: number, all: number) => `${(value / all) * 100}%`;
	const round = (radius: number) =>
		`left:${percent(centre.x - radius, 1000)};top:${percent(centre.y - radius, 800)};width:${percent(radius * 2, 1000)};height:${percent(radius * 2, 800)}`;
</script>

<div class={['scene', words && 'split']}>
	<div class="place">
		<div class="deck" role="img" aria-label={playing ? 'A record is playing' : 'A record player'} data-needle={down ? 'down' : 'up'}>
			<div class="platter" style={round(record + 14)}></div>
			<div class={['record', change.phase]} style={round(record)}>
				<Disc cover={change.seen.cover} colour={change.seen.colour} vinyl={settings.vinyl} rpm={settings.rpm} turning={playing && settled && !!song} />
			</div>
			<svg viewBox="0 0 1000 800" aria-hidden="true">
				<circle cx={pivot.x} cy={pivot.y} r="62" fill="#0006" />
				<circle cx={pivot.x} cy={pivot.y} r="56" fill="url(#metal)" stroke="#0008" stroke-width="2" />
				<rect x="895" y="640" width="46" height="100" rx="10" fill="#0005" />
				<rect x="909" y="652" width="18" height="76" rx="6" fill="#111" />
				<rect x="901" y="680" width="34" height="16" rx="4" fill="url(#metal)" />
				<Arm deck={DECK} {angle} {down} />
			</svg>
		</div>
	</div>
	{#if words}<div class="text"><Details {song} {shown} /></div>{/if}
</div>

<style>
	.scene {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 5vmin 5vmin var(--floor);
	}
	.place {
		width: min(100%, 92vh);
	}
	.split {
		align-content: center;
		gap: 4vmin;
	}
	.split .place {
		width: min(100%, 58vh);
	}
	.text {
		width: 100%;
		max-width: 60rem;
		text-align: center;
	}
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
	/* A mat and the pin in its middle, which show while there is no record */
	.platter {
		background:
			radial-gradient(circle, #e4e2dc 0 0.9%, #55534f 1.1% 1.4%, #0000 1.6%),
			radial-gradient(circle, #232328 66.5%, #0000 67%),
			conic-gradient(#8b8985, #d8d6d0, #77756f, #cfcdc7, #6d6b66, #d3d1cb, #8b8985);
		box-shadow: 0 0.4rem 1.2rem #000000b3;
	}
	/* The shadow of a record in the air */
	.record::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 50%;
		box-shadow: 0 5vmin 5vmin #000000a6;
		opacity: 0;
	}
	/* Up and away once the arm has lifted; the next one comes from the side and settles. */
	.leaving {
		z-index: 1;
		animation: leave 0.6s cubic-bezier(0.6, 0, 0.9, 0.5) 0.3s both;
	}
	.arriving {
		z-index: 1;
		animation: arrive 0.85s cubic-bezier(0.2, 0.7, 0.3, 1) both;
	}
	.leaving::before {
		animation: rise 0.25s 0.3s both;
	}
	.arriving::before {
		animation: rise 0.35s 0.5s reverse both;
	}
	@keyframes leave {
		35% {
			transform: translateY(-3%) scale(1.06);
		}
		to {
			transform: translateY(-120vh) scale(1.12);
		}
	}
	@keyframes arrive {
		from {
			transform: translateX(-110vw) scale(1.1);
		}
		65% {
			transform: scale(1.06);
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}
	svg {
		position: absolute;
		z-index: 2;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	@media (orientation: landscape) {
		.split {
			grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
			gap: 5vw;
			padding-inline: 5vw;
		}
		.split .place {
			width: min(100%, 100vh);
		}
		.split .text {
			text-align: left;
		}
	}
</style>
