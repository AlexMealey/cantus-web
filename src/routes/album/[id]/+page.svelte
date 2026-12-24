<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { clock, kinds, names } from '#lib/format.js';
	import { player, type QueueItem } from '#lib/player/player.svelte.js';
	import Cover from '#lib/ui/Cover.svelte';

	let album = $state.raw<Schemas['ReleaseDetails']>();
	let error = $state('');
	let busy = $state(false);
	let dialog = $state<HTMLDialogElement>();

	$effect(() => {
		const id = page.params.id!;
		let current = true;
		album = undefined;
		error = '';
		unwrap(app.api.GET('/api/v1/releases/{id}', { params: { path: { id } } })).then(
			(found) => current && (album = found),
			(e) => current && (error = messageOf(e))
		);
		return () => (current = false);
	});

	const release = $derived(album?.release);
	const discs = $derived(new Set(album?.tracks.map((track) => track.disc)).size);
	const mayDelete = $derived(app.can('delete_any') || (app.can('upload') && album?.release.added_by === app.user?.id));
	const queue = $derived<QueueItem[]>(
		(album?.tracks ?? []).map((track) => ({
			id: track.id,
			audioId: track.audio.id,
			title: track.title,
			artists: names(track.artists),
			album: album!.release.title,
			albumId: album!.release.id,
			coverId: album!.release.cover_id,
			duration: track.audio.duration_ms / 1000
		}))
	);
	const quality = ({ format, bit_depth, sample_rate, bitrate }: Schemas['AudioInfo']) =>
		format === 'flac' ? `FLAC ${bit_depth}/${sample_rate / 1000}` : `${format.toUpperCase()} ${bitrate}`;

	async function remove() {
		busy = true;
		error = '';
		try {
			const id = album!.release.id;
			await unwrap(app.api.DELETE('/api/v1/releases/{id}', { params: { path: { id } } }));
			if (player.current?.albumId === id) player.stop();
			await goto('/');
		} catch (e) {
			error = messageOf(e);
		}
		dialog?.close();
		busy = false;
	}
</script>

<main class="wide">
	<p class="error" role="alert">{error}</p>
	{#if album && release}
		<div class="head">
			<div class="art"><Cover id={release.cover_id} /></div>
			<div>
				<h1>{release.title}</h1>
				<p>{names(release.artists)}</p>
				<p class="muted">
					{[kinds[release.kind], release.year, `${release.track_count} ${release.track_count === 1 ? 'song' : 'songs'}`,
						clock(release.duration_ms / 1000)].filter(Boolean).join(' · ')}
				</p>
				<div class="row">
					<button onclick={() => player.play(app.server!, queue)}>Play</button>
					{#if mayDelete}<button class="quiet" onclick={() => dialog?.showModal()}>Delete</button>{/if}
				</div>
			</div>
		</div>
		<ol>
			{#each album.tracks as track, index (track.id)}
				{#if discs > 1 && track.disc !== album.tracks[index - 1]?.disc}<li class="disc"><h2>Disc {track.disc}</h2></li>{/if}
				<li>
					<button class={['track', player.current?.id === track.id && 'current']}
						aria-current={player.current?.id === track.id ? 'true' : undefined}
						onclick={() => player.play(app.server!, queue, index)}>
						<span class="muted number">{track.number}</span>
						<span class="name">
							{track.title}
							{#if names(track.artists) !== names(release.artists)}<small>{names(track.artists)}</small>{/if}
						</span>
						<small class="quality">{quality(track.audio)}</small>
						<span class="muted number">{clock(track.audio.duration_ms / 1000)}</span>
					</button>
				</li>
			{/each}
		</ol>
		<dialog bind:this={dialog} aria-labelledby="delete-title">
			<h2 id="delete-title">Delete “{release.title}”?</h2>
			<p>Its songs are deleted for everyone, except those that are also on another album. This cannot be undone.</p>
			<div class="row">
				<button class="danger" disabled={busy} onclick={remove}>Delete album</button>
				<button class="quiet" disabled={busy} onclick={() => dialog?.close()}>Keep it</button>
			</div>
		</dialog>
	{/if}
</main>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 1.5rem;
		margin-bottom: 1.5rem;
	}
	.head p {
		margin: 0 0 0.5rem;
	}
	.head h1 {
		margin-bottom: 0.5rem;
	}
	.art {
		width: min(14rem, 60vw);
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.disc h2 {
		margin: 1.5rem 0 0.5rem;
	}
	.track {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 0.5rem 0.75rem;
		background: none;
		border-radius: 16px;
		color: var(--text);
		font-weight: 400;
		text-align: left;
	}
	.track:hover {
		background: var(--surface);
	}
	.current .name {
		color: var(--accent);
	}
	.name {
		flex: 1;
		min-width: 0;
	}
	.name small {
		display: block;
	}
	.number {
		min-width: 1.5rem;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	@media (width < 800px) {
		.quality {
			display: none;
		}
	}
</style>
