<script lang="ts">
	import { goto } from '$app/navigation';
	import { messageOf, unwrap } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import { count } from '#lib/format.js';
	import { getPlaylists } from '#lib/offline/library.js';
	import { contextMenu } from '#lib/ui/contextMenu.js';
	import { playlistTarget } from '#lib/ui/targets.js';
	import PlaylistCover from '#lib/ui/PlaylistCover.svelte';

	const playlists = fetched(getPlaylists);
	let name = $state('');
	let busy = $state(false);
	let error = $state('');

	async function create(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = '';
		try {
			const { id } = await unwrap(app.api.POST('/api/v1/playlists', { body: { name } }));
			await goto(`/playlist/${id}`);
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}
	import Icon from '#lib/ui/Icon.svelte';
</script>

<main class="wide">
	<h1>Playlists</h1>
	<form onsubmit={create}>
		<input aria-label="New playlist name" placeholder="New playlist" bind:value={name} required maxlength="300" />
		<button disabled={busy}><Icon name="add" size={20} />Create</button>
	</form>
	<p class="error" role="alert">{error || playlists.error}</p>
	{#if playlists.data?.length === 0}
		<p class="muted">You have no playlists yet. Ones that others share with you appear here too.</p>
	{/if}
	<ul class="grid">
		{#each playlists.data ?? [] as playlist (playlist.id)}
			<li {@attach contextMenu(() => playlistTarget(playlist))}>
				<a href="/playlist/{playlist.id}">
					<PlaylistCover ids={playlist.cover_ids} />
					<strong>{playlist.name}</strong>
					<small>
						{count(playlist.track_count, 'song')}{playlist.access === 'owner' ? '' : ` · by ${playlist.owner.username}`}
					</small>
				</a>
			</li>
		{/each}
	</ul>
</main>

<style>
	form {
		display: flex;
		gap: 0.5rem;
		max-width: 28rem;
		margin-bottom: 2rem;
	}
	input {
		min-width: 0;
	}
	button {
		flex-shrink: 0;
	}
</style>
