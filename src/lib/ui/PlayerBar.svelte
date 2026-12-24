<script lang="ts">
	import { clock } from '#lib/format.js';
	import { player } from '#lib/player/player.svelte.js';
	import Cover from './Cover.svelte';

	const song = $derived(player.current);
	const icons = {
		play: 'M7 4v16l13-8z',
		pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
		next: 'M5 4v16l10-8zM17 4h3v16h-3z',
		previous: 'M19 4v16L9 12zM4 4h3v16H4z'
	};
</script>

{#snippet control(label: string, icon: string, onclick: () => void, look = '', disabled = false)}
	<button class={['icon', look]} aria-label={label} {onclick} {disabled}>
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} fill="currentColor" /></svg>
	</button>
{/snippet}

{#if song}
	<section aria-label="Player">
		<input
			type="range"
			aria-label="Position"
			aria-valuetext="{clock(player.position)} of {clock(song.duration)}"
			min="0"
			max={song.duration}
			step="1"
			value={player.position}
			onchange={(e) => player.seek(e.currentTarget.valueAsNumber)}
		/>
		<div class="bar">
			<a class="art" href="/album/{song.albumId}" aria-label="Open {song.album}"><Cover id={song.coverId} /></a>
			<div class="song">
				<strong>{song.title}</strong>
				{#if player.error}
					<span class="error" role="alert">{player.error}</span>
				{:else}
					<span class="muted">{song.artists}</span>
				{/if}
			</div>
			<span class="time muted">{clock(player.position)} / {clock(song.duration)}</span>
			<div class="controls">
				{@render control('Previous', icons.previous, () => player.previous())}
				{@render control(player.playing ? 'Pause' : 'Play', player.playing ? icons.pause : icons.play, () => player.toggle(), 'main')}
				{@render control('Next', icons.next, () => player.next(), '', player.index + 1 >= player.queue.length)}
			</div>
		</div>
	</section>
{/if}

<style>
	section {
		position: fixed;
		z-index: 1;
		/* Sits above the phone's floating navigation. */
		inset: auto 1rem calc(5.9rem + env(safe-area-inset-bottom));
		margin: 0;
		padding: 0.25rem 0.75rem 0.6rem;
		border: 1px solid var(--glass-line);
		border-radius: var(--radius);
		background: var(--glass);
		backdrop-filter: blur(20px);
	}
	@media (width >= 800px) {
		section {
			inset: auto 1rem 1rem 16rem;
		}
	}
	input {
		display: block;
		min-height: 24px;
		height: 24px;
		margin: 0;
		padding: 0;
		border: 0;
		background: none;
		accent-color: var(--accent);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.art {
		width: 48px;
		flex-shrink: 0;
		--cover-radius: 14px;
	}
	.song {
		flex: 1;
		min-width: 0;
		display: grid;
		font-size: 0.95rem;
	}
	.song > * {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	strong {
		font-weight: 500;
	}
	/* Grey text is too faint over glass. */
	.muted {
		color: #d0d0d8;
		font-size: 0.875rem;
	}
	.time {
		font-variant-numeric: tabular-nums;
	}
	.controls {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}
	.controls button {
		background: none;
		color: var(--text);
	}
	.controls .main {
		background: var(--accent);
		color: var(--on-accent);
	}
	svg {
		width: 22px;
	}
	@media (width < 800px) {
		.time {
			display: none;
		}
		.controls {
			gap: 0;
		}
		.controls button {
			width: 44px;
			min-height: 44px;
		}
	}
</style>
