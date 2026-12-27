<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import type { QueueItem } from '#lib/player/items.js';
	import { party } from '#lib/party/party.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import { downloads } from '#lib/offline/downloads.svelte.js';
	import Icon, { type IconName } from './Icon.svelte';
	import { menu } from './menu.svelte.js';
	import { playingView } from './playingView.svelte.js';

	let dialog = $state<HTMLDialogElement>();
	let question = $state<HTMLDialogElement>();
	let playlists = $state.raw<Schemas['Playlist'][]>();
	let choosing = $state(false);
	let name = $state('');
	let busy = $state(false);
	let error = $state('');
	let size = $state({ width: 0, height: 0 });
	let room = $state({ width: 0, height: 0 });

	const target = $derived(menu.target);
	const song = $derived(target?.song);
	/** Next to the pointer, but never outside the window */
	const place = $derived.by(() => {
		if (!menu.place) return;
		const fit = (at: number, own: number, all: number) => Math.max(8, Math.min(at, all - own - 8));
		return { x: fit(menu.place.x, size.width, room.width), y: fit(menu.place.y, size.height, room.height) };
	});

	$effect(() => {
		if (!menu.target) return dialog?.close();
		choosing = false;
		name = error = '';
		dialog?.showModal();
	});
	$effect(() => {
		if (menu.question) question?.showModal();
		else question?.close();
	});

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

	/** Closes the menu once it is done, and shows what went wrong otherwise. */
	const act = (work: () => unknown) =>
		run(async () => {
			const mine = target;
			await work();
			if (menu.target === mine) menu.close();
		});

	/** For what must not wait, such as going to another page. Closing empties the menu, so the work comes first. */
	function leave(work: () => unknown) {
		work();
		menu.close();
	}

	const songs = async (): Promise<QueueItem[]> => (Array.isArray(target!.songs) ? target!.songs : target!.songs());

	const enqueue = (where: 'next' | 'end') =>
		act(async () => {
			const items = await songs();
			if (items.length && player.enqueue(app.server!, items, where)) menu.say(where === 'next' ? 'Playing next' : 'Added to the queue');
		});

	const saved = $derived(target?.download && downloads.find(target.download.kind, target.download.id));
	const canDownload = $derived(
		target?.download && !saved && downloads.supported && app.can('download_offline') && !(song && downloads.has(song.audioId))
	);
	const download = () =>
		act(async () => {
			const { title } = target!;
			await downloads.add(await target!.download!.load());
			menu.say(`Downloading ${title}`);
		});

	/** Plays it unless it is playing already, because that is where lyrics are. */
	function showLyrics(song: QueueItem) {
		if (player.current?.recordingId !== song.recordingId) void player.play(app.server!, [song], 0);
		playingView.now = 'lyrics';
		if (page.route.id !== '/playing') return goto('/playing');
	}

	const choose = () =>
		run(async () => {
			choosing = true;
			playlists = undefined;
			playlists = (await unwrap(app.api.GET('/api/v1/playlists'))).filter(({ access }) => access !== 'view');
		});

	const add = (playlist: { id: string; name: string }) =>
		run(async () => {
			const body = { recording_ids: (await songs()).map((item) => item.recordingId) };
			const { added } = await unwrap(
				app.api.POST('/api/v1/playlists/{id}/songs', { params: { path: { id: playlist.id } }, body })
			);
			menu.say(added ? `Added to ${playlist.name}` : `Already on ${playlist.name}`);
			menu.close();
		});

	const create = () =>
		run(async () => add(await unwrap(app.api.POST('/api/v1/playlists', { body: { name } }))));

	function keys(event: KeyboardEvent & { currentTarget: HTMLElement }) {
		const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
		if (!step || (event.target as Element).matches('input')) return;
		event.preventDefault();
		const items = [...event.currentTarget.querySelectorAll<HTMLElement>('.item:not(:disabled)')];
		const now = items.indexOf(document.activeElement as HTMLElement);
		items[(now + step + items.length) % items.length]?.focus();
	}

	const answer = () =>
		run(async () => {
			await menu.question!.run();
			menu.question = undefined;
		});
</script>

<svelte:window bind:innerWidth={room.width} bind:innerHeight={room.height} />

