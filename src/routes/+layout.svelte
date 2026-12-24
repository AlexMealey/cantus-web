<script lang="ts">
	import '@fontsource-variable/plus-jakarta-sans';
	import '../app.css';
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { app } from '#lib/app.svelte.js';
	import { media } from '#lib/media.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import { lyrics } from '#lib/lyrics/lyrics.svelte.js';
	import LyricsDialog from '#lib/ui/LyricsDialog.svelte';
	import Nav from '#lib/ui/Nav.svelte';
	import PlayerBar from '#lib/ui/PlayerBar.svelte';
	import Welcome from '#lib/ui/Welcome.svelte';
	import { theme } from '#lib/theme/theme.svelte.js';
	import { menu } from '#lib/ui/menu.svelte.js';
	import SongMenu from '#lib/ui/SongMenu.svelte';
	import { uploads } from '#lib/upload/uploads.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	onMount(() => app.start());
	theme.follow();

	// Music and uploads belong to one account on one server.
	const account = $derived(app.server && app.user ? `${app.server.id} ${app.user.id}` : '');
	const prepareMedia = () => {
		if (app.server && app.user) media.prepare(app.server).catch(() => {}); // Offline: covers stay empty.
	};
	$effect(() => {
		if (!account) return;
		untrack(prepareMedia);
		return () => {
			menu.close();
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
