<script lang="ts">
	import { messageOf, unwrap } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { names } from '#lib/format.js';
	import { menu } from './menu.svelte.js';

	type Props = { kind: 'artist' | 'album'; id: string; name: string; onclose: () => void; ondone: () => void };
	let { kind, id, name, onclose, ondone }: Props = $props();

	let dialog = $state<HTMLDialogElement>();
	let text = $state('');
	let found = $state.raw<{ id: string; name: string; detail: string }[]>();
	let chosen = $state.raw<{ id: string; name: string; detail: string }>();
	let busy = $state(false);
	let error = $state('');
	$effect(() => dialog?.showModal());

	async function run(work: () => Promise<void>) {
		busy = true;
		error = '';
		try {
			await work();
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}

	const search = () =>
		run(async () => {
			const results = await unwrap(app.api.GET('/api/v1/search', { params: { query: { q: text } } }));
			found = (
				kind === 'artist'
					? results.artists.map((artist) => ({ id: artist.id, name: artist.name, detail: '' }))
					: results.releases.map((album) => ({ id: album.id, name: album.title, detail: names(album.artists) }))
			).filter((other) => other.id !== id);
		});

	const combine = () =>
		run(async () => {
			const options = { params: { path: { id } }, body: { from: [chosen!.id] } };
			if (kind === 'artist') await unwrap(app.api.POST('/api/v1/artists/{id}/merge', options));
			else await unwrap(app.api.POST('/api/v1/releases/{id}/merge', options));
			menu.say(`Combined with ${chosen!.name}`);
			ondone();
			onclose();
		});
</script>

<dialog bind:this={dialog} aria-labelledby="combine-title" {onclose}>
	{#if chosen}
		<h2 id="combine-title">Move everything to “{name}”?</h2>
		<p>
			{#if kind === 'artist'}
				All songs and albums of “{chosen.name}” will belong to “{name}”. Music added later under the old name will too.
			{:else}
				All songs of “{chosen.name}” move to “{name}”. Songs that are on both stay once.
			{/if}
			You can undo this for 30 days.
		</p>
		<p class="error" role="alert">{error}</p>
		<div class="row pair">
			<button disabled={busy} onclick={combine}>Combine</button>
			<button class="quiet" disabled={busy} onclick={() => (chosen = undefined)}>Back</button>
		</div>
	{:else}
		<h2 id="combine-title">Combine with “{name}”</h2>
		<form onsubmit={(e) => (e.preventDefault(), search())}>
			<div class="field">
				<label for="combine-search">Find the other {kind}</label>
				<input id="combine-search" type="search" bind:value={text} required />
			</div>
			<button disabled={busy}>Search</button>
		</form>
		<p class="error" role="alert">{error}</p>
		<p role="status">{found && !found.length ? 'Nothing found.' : ''}</p>
		{#each found ?? [] as other (other.id)}
			<button class="result" onclick={() => (chosen = other)}>{other.name}{#if other.detail}<small>{other.detail}</small>{/if}</button>
		{/each}
		<button class="quiet" onclick={onclose}>Cancel</button>
	{/if}
</dialog>

<style>
	input {
		background: var(--well);
	}
	form {
		margin-bottom: 1rem;
	}
	.result {
		display: grid;
		width: 100%;
		border-radius: 14px;
		background: none;
		color: var(--text);
		font-weight: 400;
		text-align: left;
	}
	.result:hover {
		background: var(--raised);
	}
</style>
