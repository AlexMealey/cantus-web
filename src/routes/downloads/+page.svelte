<script lang="ts">
	import { messageOf } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { count, size } from '#lib/format.js';
	import { nameOf, songsOf } from '#lib/offline/contents.js';
	import { downloads } from '#lib/offline/downloads.svelte.js';
	import type { Quality, SavedCollection } from '#lib/offline/types.js';
	import { fromSongs } from '#lib/player/items.js';
	import { player } from '#lib/player/player.svelte.js';
	import DownloadSettings from '#lib/ui/DownloadSettings.svelte';

	let free = $state<number>();
	let kept = $state(true);
	let error = $state('');
	let dialog = $state<HTMLDialogElement>();

	$effect(() => {
		void downloads.size;
		void navigator.storage?.estimate?.().then(({ quota = 0, usage = 0 }) => (free = Math.max(0, quota - usage)));
		void navigator.storage?.persisted?.().then((persisted) => (kept = persisted));
	});

	const all = $derived(downloads.collections.map((collection) => ({ collection, progress: downloads.progress(collection) })));
	const failed = $derived(all.some(({ progress }) => progress.failed));
	const kinds = { album: 'Album', playlist: 'Playlist', song: 'Song' };
	/** Songs without an album have no page. */
	const hrefOf = (collection: SavedCollection) => {
		if (collection.kind !== 'song') return `/${collection.kind}/${collection.id}`;
		return collection.details.album.loose ? undefined : `/album/${collection.details.album.id}`;
	};
	const lossless = (collection: SavedCollection) => songsOf(collection).some((song) => song.audio.format === 'flac');

	const run = (work: () => Promise<unknown>) => {
		error = '';
		work().catch((e) => (error = messageOf(e)));
	};
	import Icon from '#lib/ui/Icon.svelte';
	import IconButton from '#lib/ui/IconButton.svelte';
</script>

<main>
	<h1>Downloads</h1>
	<p class="error" role="alert">{error}</p>
	{#if !downloads.supported}
		<p>This browser cannot store music. A current Chrome, Edge or Firefox can, over a secure (https) address.</p>
	{:else}
		<p class="muted">{size(downloads.size)} of music on this device{free === undefined ? '' : `, up to ${size(free)} more may fit`}.</p>
		{#if all.length && !kept}
			<p class="muted">The browser may delete downloads if this device runs out of space. Installing the app makes that less likely.</p>
		{/if}
		{#if downloads.waiting}
			<div class="card" role="status">
				{#if downloads.problem}{downloads.problem}
				{:else}{downloads.active?.converting ? 'Making files smaller' : 'Downloading'}, {count(downloads.waiting, 'song')} left. Keep Cantus open.{/if}
				{#if downloads.active}<progress value={downloads.active.progress} aria-label="Current song"></progress>{/if}
			</div>
		{/if}
		{#if failed}<p>Some songs could not be downloaded. <button class="link" onclick={() => run(() => downloads.retryFailed())}>Try again</button></p>{/if}
		{#if !all.length}
			<p>Nothing is downloaded yet. {app.can('download_offline') ? 'Open an album or playlist and choose “Download”.' : 'You do not have permission to download music.'}</p>
		{/if}
		<ul class="list">
			{#each all as { collection, progress } (collection.key)}
				<li>
					<div class="about">
						<a href={hrefOf(collection)}>{nameOf(collection)}</a>
						<small>{kinds[collection.kind]} · {progress.ready} of {count(progress.total, 'song')} · {size(progress.size)}</small>
						{#if lossless(collection)}
							<select aria-label="Quality of {nameOf(collection)}" bind:value={() => collection.quality,
								(quality: Quality) => run(() => downloads.setQuality(collection, quality))}>
								<option value="original">Original files</option>
								<option value="opus">Smaller files</option>
							</select>
						{/if}
					</div>
					<div class="row">
						<IconButton label="Play {nameOf(collection)}" icon="play" onclick={() => player.play(app.server!, fromSongs(songsOf(collection)))} />
						<IconButton label="Remove {nameOf(collection)}" icon="delete" onclick={() => run(() => downloads.remove(collection))} />
					</div>
				</li>
			{/each}
		</ul>
		{#if all.length}<button class="quiet" onclick={() => dialog?.showModal()}><Icon name="delete" size={20} />Remove all downloads</button>{/if}

		<section>
			<h2>Download settings</h2>
			<DownloadSettings />
		</section>
		<dialog bind:this={dialog} aria-labelledby="clear-title">
			<h2 id="clear-title">Remove all downloads?</h2>
			<p>This frees {size(downloads.size)} on this device. Your library stays as it is.</p>
			<div class="row pair">
				<button class="danger" onclick={() => (dialog?.close(), run(() => downloads.clear()))}>Remove all</button>
				<button class="quiet" onclick={() => dialog?.close()}>Keep them</button>
			</div>
		</dialog>
	{/if}
</main>

<style>
	.about {
		min-width: 0;
	}
	.about a {
		color: inherit;
	}
	li select {
		margin-top: 0.5rem;
		min-height: 44px;
		background-color: var(--well);
	}
	li .row {
		justify-content: end;
		flex-shrink: 0;
		max-width: 45%;
	}
	progress {
		display: block;
		width: 100%;
		height: 4px;
		margin-top: 0.5rem;
		accent-color: var(--accent);
	}
	[role='status'] {
		font-variant-numeric: tabular-nums;
	}
</style>
