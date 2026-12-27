<script lang="ts">
	import { onDestroy } from 'svelte';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { listen } from '#lib/duplicates/fingerprint.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import { count } from '#lib/format.js';
	import { media } from '#lib/media.svelte.js';
	import { menu } from '#lib/ui/menu.svelte.js';
	import DuplicatePair from '#lib/ui/DuplicatePair.svelte';

	const found = fetched(() => unwrap(app.api.GET('/api/v1/duplicates')));
	let busy = $state(false);
	let error = $state('');
	let checking = $state('');
	let stop = false;
	onDestroy(() => (stop = true));

	async function run(work: () => Promise<unknown>) {
		busy = true;
		error = '';
		try {
			await work();
			await found.reload();
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}

	const keep = (song: Schemas['Song'], other: Schemas['Song'], both = false) =>
		run(async () => {
			const params = { path: { id: song.recording_id } };
			await unwrap(app.api.POST('/api/v1/recordings/{id}/merge', { params, body: { from: other.recording_id, keep_small: both } }));
			menu.say('Combined. You can undo this in the history.');
		});

	const dismiss = (pair: Schemas['DuplicatePair']) =>
		run(() => {
			const body = { first: pair.first.recording_id, second: pair.second.recording_id };
			return unwrap(app.api.POST('/api/v1/duplicates/dismiss', { body }));
		});

	const check = () =>
		run(async () => {
			stop = false;
			const [server, api, songs] = [app.server!, app.api, found.data!.unchecked];
			try {
				for (const [index, song] of songs.entries()) {
					if (stop) break;
					checking = `Listening to song ${index + 1} of ${songs.length}…`;
					await media.prepare(server);
					const data = await listen(async () => {
						const reply = await fetch(media.url('audio', song.audio_file_id));
						if (!reply.ok) throw new Error(`“${song.title}” could not be loaded.`);
						return reply.blob();
					}, song.duration_ms / 1000);
					const params = { path: { id: song.audio_file_id } };
					await unwrap(api.PUT('/api/v1/audio/{id}/fingerprint', { params, body: { data } }));
				}
			} finally {
				checking = '';
			}
		});
	import Icon from '#lib/ui/Icon.svelte';
</script>

<main>
	<h1>Duplicates</h1>
	{#if !app.can('merge')}
		<p>You do not have permission to combine songs.</p>
	{:else}
		<p class="muted">These songs sound the same but are different files. Identical files are combined without asking.</p>
		<p class="error" role="alert">{error || found.error}</p>
		{#if found.data}
			{#if found.data.unchecked.length}
				<section class="card">
					<p>{count(found.data.unchecked.length, 'song')} {found.data.unchecked.length === 1 ? 'has' : 'have'} not been compared yet. This device can do that. It loads each song once, so use Wi-Fi.</p>
					<p role="status">{checking}</p>
					{#if checking}<button class="quiet" onclick={() => (stop = true)}><Icon name="stop" size={20} />Stop</button>
					{:else}<button disabled={busy} onclick={check}><Icon name="refresh" size={20} />Compare now</button>{/if}
				</section>
			{/if}
			{#each found.data.pairs as pair (pair.first.recording_id + pair.second.recording_id)}
				<DuplicatePair {pair} {busy} canShrink={found.data.can_shrink} onkeep={keep} ondismiss={() => dismiss(pair)} />
			{:else}
				<p>There is nothing to decide.</p>
			{/each}
		{/if}
	{/if}
</main>

<style>
	section {
		margin-top: 1rem;
	}
</style>
