<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { messageOf, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { library } from '#lib/library.svelte.js';
	import { install } from '#lib/install.svelte.js';
	import { isSaved } from '#lib/offline/connection.svelte.js';
	import { getAlbums, getLooseSongs } from '#lib/offline/library.js';
	import RunningParties from '#lib/ui/RunningParties.svelte';
	import { fromSongs } from '#lib/player/items.js';
	import { player } from '#lib/player/player.svelte.js';
	import SongList from '#lib/ui/SongList.svelte';
	import AlbumGrid from '#lib/ui/AlbumGrid.svelte';
	import { knownTags } from '#lib/ui/knownTags.svelte.js';
	import TagLinks from '#lib/ui/TagLinks.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Logo from '#lib/ui/Logo.svelte';
	import UpdateButton from '#lib/ui/UpdateButton.svelte';
	import { update } from '#lib/update.svelte.js';
	import { uploads } from '#lib/upload/uploads.svelte.js';

	const phone = new MediaQuery('width < 800px');
	const name = $derived(app.user?.username ?? '');
	let releases = $state.raw<Schemas['Release'][]>([]);
	let total = $state<number>();
	/** Songs without an album. Fewer at first, so that albums are not far below them. */
	let loose = $state.raw<Schemas['SongPage']>({ items: [], total: 0 });
	const songs = $derived(fromSongs(loose.items));
	let busy = $state(false);
	let error = $state('');
	let fromDevice = false;

	async function load() {
		busy = true;
		error = '';
		try {
			const [page, newest] = await Promise.all([getAlbums(releases.length, 60), loose.items.length ? loose : getLooseSongs(0, 6)]);
			loose = newest;
			fromDevice = isSaved(page);
			// An album added meanwhile moves the others along.
			const known = new Set(releases.map((release) => release.id));
			releases = [...releases, ...page.items.filter((release) => !known.has(release.id))];
			total = page.total;
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}
	async function moreSongs() {
		error = '';
		try {
			const page = await getLooseSongs(loose.items.length, 60);
			const known = new Set(loose.items.map((song) => song.recording_id));
			loose = { items: [...loose.items, ...page.items.filter((song) => !known.has(song.recording_id))], total: page.total };
		} catch (e) {
			error = messageOf(e);
		}
	}
	const genres = $derived(knownTags.all.filter((tag) => tag.kind !== 'other').slice(0, 12));
	onMount(() => {
		void load();
		void knownTags.load();
	});
	let version = library.version;
	$effect(() => {
		if (library.version === version) return;
		version = library.version;
		untrack(() => {
			releases = [];
			loose = { items: [], total: 0 };
			void load();
			void knownTags.load();
		});
	});

	function online() {
		if (!fromDevice && !error) return;
		if (fromDevice) [releases, loose] = [[], { items: [], total: 0 }];
		void load();
	}
</script>

<svelte:window ononline={online} />

<main class="wide glow">
	<header>
		<div class="row top">
			<a class="avatar" href="/settings?tab=account" aria-label="Account" title="Account">{name.charAt(0).toUpperCase()}</a>
			<span class="server">{app.server?.name}</span>
			<div class="links">
				{#if app.can('upload')}<a href="/upload" aria-label="Add music"><Icon name="add" /></a>{/if}
			</div>
		</div>
		<div class="greeting"><Logo size={phone.current ? 32 : 44} /><h1>Hi, {name}</h1></div>
	</header>
	{#if update.ready}
		<div class="card row install">
			<span>{uploads.unfinished ? 'A new version is ready. You can update once your music is added.' : 'A new version is ready. Updating restarts the app.'}</span>
			<UpdateButton />
		</div>
	{/if}
	{#if install.suggested}
		<div class="card row install">
			<span>Install Cantus to open it like any other app.</span>
			<div class="row pair">
				<button onclick={() => install.start()}>Install</button>
				<button class="quiet" onclick={() => install.dismiss()}>Not now</button>
			</div>
		</div>
	{/if}
	<RunningParties />
	{#if total === 0 && !loose.total}
		<div class="feature">
			<h2>Your music starts here</h2>
			{#if app.can('upload')}
				<p>Add songs and albums from this device.</p>
				<a class="button" href="/upload"><Icon name="add" size={20} />Add music</a>
			{:else}
				<p>Songs and albums will appear here once someone adds them.</p>
			{/if}
		</div>
	{/if}
	<p class="error" role="alert">{error}</p>
	{#if error && total === undefined}
		<button class="quiet" onclick={load}><Icon name="refresh" size={20} />Try again</button>
	{/if}
	{#if genres.length}
		<h2 class="albums">Genres and moods</h2>
		<TagLinks tags={genres} label="Genres and moods" />
	{/if}
	{#if songs.length}
		<h2 class="albums">New songs</h2>
		<SongList items={songs} onplay={(index) => player.play(app.server!, songs, index)} />
		{#if songs.length < loose.total}
			<button class="quiet" onclick={moreSongs}><Icon name="down" size={20} />More songs</button>
		{/if}
	{/if}
	{#if releases.length}
		<h2 class="albums">Albums</h2>
		<AlbumGrid {releases} />
	{/if}
	{#if total && releases.length < total}
		<button class="quiet" disabled={busy} onclick={load}><Icon name="down" size={20} />Show more</button>
	{/if}
	<p class="muted">Signed in as {name}</p>
</main>

<style>
	.top {
		flex-wrap: nowrap;
		margin-bottom: 1.5rem;
		font-weight: 500;
	}
	.avatar {
		display: grid;
		place-items: center;
		flex-shrink: 0;
		width: 56px;
		height: 56px;
		border-radius: 50%;
		/* It sits over the brightest light. */
		background: var(--glass);
		box-shadow: var(--edge);
		color: var(--text);
		font-size: 1.35rem;
		text-decoration: none;
	}
	.links {
		display: flex;
		flex-shrink: 0;
		gap: 0.5rem;
		margin-left: auto;
	}
	.links a {
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		border-radius: 50%;
		background: var(--fill);
		box-shadow: var(--edge);
		color: var(--text);
	}
	.greeting {
		display: flex;
		align-items: center;
		gap: 0.85rem;
		margin-bottom: 1rem;
	}
	.greeting h1 {
		min-width: 0;
		margin: 0;
	}
	/* The server name sits over the brightest light. */
	.server {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		padding: 0.4rem 0.9rem;
		border-radius: 20px;
		background: #08080db3;
	}
	@media (width >= 800px) {
		/* The sidebar has these. */
		.server,
		.links {
			display: none;
		}
	}
	.feature {
		max-width: 44rem;
		margin: 1.75rem 0 1.25rem;
	}
	.feature h2 {
		margin-bottom: 0.5rem;
		font-weight: 600;
	}
	.feature p {
		margin: 0;
	}
	.feature .button {
		margin-top: 1rem;
		background: var(--on-feature);
		color: var(--text);
	}
	.install > .pair {
		flex: 1 0 auto;
	}
	.install span {
		flex: 1 1 14rem;
	}
	.albums {
		margin-top: 2rem;
	}
	@media (width < 800px) {
		/* One line: the account, the greeting and adding music */
		header {
			display: flex;
			align-items: center;
			gap: 0.75rem;
			margin-bottom: 1rem;
		}
		.top {
			display: contents;
		}
		.server {
			display: none;
		}
		.avatar {
			width: 44px;
			height: 44px;
			font-size: 1.15rem;
		}
		.greeting {
			flex: 1;
			gap: 0.6rem;
			min-width: 0;
			margin: 0;
		}
		.links {
			order: 1;
		}
		.links a {
			width: 44px;
			height: 44px;
		}
		.albums {
			margin-top: 1.25rem;
		}
	}
</style>