{#snippet item(label: string, icon: IconName, onclick: () => unknown)}
	<button class="item" disabled={busy} {onclick}><Icon name={icon} size={20} /><span>{label}</span></button>
{/snippet}

<dialog class={['sheet', place && 'placed']} style:left={place && `${place.x}px`} style:top={place && `${place.y}px`}
	bind:this={dialog} aria-labelledby="menu-title" onclose={() => menu.close()}
	onclick={(e) => e.target === dialog && menu.close()}
	oncontextmenu={(e) => e.target === dialog && (e.preventDefault(), menu.close())}>
	<!-- svelte-ignore a11y_no_static_element_interactions (moves between the buttons inside) -->
	<div class="content" onkeydown={keys} bind:offsetWidth={size.width} bind:offsetHeight={size.height}>
		<h2 id="menu-title">{choosing ? 'Add to playlist' : target?.title}</h2>
		<p class="error" role="alert">{menu.question ? '' : error}</p>
		{#if choosing}
			{#each playlists ?? [] as playlist (playlist.id)}
				<button class="item" disabled={busy} onclick={() => add(playlist)}>
					<Icon name="playlist" size={20} />
					<span>{playlist.name}{#if playlist.access === 'edit'}<small>by {playlist.owner.username}</small>{/if}</span>
				</button>
			{/each}
			<form onsubmit={(e) => (e.preventDefault(), create())}>
				<input aria-label="New playlist name" placeholder="New playlist" bind:value={name} required maxlength="300" />
				<button disabled={busy}>Create</button>
			</form>
		{:else if target}
			{#if player.canChoose && !song}{@render item('Play', 'play', () => act(async () => player.play(app.server!, await songs())))}{/if}
			{#if player.canControl}{@render item('Play next', 'playNext', () => enqueue('next'))}{/if}
			{#if player.canAdd}{@render item('Add to queue', 'queue', () => enqueue('end'))}{/if}
			{@render item('Add to playlist…', 'playlist', choose)}
			{#if saved}
				{@render item('Remove download', 'downloaded', () => act(() => downloads.remove(saved)))}
			{:else if canDownload}
				{@render item('Download', 'download', download)}
			{/if}
			{#if song && (!party.id || player.current?.recordingId === song.recordingId)}
				{@render item('Lyrics', 'lyrics', () => leave(() => showLyrics(song)))}
			{/if}
			{#each target.actions ?? [] as action (action.label)}
				{@render item(action.label, action.icon, () => leave(action.run))}
			{/each}
		{/if}
		<button class="quiet close" onclick={() => menu.close()}>Close</button>
	</div>
</dialog>

<dialog bind:this={question} aria-labelledby="question-title" onclose={() => (menu.question = undefined)}>
	{#if menu.question}
		<h2 id="question-title">{menu.question.title}</h2>
		<p>{menu.question.text}</p>
		<p class="error" role="alert">{error}</p>
		<div class="row pair">
			<button class="danger" disabled={busy} onclick={answer}>{menu.question.yes}</button>
			<button class="quiet" disabled={busy} onclick={() => (menu.question = undefined)}>{menu.question.no}</button>
		</div>
	{/if}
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
		display: flex;
		align-items: center;
		justify-content: start;
		gap: 0.85rem;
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
	.item span {
		min-width: 0;
	}
	.item small {
		display: block;
	}
	form {
		display: flex;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}
	form input {
		min-width: 0;
		background: var(--well);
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
	@media (width >= 800px) {
		.placed {
			position: fixed;
			margin: 0;
			width: 17rem;
			max-width: calc(100vw - 1rem);
			border-radius: 20px;
			box-shadow: 0 12px 40px #000000b3;
		}
		.placed::backdrop {
			background: none;
		}
		.placed .content {
			padding: 0.5rem;
			max-height: calc(100vh - 1rem);
		}
		.placed h2 {
			margin: 0.35rem 0.75rem;
			color: var(--muted);
			font-size: 0.9rem;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.placed .close {
			display: none;
		}
		.placed .item {
			min-height: 42px;
		}
		.placed form {
			margin: 0.5rem;
		}
	}
	@media (width < 800px) {
		.sheet {
			inset: auto 0 0 !important;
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
