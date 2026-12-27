<script lang="ts">
	import { messageOf } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { size } from '#lib/format.js';
	import { idOf, nameOf } from '#lib/offline/contents.js';
	import { downloads } from '#lib/offline/downloads.svelte.js';
	import type { Content } from '#lib/offline/types.js';
	import { menu } from './menu.svelte.js';

	let { content }: { content: Content } = $props();
	const saved = $derived(downloads.find(content.kind, idOf(content)));
	const progress = $derived(downloads.progress(content));
	let dialog = $state<HTMLDialogElement>();

	const label = $derived.by(() => {
		if (!saved) return 'Download';
		if (progress.ready === progress.total) return 'Downloaded';
		return `Downloading ${progress.ready} of ${progress.total}`;
	});

	const run = (work: () => Promise<unknown>) => work().catch((error) => menu.say(messageOf(error)));
	import IconButton from './IconButton.svelte';
</script>

{#if downloads.supported && (saved || app.can('download_offline'))}
	<IconButton {label} icon={saved && progress.ready === progress.total ? 'downloaded' : 'download'} words={!!saved && progress.ready < progress.total}
		onclick={() => (saved ? dialog?.showModal() : run(() => downloads.add(content)))} />
	<dialog bind:this={dialog} aria-labelledby="download-title">
		{#if saved}
			<h2 id="download-title">“{nameOf(content)}” on this device</h2>
			<p>
				{progress.ready} of {progress.total} songs, {size(progress.size)}.
				{#if progress.failed}{progress.failed} could not be downloaded.{/if}
				{#if progress.ready < progress.total && downloads.problem}{downloads.problem}{/if}
			</p>
			<div class="row pair">
				<button class="danger" onclick={() => (dialog?.close(), run(() => downloads.remove(saved)))}>Remove download</button>
				<button class="quiet" onclick={() => dialog?.close()}>Keep it</button>
			</div>
			<p><a href="/downloads">All downloads</a></p>
		{/if}
	</dialog>
{/if}

<style>
	p:last-child {
		margin-bottom: 0;
	}
</style>
