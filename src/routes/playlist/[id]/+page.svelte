<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import { count, length } from '#lib/format.js';
	import { getPlaylist } from '#lib/offline/library.js';
	import { fromSongs } from '#lib/player/items.js';
	import { player } from '#lib/player/player.svelte.js';
	import { moved } from '#lib/player/queue.js';
	import { LIME } from '#lib/theme/theme.svelte.js';
	import { menu } from '#lib/ui/menu.svelte.js';
	import AddMore from '#lib/ui/AddMore.svelte';
	import DownloadButton from '#lib/ui/DownloadButton.svelte';
	import PlaylistCover from '#lib/ui/PlaylistCover.svelte';
	import { requested } from '#lib/ui/requested.svelte.js';
	import { playlistTarget } from '#lib/ui/targets.js';
	import SongList from '#lib/ui/SongList.svelte';

	const id = $derived(page.params.id!);
	const path = $derived({ id });
	const details = fetched(() => getPlaylist(path.id));
	const playlist = $derived(details.data?.playlist);
	const owner = $derived(playlist?.access === 'owner');
	const songs = $derived(fromSongs(details.data?.songs ?? []).map((song) => ({ ...song, accent: playlist?.accent })));

	let editing = $state<HTMLDialogElement>();
	let sharing = $state<HTMLDialogElement>();
	let deleting = $state<HTMLDialogElement>();
	let form = $state({ name: '', description: '', coloured: false, accent: LIME });
	let people = $state.raw<Schemas['Person'][]>([]);
	let adding = $state(false);
	let busy = $state(false);
	let error = $state('');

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

	function edit() {
		const { name, description, accent } = playlist!;
		form = { name, description, coloured: !!accent, accent: accent ?? LIME };
		error = '';
		editing?.showModal();
	}

	const save = () =>
		run(async () => {
			const { name, description, coloured, accent } = form;
			const body = { name, description, accent: coloured ? accent : '' };
			await unwrap(app.api.PATCH('/api/v1/playlists/{id}', { params: { path }, body }));
			editing?.close();
			await details.reload();
		});

	const share = () =>
		run(async () => {
			sharing?.showModal();
			people = await unwrap(app.api.GET('/api/v1/people'));
		});

	const setAccess = (user_id: string, access: string) =>
		run(async () => {
			const params = { path: { ...path, user_id } };
			const route = '/api/v1/playlists/{id}/shares/{user_id}';
			if (access === 'none') await unwrap(app.api.DELETE(route, { params }));
			else await unwrap(app.api.PUT(route, { params, body: { can_edit: access === 'edit' } }));
		}).then(details.reload);

	const accessOf = (id: string) => {
		const found = playlist?.shares.find(({ user }) => user.id === id);
		return found ? (found.can_edit ? 'edit' : 'view') : 'none';
	};

	const leave = () =>
		run(async () => {
			const params = { path: { ...path, user_id: app.user!.id } };
			await unwrap(app.api.DELETE('/api/v1/playlists/{id}/shares/{user_id}', { params }));
			await goto('/playlists');
		});

	const destroy = () =>
		run(async () => {
			await unwrap(app.api.DELETE('/api/v1/playlists/{id}', { params: { path } }));
			await goto('/playlists');
		});

	/** Shows the change at once; the server's version follows, also if it refused. */
	function change(songs: Schemas['Song'][], send: () => Promise<unknown>) {
		details.data = { ...details.data!, songs };
		void run(send).then(details.reload);
	}

	function move(from: number, to: number) {
		const songs = moved(details.data!.songs, from, to);
		const params = { path: { ...path, recording_id: songs[to].recording_id } };
		const body = { after: songs[to - 1]?.recording_id ?? null };
		change(songs, () => unwrap(app.api.PUT('/api/v1/playlists/{id}/songs/{recording_id}/position', { params, body })));
	}

	function remove(index: number) {
		const { recording_id } = details.data!.songs[index];
		const params = { path: { ...path, recording_id } };
		change(
			details.data!.songs.filter((song) => song.recording_id !== recording_id),
			() => unwrap(app.api.DELETE('/api/v1/playlists/{id}/songs/{recording_id}', { params }))
		);
	}

	requested(() => !!playlist, { share, edit, leave, delete: () => deleting?.showModal() });
	import Icon from '#lib/ui/Icon.svelte';
	import IconButton from '#lib/ui/IconButton.svelte';
</script>

<!-- Others may have changed a shared playlist meanwhile. -->
<svelte:document onvisibilitychange={() => !document.hidden && !busy && details.reload()} />

