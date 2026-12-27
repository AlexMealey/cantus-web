<script lang="ts">
	import { onMount } from 'svelte';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { count } from '#lib/format.js';
	import { library } from '#lib/library.svelte.js';
	import Icon from './Icon.svelte';

	let hasKey = $state(false);
	let key = $state('');
	let search = $state.raw<Schemas['TagSearch']>();
	let busy = $state(false);
	let error = $state('');
	let status = $state('');
	let timer: ReturnType<typeof setTimeout>;

	onMount(() => {
		// The page around this says it when the server cannot be reached.
		void unwrap(app.api.GET('/api/v1/settings/lastfm')).then(({ enabled }) => (hasKey = enabled), () => {});
		void watch();
		return () => clearTimeout(timer);
	});

	async function run(work: () => Promise<unknown>) {
		busy = true;
		error = status = '';
		try {
			await work();
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}

	/** Follows the search while this page is open. It continues without it. */
	async function watch() {
		clearTimeout(timer);
		const running = search?.running;
		search = await unwrap(app.api.GET('/api/v1/tag-search')).catch(() => search);
		if (running && !search?.running) library.changed();
		if (search?.running) timer = setTimeout(watch, 2000);
	}

	const saveKey = (value: string) =>
		run(async () => {
			hasKey = (await unwrap(app.api.PUT('/api/v1/settings/lastfm', { body: { key: value } }))).enabled;
			key = '';
			status = hasKey ? 'Last.fm is on.' : 'Last.fm is off.';
		});

	const start = () =>
		run(async () => {
			search = await unwrap(app.api.POST('/api/v1/tag-search'));
			await watch();
		});

	const stop = () => run(async () => void (await unwrap(app.api.DELETE('/api/v1/tag-search'))));
</script>

<p class="error" role="alert">{error}</p>
<p role="status">{status}</p>
<form onsubmit={(e) => (e.preventDefault(), saveKey(key))}>
	<div class="field">
		<label for="lastfm">Last.fm API key</label>
		<input id="lastfm" bind:value={key} placeholder={hasKey ? 'A key is saved' : ''} autocomplete="off" spellcheck="false" aria-describedby="lastfm-hint" />
		<small id="lastfm-hint">
			Optional. Adds suggestions for tags and similar artists. You get one from <a href="https://www.last.fm/api/account/create" target="_blank" rel="noreferrer">Last.fm</a>. It stays on the server.
		</small>
	</div>
	<div class="row pair">
		<button disabled={busy || !key.trim()}>Save key</button>
		{#if hasKey}<button type="button" class="quiet" disabled={busy} onclick={() => saveKey('')}>Remove key</button>{/if}
	</div>
</form>

<h3>Tags for the whole library</h3>
<p>Looks up genres on MusicBrainz for songs without tags. It takes a few seconds for each album and continues when you close this page. You can undo it in the history.</p>
{#if search?.running}
	<progress value={search.done} max={search.total} aria-label="Albums looked up"></progress>
	<p>{search.done} of {count(search.total, 'album')}, {search.tagged} with new tags</p>
	<button class="quiet" disabled={busy} onclick={stop}><Icon name="stop" size={20} />Stop</button>
{:else}
	{#if search?.error}
		<p class="error">Stopped after {count(search.done, 'album')}: {search.error}</p>
	{:else if search?.done}
		<p>Looked up {count(search.done, 'album')}. {search.tagged} got new tags.</p>
	{/if}
	<button class="quiet" disabled={busy} onclick={start}><Icon name="tag" size={20} />Find tags for untagged songs</button>
{/if}

<style>
	.field {
		max-width: 26rem;
	}
	progress {
		width: min(26rem, 100%);
		accent-color: var(--accent);
	}
</style>
