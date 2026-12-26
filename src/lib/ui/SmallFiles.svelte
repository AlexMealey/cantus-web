<script lang="ts">
	import { onMount } from 'svelte';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { count, size } from '#lib/format.js';
	import Icon from './Icon.svelte';

	let files = $state.raw<Schemas['SmallFiles']>();
	let busy = $state(false);
	let error = $state('');
	let timer: ReturnType<typeof setTimeout>;
	let gone = false;

	onMount(() => {
		void watch();
		return () => ((gone = true), clearTimeout(timer));
	});

	/** Follows the work while this page is open. It continues without it. */
	async function watch() {
		clearTimeout(timer);
		// The page around this says it when the server cannot be reached.
		files = await unwrap(app.api.GET('/api/v1/small-files')).catch(() => files);
		if (files?.waiting && !gone) timer = setTimeout(watch, 3000);
	}

	async function run(work: () => Promise<unknown>) {
		busy = true;
		error = '';
		try {
			await work();
			await watch();
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}

	const start = () => run(() => unwrap(app.api.POST('/api/v1/small-files')));
	const stop = () => run(() => unwrap(app.api.DELETE('/api/v1/small-files')));
</script>

<p class="error" role="alert">{error}</p>
<p>The server can make a smaller copy (Opus, 160 kbps) of FLAC files and other large ones. People stream that copy unless they choose high quality. It works slowly, so that it does not disturb anyone, and the originals of these songs stay as they are.</p>
{#if files}
	{#if files.ready}
		<p>{count(files.ready, 'song')} {files.ready === 1 ? 'has' : 'have'} a smaller copy: {size(files.size)} instead of {size(files.original_size)}.</p>
	{/if}
	{#if files.failed}<p>{count(files.failed, 'song')} could not be made smaller and {files.failed === 1 ? 'plays' : 'play'} as before.</p>{/if}
	{#if !files.available}
		<p class="muted">This server cannot make smaller files, because ffmpeg is not installed on it.</p>
	{:else if files.waiting}
		<p role="status">{count(files.waiting, 'song')} left. This continues when you close this page.</p>
		<button class="quiet" disabled={busy} onclick={stop}><Icon name="stop" size={20} />Stop</button>
	{/if}
	{#if files.available && (files.missing || files.failed)}
		<button class="quiet" disabled={busy} onclick={start}><Icon name="quality" size={20} />Make {count(files.missing + files.failed, 'song')} smaller</button>
	{:else if files.available && !files.waiting}
		<p class="muted">Every large song has been taken care of.</p>
	{/if}
{/if}
