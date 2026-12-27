<script lang="ts">
	import { player } from '#lib/player/player.svelte.js';
	import Icon from './Icon.svelte';

	const silent = $derived(player.muted || player.volume === 0);
</script>

<!-- Phones have buttons for their own volume, but not for a screen's. -->
<div class={{ own: !(player.sharedVolume && player.canControl) }}>
	<button class="icon" aria-label="Mute" title="Mute" aria-pressed={player.muted} onclick={() => player.toggleMuted()}>
		<Icon name={silent ? 'muted' : 'volume'} />
	</button>
	<input
		class="slider"
		type="range"
		aria-label="Volume"
		aria-valuetext="{Math.round((player.muted ? 0 : player.volume) * 100)}%"
		min="0"
		max="1"
		step="0.05"
		value={player.muted ? 0 : player.volume}
		oninput={(e) => player.setVolume(e.currentTarget.valueAsNumber)}
	/>
</div>

<style>
	div {
		display: flex;
		align-items: center;
	}
	button {
		background: none;
		color: var(--text);
	}
	input {
		width: 6.5rem;
	}
	@media (width < 800px) {
		.own {
			display: none;
		}
	}
</style>
