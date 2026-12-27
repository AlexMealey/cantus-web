<script lang="ts">
	import '@fontsource-variable/plus-jakarta-sans';
	import '../app.css';
	import { onMount, untrack } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { logo } from '#lib/logo/logo.svelte.js';
	import { lock } from '#lib/record/lock.svelte.js';
	import { count } from '#lib/format.js';
	import { app } from '#lib/app.svelte.js';
	import { media } from '#lib/media.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import { lyrics } from '#lib/lyrics/lyrics.svelte.js';
	import LyricsDialog from '#lib/ui/LyricsDialog.svelte';
	import { install } from '#lib/install.svelte.js';
	import { connection } from '#lib/offline/connection.svelte.js';
	import { downloads } from '#lib/offline/downloads.svelte.js';
	import { nearby } from '#lib/party/nearby.svelte.js';
	import { presence } from '#lib/party/presence.js';
	import { party } from '#lib/party/party.svelte.js';
	import Invitations from '#lib/ui/Invitations.svelte';
	import { knownTags } from '#lib/ui/knownTags.svelte.js';
	import { dock } from '#lib/ui/dock.svelte.js';
	import Nav from '#lib/ui/Nav.svelte';
	import { playingView } from '#lib/ui/playingView.svelte.js';
	import PlayerBar from '#lib/ui/PlayerBar.svelte';
	import Welcome from '#lib/ui/Welcome.svelte';
	import { theme } from '#lib/theme/theme.svelte.js';
	import { menu } from '#lib/ui/menu.svelte.js';
	import SongEditor from '#lib/ui/SongEditor.svelte';
	import SongMenu from '#lib/ui/SongMenu.svelte';
	import { songEditor } from '#lib/ui/songEditor.svelte.js';
	import { uploads } from '#lib/upload/uploads.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	if (typeof window !== 'undefined') install.listen();
	onMount(() => app.start());
	theme.follow();
	logo.follow();

	// Music and uploads belong to one account on one server.
	const account = $derived(app.server && app.user ? `${app.server.id} ${app.user.id}` : '');
	/** Whether the player floats at the bottom. /playing shows the same and more. */
	const docked = $derived(!!player.current && page.route.id !== '/playing');
	/** On phones, the playing song has the whole screen. */
	const filled = $derived(!!player.current && page.route.id === '/playing');
	const others = $derived((party.state?.members.length ?? 1) - 1);
	// The player's way back skips the record view, which leads to the player itself.
	afterNavigate(({ from, to, type }) => {
		if (to?.route.id !== '/playing') return;
		const entered = type !== 'popstate' && !!from && !['/playing', '/record'].includes(from.route.id ?? '');
		playingView.direct = entered;
		if (entered) playingView.origin = from.url.pathname + from.url.search;
	});
	// A locked screen offers nothing but the record, whatever address someone opens.
	$effect(() => {
		player.locked = lock.on;
		if (lock.on && app.user && page.route.id !== '/record') void goto('/record', { replace: true });
	});
	$effect(() => {
		if (!player.current) dock.open = false;
	});
	const prepareMedia = () => {
		if (app.server && app.user) media.prepare(app.server).catch(() => {}); // Offline: covers stay empty.
	};
	$effect(() => {
		if (!account) return;
		untrack(prepareMedia);
		const close = untrack(() => downloads.open(app.server!, app.user!));
		const unwatch = untrack(() => nearby.watch());
		const hush = untrack(() => presence.watch(app.server!));
		return () => {
			close();
			unwatch();
			hush();
			menu.close();
			party.leave();
			lyrics.close();
			songEditor.close();
			player.stop();
			lock.clear();
			uploads.reset();
			media.reset();
			knownTags.all = [];
		};
	});
	// Friends hear about a new song or a pause at once; the rest is noticed soon.
	$effect(() => {
		void [player.current, player.playing, player.independent, account];
		untrack(() => presence.check());
	});
</script>

<svelte:window ononline={prepareMedia} onbeforeunload={(e) => uploads.unfinished && e.preventDefault()} />

{#if page.route.id === '/join'}
	{@render children()}
{:else if !app.ready}
	<main class="narrow" aria-busy="true"></main>
{:else if !app.user}
	<Welcome />
{:else if page.route.id === '/record'}
	{#key account}
		{@render children()}
	{/key}
{:else}
	<Nav {docked} away={filled} />
	<div class={['page', player.current && 'playing', filled && 'filled']}>
		{#if connection.offline}<p class="offline" role="status">Offline. Only <a href="/downloads">downloads</a> can be played.</p>{/if}
		{#if party.id}
			<p class="offline" role="status">
				{#if party.role === 'speaker'}
					This device is the screen “{party.state?.name ?? '…'}”. <a href="/record">Record view</a>
				{:else if party.role === 'remote'}
					<a href="/friends">{party.canControl ? 'Controlling' : 'Adding to'} “{party.state?.name}”</a>{party.connected ? (party.state?.speaker ? '' : ': the screen is not connected') : ': connecting…'}
				{:else if party.away}
					Paused on this device. <button class="link" onclick={() => party.comeBack()}>Listen again</button>
				{:else if party.along}
					<a href="/friends">Listening along</a> with {party.state?.host.username}{party.connected ? '' : ': connecting…'} <button class="link" onclick={() => party.leave()}>Stop</button>
				{:else if party.connected}
					<a href="/friends">Listening party</a>{others ? ` with ${count(others, 'other')}` : ': nobody else is here yet'}
				{:else}
					<a href="/friends">Listening party</a>: connecting…
				{/if}
			</p>
		{/if}
		{#if !['/', '/friends'].includes(page.route.id ?? '')}<Invitations />{/if}
		{#key account}
			{@render children()}
		{/key}
	</div>
	{#if docked}<PlayerBar />{/if}
	<SongMenu />
	<LyricsDialog />
	<SongEditor />
{/if}

<style>
	/* Room for the navigation, which floats over the page. */
	.page {
		padding-bottom: calc(6rem + env(safe-area-inset-bottom));
	}
	.offline {
		width: fit-content;
		max-width: calc(100% - 2rem);
		margin: 0.75rem auto 0;
		padding: 0.4rem 1.1rem;
		border-radius: var(--radius);
		background: var(--fill);
		box-shadow: var(--edge);
		text-align: center;
	}
	@media (width < 800px) {
		.filled {
			display: flex;
			flex-direction: column;
			min-height: 100svh;
			padding-bottom: env(safe-area-inset-bottom);
		}
	}
	@media (width >= 800px) {
		.page {
			padding: 0 0 0 var(--nav-width);
		}
		.playing {
			padding-bottom: 6rem;
		}
	}
</style>
