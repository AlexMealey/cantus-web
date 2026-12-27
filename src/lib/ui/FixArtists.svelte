<script lang="ts">
	import { onMount } from 'svelte';
	import { messageOf, unwrap } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { count } from '#lib/format.js';
	import { library } from '#lib/library.svelte.js';
	import Icon from './Icon.svelte';

	const ask = () => unwrap(app.api.GET('/api/v1/artist-fix'));
	let fix = $state.raw<Awaited<ReturnType<typeof ask>>>();
	let started = $state(false);
	let busy = $state(false);
	let error = $state('');
	let timer: ReturnType<typeof setTimeout>;
	let gone = false;

	onMount(() => {
		void watch();
		return () => {
			gone = true;
			clearTimeout(timer);
		};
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

	/** Follows it while this page is open, and shows new names as they come. It continues without it. */
	async function watch() {
		clearTimeout(timer);
		const before = fix;
		fix = await ask().catch(() => fix);
		if (gone) return;
		if (before && fix && fix.fixed > before.fixed) library.changed();
		started ||= !!fix?.running;
		if (fix?.running) timer = setTimeout(watch, 3000);
	}

	const start = () =>
		run(async () => {
			fix = await unwrap(app.api.POST('/api/v1/artist-fix'));
			started = true;
			await watch();
		});

	const stop = () =>
		run(async () => {
			await unwrap(app.api.DELETE('/api/v1/artist-fix'));
			await watch();
		});
</script>

<!-- Nothing without a connection -->
{#if fix}
	<div class="fix">
		<p class="error" role="alert">{error}</p>
		{#if fix.running}
			<progress value={fix.done} max={fix.total} aria-label="Names looked up"></progress>
			<p>{fix.done} of {count(fix.total, 'name')} looked up, {fix.fixed} fixed. This continues when you close the page.</p>
			{#if fix.problem}<p class="muted">Waiting to try again: {fix.problem}</p>{/if}
			<button class="quiet" disabled={busy} onclick={stop}><Icon name="stop" size={20} />Stop</button>
		{:else}
			<p role="status">
				{#if started}{fix.done ? `Looked up ${count(fix.done, 'name')}. ${fix.fixed} fixed.` : 'No joint names to look up.'}{/if}
			</p>
			<button class="quiet" disabled={busy} onclick={start}><Icon name="find" size={20} />Fix artist names</button>
			<small>Splits names like “Ana &amp; Ben” into separate artists, using MusicBrainz. You can undo it in the <a href="/history">history</a>.</small>
		{/if}
	</div>
{/if}

<style>
	.fix {
		margin-bottom: 1.25rem;
	}
	p {
		margin: 0 0 0.6rem;
	}
	small {
		display: block;
		margin-top: 0.5rem;
	}
	progress {
		width: min(26rem, 100%);
		accent-color: var(--accent);
	}
</style>