<main class="wide">
	<p class="error" role="alert">{error || details.error}</p>
	{#if playlist}
		<div class="head">
			<div class="art"><PlaylistCover ids={playlist.cover_ids} /></div>
			<div>
				<h1>{playlist.name}</h1>
				{#if playlist.description}<p class="description">{playlist.description}</p>{/if}
				<p class="muted">
					By {owner ? 'you' : playlist.owner.username} · {count(playlist.track_count, 'song')} · {length(playlist.duration_ms / 1000)}
				</p>
				{#if playlist.shares.length}
					<p class="muted">Shared with {playlist.shares.map(({ user }) => user.username).join(', ')}</p>
				{/if}
				<div class="row actions">
					{#if songs.length}
						<button onclick={() => player.play(app.server!, songs)}><Icon name="play" size={18} />Play</button>
						<DownloadButton content={{ kind: 'playlist', details: details.data! }} />
					{/if}
					{#if playlist.access !== 'view'}<IconButton label="Add more" icon="add" words onclick={() => (adding = true)} />{/if}
					{#if owner}
						<IconButton label="Share" icon="share" class="quiet roomy" onclick={share} />
						<IconButton label="Edit" icon="edit" class="quiet roomy" onclick={edit} />
						<IconButton label="Delete" icon="delete" class="quiet roomy" onclick={() => deleting?.showModal()} />
					{:else}
						<IconButton label="Leave" icon="leave" class="quiet roomy" disabled={busy} onclick={leave} />
					{/if}
					<IconButton label="More" icon="more" onclick={(e) => menu.openAt(playlistTarget(playlist), e)} />
				</div>
			</div>
		</div>
		{#if songs.length}
			<SongList
				items={songs}
				onplay={(index) => player.play(app.server!, songs, index)}
				onmove={playlist.access === 'view' ? undefined : move}
				onremove={playlist.access === 'view' ? undefined : remove}
				removeLabel="Remove from this playlist"
			/>
		{:else}
			<p class="muted">Nothing here yet.</p>
		{/if}
	{/if}
</main>

{#if adding && details.data}<AddMore playlist={details.data} onadd={details.reload} onclose={() => (adding = false)} />{/if}

<dialog bind:this={editing} aria-labelledby="edit-title">
	<h2 id="edit-title">Edit playlist</h2>
	<form onsubmit={(e) => (e.preventDefault(), save())}>
		<div class="field"><label for="name">Name</label><input id="name" bind:value={form.name} required maxlength="300" /></div>
		<div class="field"><label for="description">Description</label><input id="description" bind:value={form.description} maxlength="1000" /></div>
		<label class="check"><input type="checkbox" bind:checked={form.coloured} /> Give it a colour</label>
		{#if form.coloured}
			<div class="field">
				<label for="accent">Colour</label>
				<input id="accent" type="color" bind:value={form.accent} />
				<small>Used while it plays, for people who chose playlist colours in Settings.</small>
			</div>
		{/if}
		<p class="error">{error}</p>
		<div class="row">
			<button disabled={busy}>Save</button>
			<button type="button" class="quiet" onclick={() => editing?.close()}>Cancel</button>
		</div>
	</form>
</dialog>

<dialog bind:this={sharing} aria-labelledby="share-title">
	<h2 id="share-title">Share playlist</h2>
	<p class="error">{error}</p>
	{#each people as person (person.id)}
		<div class="person">
			<label for="share-{person.id}">{person.username}</label>
			<select id="share-{person.id}" disabled={busy} value={accessOf(person.id)}
				onchange={(e) => setAccess(person.id, e.currentTarget.value)}>
				<option value="none">Not shared</option>
				<option value="view">Can listen</option>
				<option value="edit">Can edit songs</option>
			</select>
		</div>
	{:else}
		{#if !busy}<p class="muted">Nobody else has an account on this server yet.</p>{/if}
	{/each}
	<button class="quiet" onclick={() => sharing?.close()}>Done</button>
</dialog>

<dialog bind:this={deleting} aria-labelledby="delete-title">
	<h2 id="delete-title">Delete “{playlist?.name}”?</h2>
	<p>It disappears for everyone it is shared with. The songs stay in the library.</p>
	<div class="row">
		<button class="danger" disabled={busy} onclick={destroy}>Delete playlist</button>
		<button class="quiet" onclick={() => deleting?.close()}>Keep it</button>
	</div>
</dialog>

<style>
	.description {
		white-space: pre-line;
	}
	.person {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 0.75rem;
		overflow-wrap: anywhere;
	}
	select {
		flex-shrink: 0;
	}
	dialog input,
	select {
		background-color: var(--bg);
	}
	[type='color'] {
		width: 5rem;
		padding: 0.35rem;
	}
</style>
