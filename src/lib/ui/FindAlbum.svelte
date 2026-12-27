<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { AlbumForm } from '#lib/albums/form.svelte.js';
	import { ApiError, messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { count, kinds } from '#lib/format.js';
	import { parseCredits } from '#lib/upload/credits.js';

	/** Closes with a message if the form was filled in. */
	let { album, onclose }: { album: AlbumForm; onclose: (message?: string) => void } = $props();

	let dialog = $state<HTMLDialogElement>();
	let title = $state(untrack(() => album.title));
	let artist = $state(untrack(() => parseCredits(album.artists).artists[0] ?? ''));
	let withCover = $state(untrack(() => !album.coverUrl));
	let found = $state.raw<Schemas['FoundRelease'][]>();
	let busy = $state('');
	let error = $state('');

	onMount(() => {
		dialog?.showModal();
		if (title) void search();
	});

	async function run(what: string, work: () => Promise<void>) {
		busy = what;
		error = '';
		try {
			await work();
		} catch (e) {
			error = messageOf(e);
		}
		busy = '';
	}

	const search = () =>
		run('Searching…', async () => {
			found = undefined;
			const query = { title, artist, tracks: album.tracks.length };
			found = await unwrap(app.api.GET('/api/v1/lookup/releases', { params: { query } }));
		});

	const use = (id: string) =>
		run('Loading…', async () => {
			const params = { path: { id } };
			const details = await unwrap(app.api.GET('/api/v1/lookup/releases/{id}', { params }));
			let cover: string | undefined;
			let trouble = '';
			if (withCover) {
				busy = 'Loading the cover…';
				try {
					cover = (await unwrap(app.api.POST('/api/v1/lookup/releases/{id}/cover', { params: { ...params, query: { group: details.group_id ?? undefined } } }))).id;
				} catch (e) {
					trouble = e instanceof ApiError && e.code === 'not_found' ? ' There is no cover for it.' : ` No cover: ${messageOf(e)}`;
				}
			}
			if (!dialog?.open) return; // Cancelled meanwhile.
			const unknown = album.fill(details);
			if (cover) album.useStoredCover(cover);
			const rest = unknown ? ` ${count(unknown, 'song')} did not match and stayed as before.` : '';
			onclose(`Filled in from MusicBrainz. Check it before saving.${rest}${trouble}`);
		});

	const describe = (release: Schemas['FoundRelease']) =>
		[kinds[release.kind], release.date, release.country, release.format, count(release.track_count, 'song')].filter(Boolean).join(' · ');
</script>

<dialog bind:this={dialog} aria-labelledby="find-title" onclose={() => onclose()}>
	<h2 id="find-title">Find on MusicBrainz</h2>
	<!-- Inside another form, so no form element here. -->
	<div class="search">
		<input aria-label="Album title to find" placeholder="Album" bind:value={title}
			onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), search())} />
		<input aria-label="Artist to find" placeholder="Artist" bind:value={artist}
			onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), search())} />
		<button type="button" disabled={!!busy || !(title.trim() || artist.trim())} onclick={search}>Search</button>
	</div>
	<label class="check"><input type="checkbox" bind:checked={withCover} /> Also use its cover</label>
	<p class="error" role="alert">{error}</p>
	<p role="status">{busy || (found && !found.length ? 'Nothing found.' : '')}</p>
	<ul>
		{#each found ?? [] as release (release.id)}
			<li>
				<button type="button" class="result" disabled={!!busy} onclick={() => use(release.id)}>
					<strong>{release.title}</strong>
					<span>{release.artists.join(', ')}</span>
					<small>{describe(release)}</small>
				</button>
			</li>
		{/each}
	</ul>
	<button type="button" class="quiet" onclick={() => onclose()}>Cancel</button>
</dialog>

<style>
	dialog {
		width: 34rem;
		max-width: calc(100% - 2rem);
	}
	.search {
		display: grid;
		gap: 0.75rem;
		margin-bottom: 0.5rem;
	}
	input {
		background: var(--well);
	}
	ul {
		list-style: none;
		margin: 0.5rem 0 1rem;
		padding: 0;
		max-height: 40vh;
		overflow-y: auto;
	}
	.result {
		display: grid;
		width: 100%;
		padding: 0.6rem 0.9rem;
		border-radius: 14px;
		background: none;
		color: var(--text);
		font-weight: 400;
		text-align: left;
	}
	.result strong {
		font-weight: 600;
	}
	.result:hover {
		background: var(--raised);
	}
</style>
