<script lang="ts">
	import { uploads, type TrackUpload } from '#lib/upload/uploads.svelte.js';

	/** How far the upload of a song is */
	let { track }: { track: TrackUpload } = $props();

	function status(track: TrackUpload): string {
		if (track.state === 'failed') return track.error;
		if (track.state === 'waiting') return 'Waiting';
		if (track.state === 'sending') return track.progress < 1 ? `Uploading ${Math.floor(track.progress * 100)}%` : 'Checking';
		const existing = track.result?.existing;
		return existing ? `Already in the library as “${existing.title}”. It will be linked, not stored twice.` : 'Uploaded';
	}
</script>

<div class="row">
	<small class={{ error: track.state === 'failed' }}>{status(track)}{track.lyrics ? ' · With lyrics' : ''}</small>
	{#if track.state === 'failed'}<button type="button" class="link" onclick={() => uploads.retry(track)}>Try again</button>{/if}
</div>
{#if track.state === 'sending'}<progress value={track.progress} aria-label="Upload of {track.title}"></progress>{/if}

<style>
	small.error {
		color: var(--danger);
	}
	progress {
		width: 100%;
		height: 4px;
		accent-color: var(--accent);
	}
</style>
