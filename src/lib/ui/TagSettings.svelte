<script lang="ts">
	import { onMount } from 'svelte';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { count } from '#lib/format.js';
	import { library } from '#lib/library.svelte.js';
	import Icon from './Icon.svelte';

	let search = $state.raw<Schemas['TagSearch']>();
	let busy = $state(false);
	let error = $state('');
	let timer: ReturnType<typeof setTimeout>;

	onMount(() => {
		void watch();
		return () => clearTimeout(timer);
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

	/** Follows the search while this page is open. It continues without it. */
	async function watch() {
		clearTimeout(timer);
		const running = search?.running;
		search = await unwrap(app.api.GET('/api/v1/tag-search')).catch(() => search);
		if (running && !search?.running) library.changed();
		if (search?.running) timer = setTimeout(watch, 2000);
	}

	const start = () =>
		run(async () => {
			search = await unwrap(app.api.POST('/api/v1/tag-search'));
			await watch();
		});

	const stop = () => run(async () => void (await unwrap(app.api.DELETE('/api/v1/tag-search'))));
</script>

<p class="error" role="alert">{error}</p>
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
	progress {
		width: min(26rem, 100%);
		accent-color: var(--accent);
	}
</style>
