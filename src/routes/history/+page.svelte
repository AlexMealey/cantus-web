<script lang="ts">
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import { size } from '#lib/format.js';
	import { menu } from '#lib/ui/menu.svelte.js';

	type Change = Schemas['Change'];
	const changes = fetched(() => unwrap(app.api.GET('/api/v1/changes')));
	let busy = $state(false);
	let error = $state('');
	let forgetting = $state.raw<Change>();
	let dialog = $state<HTMLDialogElement>();

	const labels: Record<string, string> = {
		edit_album: 'Edited album',
		edit_song: 'Edited song',
		delete_album: 'Deleted album',
		delete_song: 'Deleted song',
		merge_albums: 'Combined albums into',
		edit_artist: 'Renamed artist',
		merge_artists: 'Combined artists into',
		merge_songs: 'Combined copies of',
		edit_lyrics: 'Changed lyrics of',
		replace_files: 'Put better files on',
		change_tags: 'Changed tags',
		edit_tag: 'Changed the tag',
		merge_tags: 'Combined tags into',
		delete_tag: 'Deleted the tag'
	};
	const searches: Record<string, string> = {
		find_tags: 'Added tags to songs without any',
		find_lyrics: 'Added lyrics to songs without any',
		fix_artists: 'Split joint artist names'
	};
	const describe = ({ kind, summary }: Change) =>
		searches[kind] ?? `${labels[kind] ?? 'Changed'} “${summary}”`;
	const date = (seconds: number) => new Date(seconds * 1000).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

	async function run(work: () => Promise<unknown>) {
		busy = true;
		error = '';
		try {
			await work();
			await changes.reload();
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}

	const undo = (change: Change) =>
		run(async () => {
			await unwrap(app.api.POST('/api/v1/changes/{id}/undo', { params: { path: { id: change.id } } }));
			menu.say('Undone');
		});

	const forget = () =>
		run(async () => {
			dialog?.close();
			await unwrap(app.api.DELETE('/api/v1/changes/{id}', { params: { path: { id: forgetting!.id } } }));
		});
	import IconButton from '#lib/ui/IconButton.svelte';
</script>

<main>
	<h1>History</h1>
	<p class="muted">Changes to the library can be undone for 30 days. Deleted music is kept until then.</p>
	<p class="error" role="alert">{error || changes.error}</p>
	{#if changes.data?.length === 0}<p>Nothing to undo.</p>{/if}
	<ul class="list">
		{#each changes.data ?? [] as change (change.id)}
			<li>
				<div>
					{describe(change)}
					<small>{change.username}, {date(change.created_at)}{change.kept_bytes ? ` · keeps ${size(change.kept_bytes)}` : ''}</small>
					{#if change.blockers}<small>Undo the newer changes to the same music first.</small>{/if}
				</div>
				<div class="row">
					<IconButton label="Undo: {describe(change)}" icon="undo" disabled={busy || change.blockers > 0} onclick={() => undo(change)} />
					{#if change.kept_bytes && (change.username === app.user?.username || app.can('delete_any'))}
						<IconButton label="Free space: {describe(change)}" icon="delete" disabled={busy} onclick={() => ((forgetting = change), dialog?.showModal())} />
					{/if}
				</div>
			</li>
		{/each}
	</ul>
	<dialog bind:this={dialog} aria-labelledby="forget-title">
		<h2 id="forget-title">Delete the music for good?</h2>
		<p>This frees {size(forgetting?.kept_bytes ?? 0)}. “{forgetting?.summary}” cannot be brought back afterwards.</p>
		<div class="row pair">
			<button class="danger" onclick={forget}>Delete for good</button>
			<button class="quiet" onclick={() => dialog?.close()}>Keep it</button>
		</div>
	</dialog>
</main>

<style>
	li .row {
		justify-content: end;
		flex-shrink: 0;
		max-width: 50%;
	}
</style>
