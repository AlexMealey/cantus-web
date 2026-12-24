<script lang="ts">
	import { unwrap } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import { names } from '#lib/format.js';
	import { lineAt, parseLrc, plainText } from '#lib/lyrics/lrc.js';
	import { lyrics } from '#lib/lyrics/lyrics.svelte.js';
	import type { QueueItem } from '#lib/player/items.js';
	import { player } from '#lib/player/player.svelte.js';

	let { song }: { song: QueueItem } = $props();
	const id = $derived(song.recordingId);
	const loaded = fetched(() => {
		void lyrics.version;
		return unwrap(app.api.GET('/api/v1/recordings/{id}/lyrics', { params: { path: { id } } }));
	});
	const lines = $derived(parseLrc(loaded.data?.text ?? ''));
	const current = $derived(lines ? lineAt(lines, player.position) : -1);
	let box = $state<HTMLElement>();
	/** Someone who scrolls wants to read something else. */
	let scrolledAt = 0;

	$effect(() => {
		const line = box?.children[Math.max(0, current)] as HTMLElement | undefined;
		if (!line || !box || Date.now() - scrolledAt < 4000) return;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		box.scrollTo({ top: line.offsetTop - box.clientHeight / 3, behavior: calm ? 'instant' : 'smooth' });
	});
	const scrolling = () => (scrolledAt = Date.now());
</script>

<p class="error" role="alert">{loaded.error}</p>
{#if loaded.data}
	{#if lines}
		<ol bind:this={box} onwheel={scrolling} ontouchmove={scrolling}>
			{#each lines as line, index (index)}
				<li>
					<button class={{ sung: index === current }} aria-current={index === current ? 'true' : undefined}
						onclick={() => ((scrolledAt = 0), player.seek(line.time))}>{line.text || '♪'}</button>
				</li>
			{/each}
		</ol>
	{:else if loaded.data.text}
		<p class="plain">{plainText(loaded.data.text)}</p>
	{:else}
		<p class="muted">There are no lyrics for this song.</p>
	{/if}
	{#if loaded.data.can_edit}
		<button class="quiet" onclick={() => lyrics.editSong(id, song.title, names(song.artists.slice(0, 1)), song.duration)}>
			{loaded.data.text ? 'Edit lyrics' : 'Add lyrics'}
		</button>
	{/if}
{/if}

<style>
	ol {
		position: relative;
		list-style: none;
		margin: 0 0 1rem;
		padding: 0;
		max-height: 60vh;
		overflow-y: auto;
	}
	li button {
		width: 100%;
		padding: 0.4rem 0.75rem;
		border-radius: 14px;
		background: none;
		color: var(--muted);
		font-size: 1.25rem;
		font-weight: 500;
		text-align: left;
	}
	li .sung {
		color: var(--accent);
	}
	.plain {
		white-space: pre-line;
		font-size: 1.1rem;
		line-height: 1.8;
	}
</style>
