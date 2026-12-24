<script lang="ts">
	import { clock, names } from '#lib/format.js';
	import type { QueueItem } from '#lib/player/items.js';
	import { connection } from '#lib/offline/connection.svelte.js';
	import { downloads } from '#lib/offline/downloads.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import Cover from './Cover.svelte';
	import { contextMenu } from './contextMenu.js';
	import Icon from './Icon.svelte';
	import { menu, type Action } from './menu.svelte.js';
	import { songTarget } from './targets.js';

	type Props = {
		item: QueueItem;
		onplay: () => void;
		/** Shown in place of the cover */
		number?: number;
		/** Leaves out the artists if they are the same */
		albumArtists?: string;
		detail?: string;
		/** Defaults to whether this song is playing */
		current?: boolean;
		actions?: Action[];
	};
	let { item, onplay, number, albumArtists, detail, current, actions }: Props = $props();
	const playing = $derived(current ?? player.current?.recordingId === item.recordingId);
	const saved = $derived(downloads.has(item.audioId));
</script>

<div class={['row-song', playing && 'current', connection.offline && !saved && 'missing']} {@attach contextMenu(() => songTarget(item, actions))}>
	<button class="play" aria-current={playing ? 'true' : undefined} onclick={onplay}>
		{#if number === undefined}
			<span class="art"><Cover id={item.coverId} /></span>
		{:else}
			<span class="muted number">{number}</span>
		{/if}
		<span class="name">
			<span class="title">{item.title}</span>
			{#if names(item.artists) !== albumArtists}<small>{names(item.artists)}</small>{/if}
		</span>
		{#if saved}<span class="saved"><Icon name="downloaded" /><span class="visually-hidden">Downloaded</span></span>{/if}
		{#if detail}<small class="detail">{detail}</small>{/if}
		<span class="muted number">{clock(item.duration)}</span>
	</button>
	<button class="icon more" aria-label="More for {item.title}" title="More" onclick={(e) => menu.openAt(songTarget(item, actions), e)}>
		<Icon name="more" />
	</button>
</div>

<style>
	.row-song {
		display: flex;
		align-items: center;
		border-radius: 16px;
	}
	.row-song:hover {
		background: var(--surface);
	}
	button {
		background: none;
		color: var(--text);
		border-radius: 16px;
	}
	.play {
		flex: 1;
		min-width: 0;
		min-height: 56px;
		display: flex;
		align-items: center;
		gap: 0.9rem;
		padding: 0.35rem 0.5rem;
		font-weight: 400;
		text-align: left;
	}
	.art {
		width: 48px;
		flex-shrink: 0;
		--cover-radius: 14px;
	}
	.name {
		flex: 1;
		min-width: 0;
	}
	.title,
	.name small {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.current .title {
		color: var(--accent);
	}
	.number {
		min-width: 1.75rem;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.saved {
		display: grid;
		flex-shrink: 0;
		color: var(--accent);
		scale: 0.75;
	}
	.missing .play {
		opacity: 0.5;
	}
	.more {
		color: var(--muted);
	}
	@media (width < 800px) {
		.detail {
			display: none;
		}
	}
</style>
