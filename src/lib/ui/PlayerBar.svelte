<script lang="ts">
	import { clock, names } from '#lib/format.js';
	import { player } from '#lib/player/player.svelte.js';
	import { contextMenu } from './contextMenu.js';
	import Controls from './Controls.svelte';
	import { openRecord } from '#lib/record/open.js';
	import IconButton from './IconButton.svelte';
	import Cover from './Cover.svelte';
	import Seek from './Seek.svelte';
	import { playingTarget } from './targets.js';
	import Volume from './Volume.svelte';

	const song = $derived(player.current);
</script>

{#if song}
	<section aria-label="Player" {@attach contextMenu(() => playingTarget(song))}>
		<Seek />
		<div class="bar">
			<a class="song" href="/playing" aria-label="Now playing: {song.title}">
				<span class="art"><Cover id={song.coverId} /></span>
				<span class="text">
					<strong>{song.title}</strong>
					{#if player.error}
						<span class="error" role="alert">{player.error}</span>
					{:else}
						<span class="faint">{names(song.artists)}</span>
					{/if}
				</span>
			</a>
			<Controls compact />
			<div class="side">
				<span class="faint">{clock(player.position)} / {clock(song.duration)}</span>
				<Volume />
				<IconButton label="Record view" icon="record" class="bare" onclick={openRecord} />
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
		backdrop-filter: var(--blur);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.song {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		border-radius: 14px;
		color: inherit;
		text-decoration: none;
	}
	.art {
		width: 48px;
		flex-shrink: 0;
		--cover-radius: 14px;
	}
	.text {
		min-width: 0;
		display: grid;
		font-size: 0.95rem;
	}
	.text > * {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	strong {
		font-weight: 500;
	}
	/* Grey text is too faint over glass. */
	.faint {
		color: #d0d0d8;
		font-size: 0.875rem;
		font-variant-numeric: tabular-nums;
	}
	.side {
		display: none;
	}
	@media (width >= 800px) {
		section {
			inset: auto 1rem 1rem var(--nav-width);
		}
		.side {
			flex: 1;
			min-width: 0;
			display: flex;
			align-items: center;
			justify-content: flex-end;
			gap: 0.5rem;
			white-space: nowrap;
		}
	}
</style>
