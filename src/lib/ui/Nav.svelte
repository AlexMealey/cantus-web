<script lang="ts">
	import { page } from '$app/state';
	import { app } from '#lib/app.svelte.js';
	import { downloads } from '#lib/offline/downloads.svelte.js';
	import Icon, { type IconName } from './Icon.svelte';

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
</script>

<nav aria-label="Main">
	<strong>{app.server?.name}</strong>
	{#each links as { href, label, icon, wide } (href)}
		<a {href} class={{ wide }} aria-current={page.url.pathname === href ? 'page' : undefined}>
			<Icon name={icon} />
			{label}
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
		backdrop-filter: blur(20px);
	}
	a {
		display: flex;
		align-items: center;
		color: var(--text);
		font-weight: 500;
		text-decoration: none;
	}
	a[aria-current] {
		background: var(--accent);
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
		strong,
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
		strong {
			padding: 0.75rem 1rem 1.25rem;
			font-size: 1.2rem;
			font-weight: 600;
			line-height: 1.3;
			overflow-wrap: anywhere;
		}
		a {
			gap: 0.85rem;
			min-height: 48px;
			padding: 0 1rem;
			border-radius: var(--pill);
		}
	}
</style>
