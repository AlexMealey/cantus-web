<script lang="ts">
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { app } from '#lib/app.svelte.js';
	import { downloads } from '#lib/offline/downloads.svelte.js';
	import { dock } from './dock.svelte.js';
	import Icon, { type IconName } from './Icon.svelte';
	import Logo from './Logo.svelte';
	import { sidebar } from './sidebar.svelte.js';

	/** On phones, `docked` makes room for the player: the navigation is a single button until someone opens it. `away` leaves the whole screen to the page. */
	let { docked = false, away = false }: { docked?: boolean; away?: boolean } = $props();
	let nav: HTMLElement;

	/** The phone's bar shows only icons, and `solid` for the current page. It leaves out `wide` ones; Home and Settings link to them. */
	type Link = { href: string; label: string; icon: IconName } & ({ solid: IconName; wide?: false } | { wide: true; solid?: undefined });
	const links = $derived<Link[]>([
		{ href: '/', label: 'Home', icon: 'home', solid: 'homeSolid' },
		{ href: '/search', label: 'Search', icon: 'search', solid: 'searchSolid' },
		{ href: '/playlists', label: 'Playlists', icon: 'playlist', solid: 'playlistSolid' },
		{ href: '/friends', label: 'Friends', icon: 'party', solid: 'partySolid' },
		...(downloads.supported ? [{ href: '/downloads', label: 'Downloads', icon: 'download', wide: true } as const] : []),
		...(app.can('upload') ? [{ href: '/upload', label: 'Add music', icon: 'add', wide: true } as const] : []),
		{ href: '/settings', label: 'Settings', icon: 'settings', wide: true }
	]);

	const resize = $derived(sidebar.wide ? 'Shrink navigation' : 'Widen navigation');

	async function open() {
		dock.open = true;
		await tick();
		(nav.querySelector<HTMLElement>('a[aria-current]:not(.wide)') ?? nav.querySelector<HTMLElement>('a'))?.focus();
	}

	// Everything next to the navigation keeps this much room.
	$effect(() => document.documentElement.style.setProperty('--nav-width', sidebar.wide ? '16rem' : '7rem'));
</script>

<nav aria-label="Main" class={{ narrow: !sidebar.wide, docked, away, closed: docked && !dock.open }} bind:this={nav}>
	{#if docked}
		<button type="button" class="bare menu" aria-label="Open navigation" aria-expanded={dock.open} bind:this={dock.button} onclick={open}>
			<Icon name="menu" size={28} />
		</button>
	{/if}
	<div class="top">
		<button type="button" class="bare icon" aria-label={resize} title={resize} onclick={() => sidebar.toggle()}>
			<Logo size={36} />
		</button>
		<strong>{app.server?.name}</strong>
	</div>
	{#each links as { href, label, icon, solid, wide } (href)}
		<a {href} class={{ wide }} aria-current={page.url.pathname === href ? 'page' : undefined}
			title={sidebar.wide ? undefined : label}>
			<i class="outline"><Icon name={icon} /></i>
			{#if solid}<i class="solid"><Icon name={solid} size={28} /></i>{/if}
			<span>{label}</span>
		</a>
	{/each}
</nav>

<style>
	nav {
		position: fixed;
		z-index: 1;
		display: flex;
		gap: 0.25rem;
		padding: 0.35rem;
		background: var(--glass);
		border: 1px solid var(--glass-line);
		backdrop-filter: var(--blur);
	}
	a {
		display: flex;
		align-items: center;
		color: var(--text);
		font-weight: 500;
		text-decoration: none;
	}
	i {
		display: grid;
	}
	@media (hover: hover) {
		a:not([aria-current]):hover,
		.top button:hover {
			background: #ffffff1a;
		}
	}
	@media (width < 800px) {
		nav {
			bottom: calc(1rem + env(safe-area-inset-bottom));
			left: calc(50% - 8.3rem);
			width: 16.6rem;
			height: var(--dock);
			border-radius: var(--pill);
			overflow: hidden;
			transition: left var(--slide), width var(--slide);
		}
		.away {
			display: none;
		}
		.docked {
			left: 1rem;
			width: calc(100% - 2.5rem - var(--dock));
		}
		.closed {
			width: var(--dock);
		}
		.menu {
			position: absolute;
			inset: 0;
			padding: 0;
		}
		/* What appears can be focused at once; what goes fades first. */
		.menu,
		a {
			outline-offset: -3px;
			transition: opacity var(--slide), translate var(--slide), visibility 0s;
		}
		nav:not(.closed) .menu,
		.closed a {
			opacity: 0;
			visibility: hidden;
			pointer-events: none;
			transition: opacity var(--slide), translate var(--slide), visibility 0s 0.3s;
		}
		.closed a {
			translate: -1.5rem;
		}
		.top,
		.wide {
			display: none;
		}
		a {
			justify-content: center;
			flex: 1;
			min-width: 0;
			border-radius: var(--pill);
		}
		a[aria-current] {
			color: var(--accent);
		}
		a[aria-current] .outline,
		a:not([aria-current]) .solid {
			display: none;
		}
		.outline :global(svg) {
			width: 28px;
			height: 28px;
		}
		a span {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
	@media (width >= 800px) {
		nav {
			inset: 1rem auto 1rem 1rem;
			flex-direction: column;
			width: 14rem;
			padding: 0.75rem;
			border-radius: 28px;
			overflow-y: auto;
		}
		.solid,
		.menu {
			display: none;
		}
		a[aria-current] {
			background: var(--accent-fill);
			color: var(--on-accent);
		}
		.top {
			display: flex;
			align-items: center;
			gap: 0.25rem;
			margin-bottom: 0.5rem;
		}
		.narrow {
			width: 5rem;
			padding: 0.75rem 0.65rem;
		}
		.narrow strong,
		.narrow a span {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		.narrow .top,
		.narrow a {
			justify-content: center;
			padding: 0;
		}
		strong {
			flex: 1;
			min-width: 0;
			padding: 0.3rem 0;
			font-size: 1.2rem;
			font-weight: 600;
			line-height: 1.3;
			overflow-wrap: anywhere;
		}
		a {
			flex-shrink: 0;
			gap: 0.85rem;
			min-height: 48px;
			padding: 0 1rem;
			border-radius: var(--pill);
		}
		/* Settings stays at the bottom, away from the rest. */
		a:last-child {
			margin-top: auto;
		}
	}
</style>
