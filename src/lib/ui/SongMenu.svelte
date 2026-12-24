<script lang="ts">
	import { goto } from '$app/navigation';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import type { QueueItem } from '#lib/player/items.js';
	import { party } from '#lib/party/party.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import { downloads } from '#lib/offline/downloads.svelte.js';
	import { menu } from './menu.svelte.js';

	let dialog = $state<HTMLDialogElement>();
	let playlists = $state.raw<Schemas['Playlist'][]>();
	let choosing = $state(false);
	let name = $state('');
	let busy = $state(false);
	let error = $state('');

	const song = $derived(menu.items.length === 1 ? menu.items[0] : undefined);

	$effect(() => {
		if (!menu.items.length) return dialog?.close();
		choosing = false;
		name = error = '';
		dialog?.showModal();
	});

	function act(run: () => unknown) {
		// Closing empties the menu, so the work is done first.
		run();
		menu.close();
	}

	function enqueue(where: 'next' | 'end') {
		if (player.enqueue(app.server!, menu.items, where)) menu.say(where === 'next' ? 'Playing next' : 'Added to the queue');
	}

	const saved = $derived(song && downloads.find('song', song.recordingId));

	function download({ recordingId, title, artists, audio, album, albumId, coverId }: QueueItem) {
		const details = { recording_id: recordingId, title, artists, audio, album: { id: albumId, title: album, cover_id: coverId } };
		void downloads.add({ kind: 'song', details }).then(
			() => menu.say(`Downloading ${title}`),
			(e) => menu.say(messageOf(e))
		);
	}

	/** Plays it unless it is playing already, because that is where lyrics are. */
	function showLyrics(song: QueueItem) {
		if (player.current?.recordingId !== song.recordingId) void player.play(app.server!, [song], 0);
		return goto('/playing?lyrics');
	}

	async function run(work: () => Promise<unknown>) {
		busy = true;
		error = '';
		try {
			await work();
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}

	const choose = () =>
		run(async () => {
			choosing = true;
			playlists = undefined;
			playlists = (await unwrap(app.api.GET('/api/v1/playlists'))).filter(({ access }) => access !== 'view');
		});

	const add = (playlist: { id: string; name: string }) =>
		run(async () => {
			const body = { recording_ids: menu.items.map((item) => item.recordingId) };
			const { added } = await unwrap(
				app.api.POST('/api/v1/playlists/{id}/songs', { params: { path: { id: playlist.id } }, body })
			);
			menu.say(added ? `Added to ${playlist.name}` : `Already on ${playlist.name}`);
			menu.close();
		});

	const create = () =>
		run(async () => add(await unwrap(app.api.POST('/api/v1/playlists', { body: { name } }))));
</script>

<dialog class="sheet" bind:this={dialog} aria-labelledby="menu-title" onclose={() => menu.close()}
	onclick={(e) => e.target === dialog && menu.close()}>
	<div class="content">
		<h2 id="menu-title">{choosing ? 'Add to playlist' : menu.title}</h2>
		<p class="error" role="alert">{error}</p>
		{#if choosing}
			{#each playlists ?? [] as playlist (playlist.id)}
				<button class="item" disabled={busy} onclick={() => add(playlist)}>
					{playlist.name}
					{#if playlist.access === 'edit'}<small>by {playlist.owner.username}</small>{/if}
				</button>
			{/each}
			<form onsubmit={(e) => (e.preventDefault(), create())}>
				<input aria-label="New playlist name" placeholder="New playlist" bind:value={name} required maxlength="300" />
				<button disabled={busy}>Create</button>
			</form>
		{:else}
			{#if player.canControl}
				<button class="item" onclick={() => act(() => enqueue('next'))}>Play next</button>
				<button class="item" onclick={() => act(() => enqueue('end'))}>Add to queue</button>
			{/if}
			<button class="item" onclick={choose}>Add to playlist…</button>
			{#if song}
				{#if saved}
					<button class="item" onclick={() => act(() => downloads.remove(saved))}>Remove download</button>
				{:else if downloads.supported && app.can('download_offline') && !downloads.has(song.audioId)}
					<button class="item" onclick={() => act(() => download(song))}>Download</button>
				{/if}
				{#if !party.id || player.current?.recordingId === song.recordingId}
					<button class="item" onclick={() => act(() => showLyrics(song))}>Lyrics</button>
				{/if}
				<button class="item" onclick={() => act(() => goto(`/album/${song.albumId}`))}>Go to album</button>
				{#each song.artists as artist (artist.id)}
					<button class="item" onclick={() => act(() => goto(`/artist/${artist.id}`))}>Go to {artist.name}</button>
				{/each}
			{/if}
			{#each menu.actions as action (action.label)}
				<button class="item" onclick={() => act(action.run)}>{action.label}</button>
			{/each}
		{/if}
		<button class="quiet close" onclick={() => menu.close()}>Close</button>
	</div>
</dialog>

<p class="notice" role="status">{menu.notice}</p>

<style>
	.sheet {
		padding: 0;
	}
	.content {
		display: grid;
		padding: 1.5rem;
		max-height: 80vh;
		overflow-y: auto;
	}
	h2 {
		margin-bottom: 0.5rem;
		font-size: 1.25rem;
		overflow-wrap: anywhere;
	}
	.item {
		width: 100%;
		padding-inline: 0.75rem;
		background: none;
		border-radius: 14px;
		color: var(--text);
		font-weight: 400;
		text-align: left;
		overflow-wrap: anywhere;
	}
	.item:hover {
		background: var(--raised);
	}
	form {
		display: flex;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}
	form input {
		min-width: 0;
		background: var(--bg);
	}
	form button {
		flex-shrink: 0;
	}
	.close {
		margin-top: 0.75rem;
	}
	.notice {
		position: fixed;
		z-index: 2;
		inset: 1rem 1rem auto;
		width: fit-content;
		max-width: calc(100% - 2rem);
		margin: 0 auto;
		padding: 0.65rem 1.25rem;
		border-radius: var(--radius);
		background: var(--text);
		color: var(--bg);
		overflow-wrap: anywhere;
	}
	@media (width < 800px) {
		.sheet {
			margin: auto 0 0;
			width: 100%;
			max-width: none;
			border-radius: var(--radius) var(--radius) 0 0;
		}
		.content {
			padding-bottom: calc(1.5rem + env(safe-area-inset-bottom));
		}
	}
</style>
