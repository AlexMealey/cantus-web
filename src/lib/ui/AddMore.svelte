<script lang="ts">
	import { onMount } from 'svelte';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { names } from '#lib/format.js';
	import { fromSongs, type QueueItem } from '#lib/player/items.js';
	import { preview } from '#lib/player/preview.svelte.js';
	import { findRelated } from '#lib/player/related.js';
	import Cover from './Cover.svelte';
	import IconButton from './IconButton.svelte';

	type Props = { playlist: Schemas['PlaylistDetails']; onadd: () => Promise<unknown>; onclose: () => void };
	let { playlist, onadd, onclose }: Props = $props();

	let dialog = $state<HTMLDialogElement>();
	let text = $state('');
	/** What the search found. Without one, suggestions are shown. */
	let found = $state.raw<QueueItem[]>();
	let suggested = $state.raw<QueueItem[]>([]);
	let tag = $state<string>();
	let busy = $state(false);
	let status = $state('');
	let error = $state('');
	let latest = 0;
	let timer: ReturnType<typeof setTimeout>;
	/** Suggestions that were passed over, so that asking again brings others */
	let seen: string[] = [];

	const here = $derived(new Set(playlist.songs.map((song) => song.recording_id)));
	const shown = $derived(found ?? suggested);

	onMount(() => {
		dialog?.showModal();
		void suggest();
		return () => {
			clearTimeout(timer);
			latest++;
			preview.stop();
		};
	});

	/** Runs the newest request only. */
	async function run(work: (current: () => boolean) => Promise<void>) {
		const mine = ++latest;
		busy = true;
		error = status = '';
		try {
			await work(() => mine === latest);
		} catch (e) {
			if (mine === latest) error = messageOf(e);
		}
		if (mine === latest) busy = false;
	}

	const suggest = () =>
		run(async (current) => {
			const ask = (exclude: string[]) => findRelated(app.server!, { songs: [...here], exclude, tag_id: tag, limit: 15 });
			let songs = await ask(seen);
			if (!songs.length && seen.length) {
				seen = [];
				songs = await ask([]);
			}
			if (!current()) return;
			seen.push(...songs.map((song) => song.recordingId));
			suggested = songs;
			if (!songs.length) status = here.size ? 'Nothing related was found. Tags on the songs help, or search for something.' : 'Add a first song, and similar ones are suggested here.';
		});

	function typed() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			const q = text.trim();
			if (!q) {
				found = undefined;
				latest++;
				busy = false;
				status = '';
				if (!suggested.length) void suggest();
				return;
			}
			void run(async (current) => {
				const results = await unwrap(app.api.GET('/api/v1/search', { params: { query: { q } } }));
				if (!current()) return;
				found = fromSongs(results.songs);
				if (!found.length) status = `No songs found for “${q}”.`;
			});
		}, 250);
	}

	async function add(item: QueueItem) {
		error = '';
		try {
			const params = { path: { id: playlist.playlist.id } };
			await unwrap(app.api.POST('/api/v1/playlists/{id}/songs', { params, body: { recording_ids: [item.recordingId] } }));
			await onadd();
			if (preview.current === item.recordingId) preview.stop();
			suggested = suggested.filter((song) => song.recordingId !== item.recordingId);
			if (!found && !suggested.length) await suggest();
		} catch (e) {
			error = messageOf(e);
		}
	}
</script>

<dialog bind:this={dialog} aria-labelledby="more-title" {onclose} onclick={(e) => e.target === dialog && dialog?.close()}>
	<div class="content">
		<div class="top">
			<h2 id="more-title">Add more songs</h2>
			<IconButton label="Close" icon="remove" onclick={() => dialog?.close()} />
		</div>
		<input type="search" aria-label="Search for songs" placeholder="Search for songs" bind:value={text} oninput={typed} />
		{#if !found}
			<div class="top">
				<h3>Suggestions</h3>
				<IconButton label="Other suggestions" icon="refresh" disabled={busy} onclick={suggest} />
			</div>
			{#if playlist.tags?.length}
				<div class="filters" role="group" aria-label="Only with this tag">
					{#each playlist.tags as { id, name } (id)}
						<button class={{ on: tag === id }} aria-pressed={tag === id} onclick={() => {
							tag = tag === id ? undefined : id;
							seen = [];
							void suggest();
						}}>{name}</button>
					{/each}
				</div>
			{/if}
		{/if}
		<p class="error" role="alert">{error}</p>
		<p class="muted" role="status">{status}</p>
		<ul aria-label={found ? 'Songs found' : 'Suggestions'} aria-busy={busy}>
			{#each shown as item (item.recordingId)}
				{@render row(item, here.has(item.recordingId), preview.current === item.recordingId)}
			{/each}
		</ul>
	</div>
</dialog>

{#snippet row(item: QueueItem, added: boolean, on: boolean)}
	<li>
		<span class="art"><Cover id={item.coverId} /></span>
		<span class="name"><span>{item.title}</span><small>{names(item.artists)}</small></span>
		{#if preview.possible}
			<IconButton label="{on ? 'Stop' : 'Preview'} {item.title}" icon={on ? 'stop' : 'play'} class="bare" onclick={() => preview.toggle(app.server!, item)} />
		{/if}
		<IconButton label={added ? `${item.title} is on the playlist` : `Add ${item.title}`} icon={added ? 'check' : 'add'} disabled={added} onclick={() => add(item)} />
	</li>
{/snippet}

<style>
	dialog {
		position: fixed;
		inset: 0 0 0 auto;
		width: 26rem;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: 0;
		border-width: 0 0 0 1px;
		border-radius: var(--radius) 0 0 var(--radius);
	}
	.content {
		min-height: 100%;
		padding: 1.5rem;
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}
	h2,
	h3 {
		margin: 0;
	}
	input {
		margin: 1rem 0;
		background: var(--well);
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin: 0.5rem 0;
	}
	.filters button {
		min-height: 40px;
		padding: 0 0.9rem;
		background: var(--fill-raised);
		color: var(--text);
		font-size: 0.9rem;
		font-weight: 500;
	}
	.filters .on {
		background: var(--accent-fill);
		color: var(--on-accent);
	}
	ul {
		list-style: none;
		margin: 0.5rem 0 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 60px;
	}
	.art {
		width: 44px;
		flex-shrink: 0;
		--cover-radius: 12px;
	}
	.name {
		flex: 1;
		min-width: 0;
	}
	.name > * {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	@media (width < 800px) {
		dialog {
			inset: auto 0 0;
			width: 100%;
			height: 85dvh;
			border-width: 1px 0 0;
			border-radius: var(--radius) var(--radius) 0 0;
		}
		.content {
			padding-bottom: calc(1.5rem + env(safe-area-inset-bottom));
		}
	}
</style>
