<script lang="ts">
	import '@fontsource-variable/plus-jakarta-sans';
	import '../app.css';
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { count } from '#lib/format.js';
	import { app } from '#lib/app.svelte.js';
	import { media } from '#lib/media.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import { lyrics } from '#lib/lyrics/lyrics.svelte.js';
	import LyricsDialog from '#lib/ui/LyricsDialog.svelte';
	import { install } from '#lib/install.svelte.js';
	import { connection } from '#lib/offline/connection.svelte.js';
	import { downloads } from '#lib/offline/downloads.svelte.js';
	import { party } from '#lib/party/party.svelte.js';
	import Nav from '#lib/ui/Nav.svelte';
	import PlayerBar from '#lib/ui/PlayerBar.svelte';
	import Welcome from '#lib/ui/Welcome.svelte';
	import { theme } from '#lib/theme/theme.svelte.js';
	import { menu } from '#lib/ui/menu.svelte.js';
	import SongMenu from '#lib/ui/SongMenu.svelte';
	import { uploads } from '#lib/upload/uploads.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	if (typeof window !== 'undefined') install.listen();
	onMount(() => app.start());
	theme.follow();

	// Music and uploads belong to one account on one server.
	const account = $derived(app.server && app.user ? `${app.server.id} ${app.user.id}` : '');
	const others = $derived((party.state?.members.length ?? 1) - 1);
	const prepareMedia = () => {
		if (app.server && app.user) media.prepare(app.server).catch(() => {}); // Offline: covers stay empty.
	};
	$effect(() => {
		if (!account) return;
		untrack(prepareMedia);
		const close = untrack(() => downloads.open(app.server!, app.user!));
		return () => {
			close();
			menu.close();
			party.leave();
			lyrics.close();
			player.stop();
			uploads.reset();
			media.reset();
		};
	});
</script>

<svelte:window ononline={prepareMedia} onbeforeunload={(e) => uploads.unfinished && e.preventDefault()} />

{#if page.route.id === '/join'}
	{@render children()}
{:else if !app.ready}
	<main class="narrow" aria-busy="true"></main>
{:else if !app.user}
	<Welcome />
{:else}
	<Nav />
	<div class={['page', player.current && 'playing']}>
		{#if connection.offline}<p class="offline" role="status">Offline. Only <a href="/downloads">downloads</a> can be played.</p>{/if}
		{#if party.id}
			<p class="offline" role="status">
				{#if party.away}
					Paused on this device. <button class="link" onclick={() => party.comeBack()}>Listen again</button>
				{:else if party.connected}
					<a href="/party">Listening party</a>{others ? ` with ${count(others, 'other')}` : ': nobody else is here yet'}
				{:else}
					<a href="/party">Listening party</a>: connecting…
				{/if}
			</p>
		{/if}
		{#key account}
			{@render children()}
		{/key}
	</div>
	{#if page.route.id !== '/playing'}<PlayerBar />{/if}
	<SongMenu />
	<LyricsDialog />
{/if}

<style>
	/* Room for the navigation, which floats over the page. */
	.page {
		padding-bottom: calc(5rem + env(safe-area-inset-bottom));
	}
	.offline {
		width: fit-content;
		max-width: calc(100% - 2rem);
		margin: 0.75rem auto 0;
		padding: 0.4rem 1.1rem;
		border-radius: var(--radius);
		background: var(--surface);
		text-align: center;
	}
	.playing {
		padding-bottom: calc(11rem + env(safe-area-inset-bottom));
	}
	@media (width >= 800px) {
		.page {
			padding: 0 0 0 16rem;
		}
		.playing {
			padding-bottom: 6rem;
		}
	}
</style>
