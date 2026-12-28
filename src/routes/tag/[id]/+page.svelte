<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { messageOf, unwrap } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import { count } from '#lib/format.js';
	import { fromSongs } from '#lib/player/items.js';
	import { player } from '#lib/player/player.svelte.js';
	import { library } from '#lib/library.svelte.js';
	import { kindNames, type NewTag } from '#lib/tags.js';
	import AlbumGrid from '#lib/ui/AlbumGrid.svelte';
	import Combine from '#lib/ui/Combine.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import IconButton from '#lib/ui/IconButton.svelte';
	import { menu } from '#lib/ui/menu.svelte.js';
	import SongList from '#lib/ui/SongList.svelte';

	const id = $derived(page.params.id!);
	const details = fetched(() => unwrap(app.api.GET('/api/v1/tags/{id}', { params: { path: { id } } })));
	const tag = $derived(details.data?.tag);
	const releases = $derived(details.data?.releases ?? []);
	const songs = $derived(fromSongs(details.data?.songs ?? []));
	let combining = $state(false);
	let dialog = $state<HTMLDialogElement>();
	let name = $state('');
	let kind = $state<NewTag['kind']>('genre');
	let busy = $state(false);
	let error = $state('');

	function startEdit() {
		({ name, kind } = tag!);
		error = '';
		dialog?.showModal();
	}

	async function save() {
		busy = true;
		error = '';
		try {
			const saved = await unwrap(app.api.PATCH('/api/v1/tags/{id}', { params: { path: { id } }, body: { name, kind } }));
			dialog?.close();
			menu.say('Tag saved');
			if (saved.id !== id) await leave(`/tag/${saved.id}`);
			library.changed();
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}

	/** Songs no longer have this tag, so its page is gone. */
	const leave = (to: string) => goto(to, { replace: true });

	const remove = () =>
		menu.ask({
			title: `Delete the tag “${tag!.name}”?`,
			text: `${count(tag!.song_count, 'song')} will lose it. The songs themselves stay. You can undo this for 30 days.`,
			yes: 'Delete tag',
			no: 'Keep it',
			run: async () => {
				await unwrap(app.api.DELETE('/api/v1/tags/{id}', { params: { path: { id } } }));
				menu.say('Tag deleted. You can undo this in the history.');
				await leave('/');
				library.changed();
			}
		});
</script>

<main class="wide">
	<p class="error" role="alert">{details.error}</p>
	{#if tag}
		<h1>{tag.name}</h1>
		<p class="muted">{tag.kind === 'other' ? 'Tag' : kindNames[tag.kind]} · {count(tag.song_count, 'song')}</p>
		<div class="row actions">
			<button onclick={() => player.play(app.server!, songs)}><Icon name="play" size={18} />Play</button>
			{#if app.can('upload') || app.can('edit_any')}<IconButton label="Change tags" icon="tag" words href="/tags?with={tag.id}" />{/if}
			{#if app.can('edit_any')}
				<IconButton label="Edit" icon="edit" onclick={startEdit} />
				<IconButton label="Combine" icon="combine" onclick={() => (combining = true)} />
				<IconButton label="Delete" icon="delete" onclick={remove} />
			{/if}
		</div>
		<dialog bind:this={dialog} aria-labelledby="edit-title">
			<h2 id="edit-title">Edit tag</h2>
			<form onsubmit={(e) => (e.preventDefault(), save())}>
				<div class="field"><label for="tag-name">Name</label><input id="tag-name" bind:value={name} required maxlength="60" /></div>
				<div class="field">
					<label for="tag-kind">Kind</label>
					<select id="tag-kind" bind:value={kind}>
						{#each Object.entries(kindNames) as [value, label] (value)}<option {value}>{label}</option>{/each}
					</select>
				</div>
				<p class="error" role="alert">{error}</p>
				<div class="row pair"><button disabled={busy}>Save</button><button type="button" class="quiet" onclick={() => dialog?.close()}>Cancel</button></div>
			</form>
		</dialog>
		{#if combining}
			<Combine kind="tag" {id} name={tag.name} onclose={() => (combining = false)} ondone={(other) => void leave(`/tag/${other.id}`).then(() => library.changed())} />
		{/if}
		{#if releases.length}
			<h2>Albums</h2>
			<AlbumGrid {releases} />
		{/if}
		<h2>Songs</h2>
		<SongList items={songs} onplay={(index) => player.play(app.server!, songs, index)} />
		{#if tag.song_count > songs.length}<p class="muted">Only the first {songs.length} are shown.</p>{/if}
	{/if}
</main>

<style>
	.actions {
		margin-bottom: 2rem;
	}
	dialog :is(input, select) {
		background-color: var(--well);
	}
	dialog p {
		margin: 0;
	}
</style>
