<script lang="ts">
	import { onMount } from 'svelte';
	import { messageOf, unwrap } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { count } from '#lib/format.js';
	import Icon from './Icon.svelte';

	const ask = () => unwrap(app.api.GET('/api/v1/lyrics-search'));
	let search = $state.raw<Awaited<ReturnType<typeof ask>>>();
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
		search = await ask().catch(() => search);
		if (search?.running) timer = setTimeout(watch, 3000);
	}

	const start = () =>
		run(async () => {
			search = await unwrap(app.api.POST('/api/v1/lyrics-search'));
			await watch();
		});

	const stop = () =>
		run(async () => {
			await unwrap(app.api.DELETE('/api/v1/lyrics-search'));
			await watch();
		});
</script>

<p>New music gets its missing lyrics from LRCLIB by itself, if they fit the title, artist and length exactly. Lyrics that are there are never replaced.</p>
<p class="error" role="alert">{error}</p>
{#if search?.running}
	<progress value={search.done} max={search.total} aria-label="Songs looked up"></progress>
	<p>{search.done} of {count(search.total, 'song')}, {search.found} with new lyrics</p>
	{#if search.problem}<p class="muted">Waiting to try again: {search.problem}</p>{/if}
	<button class="quiet" disabled={busy} onclick={stop}><Icon name="stop" size={20} />Stop</button>
{:else}
	{#if search?.done}<p>Looked up {count(search.done, 'song')}. {search.found} got lyrics.</p>{/if}
	<p>You can also look up all songs without lyrics once. That takes about a minute for 40 songs and continues when you close this page. You can undo it in the history.</p>
	<button class="quiet" disabled={busy} onclick={start}><Icon name="lyrics" size={20} />Find lyrics for the whole library</button>
{/if}

<style>
	progress {
		width: min(26rem, 100%);
		accent-color: var(--accent);
	}
</style>
