<script lang="ts">
	import { page } from '$app/state';
	import { app } from '#lib/app.svelte.js';
	import { downloads } from '#lib/offline/downloads.svelte.js';
	import Icon, { type IconName } from './Icon.svelte';
	import IconButton from './IconButton.svelte';
	import Logo from './Logo.svelte';
	import { sidebar } from './sidebar.svelte.js';

	/** The phone's bar has no room for `wide` ones; Home and Settings link to them. */
	type Link = { href: string; label: string; icon: IconName; wide?: boolean };
	const links = $derived<Link[]>([
		{ href: '/', label: 'Home', icon: 'home' },
		{ href: '/search', label: 'Search', icon: 'search' },
		{ href: '/playlists', label: 'Playlists', icon: 'playlist' },
		{ href: '/party', label: 'Listen together', icon: 'party', wide: true },
		...(downloads.supported ? [{ href: '/downloads', label: 'Downloads', icon: 'download', wide: true } as const] : []),
		...(app.can('upload') ? [{ href: '/upload', label: 'Add music', icon: 'add', wide: true } as const] : []),
		...(app.can('manage_users') ? [{ href: '/people', label: 'People', icon: 'people', wide: true } as const] : []),
		{ href: '/settings', label: 'Settings', icon: 'settings' }
	]);

	// Everything next to the navigation keeps this much room.
	$effect(() => document.documentElement.style.setProperty('--nav-width', sidebar.wide ? '16rem' : '7rem'));
</script>

<nav aria-label="Main" class={{ narrow: !sidebar.wide }}>
	<div class="top">
		<Logo size={36} />
		<strong>{app.server?.name}</strong>
		<IconButton label={sidebar.wide ? 'Shrink navigation' : 'Widen navigation'} icon="sidebar" class="bare" onclick={() => sidebar.toggle()} />
	</div>
	{#each links as { href, label, icon, wide } (href)}
		<a {href} class={{ wide }} aria-current={page.url.pathname === href ? 'page' : undefined}
			title={sidebar.wide ? undefined : label}>
			<Icon name={icon} />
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
	a[aria-current] {
		background: var(--accent-fill);
		color: var(--on-accent);
	}
	@media (hover: hover) {
		a:not([aria-current]):hover {
			background: #ffffff1a;
		}
	}
	@media (width < 800px) {
		nav {
			bottom: calc(1rem + env(safe-area-inset-bottom));
			left: 50%;
			translate: -50%;
			width: min(22rem, 100% - 2rem);
			border-radius: var(--pill);
		}
		.top,
		.wide {
			display: none;
		}
		a {
			flex: 1 1 0;
			flex-direction: column;
			justify-content: center;
			gap: 0.1rem;
			min-height: 58px;
			border-radius: var(--pill);
			font-size: 0.75rem;
			line-height: 1.3;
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
		.top {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			padding-left: 0.4rem;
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
		.narrow .top {
			flex-direction: column;
			padding-top: 0.35rem;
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
	}
</style>
