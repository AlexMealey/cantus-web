<script lang="ts">
	import { clock } from '#lib/format.js';
	import { player } from '#lib/player/player.svelte.js';

	const duration = $derived(player.current?.duration ?? 0);
	/** While dragging, the song plays on but the handle stays with the finger. */
	let dragged = $state<number>();
	const shown = $derived(dragged ?? player.position);
</script>

<input
	class="slider"
	type="range"
	aria-label="Position"
	aria-valuetext="{clock(shown)} of {clock(duration)}"
	min="0"
	disabled={!player.canControl}
	max={duration}
	step="1"
	value={shown}
	oninput={(e) => (dragged = e.currentTarget.valueAsNumber)}
	onchange={(e) => {
		player.seek(e.currentTarget.valueAsNumber);
		dragged = undefined;
	}}
/>
