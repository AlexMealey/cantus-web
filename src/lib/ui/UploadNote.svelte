<script lang="ts">
	import { quality } from '#lib/format.js';
	import Icon from './Icon.svelte';
	import { uploads, type AlbumUpload, type TrackUpload } from '#lib/upload/uploads.svelte.js';

	/** How far the upload of a song is */
	let { track, form }: { track: TrackUpload; form: AlbumUpload } = $props();
	const outcome = $derived(form.outcome(track));

	function status(track: TrackUpload): string {
		if (track.state === 'failed') return track.error;
		if (track.held) return 'Comparing with the library';
		if (outcome === 'use') return `Already ${form.target && track.known!.on_album ? 'on this album' : 'in the library'}, so this file is not needed.`;
		if (track.state === 'waiting') return 'Waiting';
		if (track.state === 'sending') return track.progress < 1 ? `Uploading ${Math.floor(track.progress * 100)}%` : 'Checking';
		const existing = track.result?.existing;
		return existing ? `Already in the library as “${existing.title}”. It will be linked, not stored twice.` : 'Uploaded';
	}
	/** Says nothing that needs attention. Phones only show a sign for it, next to the title. */
	const brief = $derived(track.state !== 'failed' && !track.known && !track.result?.existing);
	const improves = $derived(outcome === 'replace' && track.state !== 'failed' && !track.held);
</script>

<div class={['row', 'note', brief && 'brief']}>
	{#if brief && track.state === 'ready'}
		<span class="sign" title="Uploaded">{#if track.lyrics}<Icon name="lyrics" size={16} />{/if}<Icon name="downloaded" size={18} /></span>
	{/if}
	<small class={{ error: track.state === 'failed', done: track.state === 'ready' }}>{status(track)}{improves ? ` · Better than the library’s ${quality(track.known!.song.audio)}, which it replaces` : ''}{track.lyrics ? ' · With lyrics' : ''}</small>
	{#if track.state === 'failed'}<button type="button" class="link" onclick={() => uploads.retry(track)}>Try again</button>{/if}
	{#if track.known && !track.held}
		<button type="button" class="link" onclick={() => uploads.setDifferent(track, !track.different)}>{track.different ? 'Use the library’s song' : 'It is a different song'}</button>
	{/if}
</div>
{#if track.state === 'sending'}<progress value={track.progress} aria-label="Upload of {track.title}"></progress>{/if}

<style>
	small.error {
		color: var(--danger);
	}
	.sign {
		display: none;
	}
	@media (width < 800px) {
		.brief .sign {
			display: flex;
			gap: 0.3rem;
			color: var(--muted);
		}
		.brief .done {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		.brief + progress {
			display: none;
		}
	}
	progress {
		width: 100%;
		height: 4px;
		accent-color: var(--accent);
	}
</style>
