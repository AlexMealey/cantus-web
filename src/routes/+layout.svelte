<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { app } from '#lib/app.svelte.js';
	import Welcome from '#lib/ui/Welcome.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	onMount(() => app.start());

	const links = $derived([
		{ href: '/', label: 'Library' },
		...(app.can('manage_users') ? [{ href: '/people', label: 'People' }] : []),
		{ href: '/settings', label: 'Settings' }
	]);
</script>

{#if page.route.id === '/join'}
	{@render children()}
{:else if !app.ready}
	<main class="narrow" aria-busy="true"></main>
{:else if !app.user}
	<Welcome />
{:else}
	<header>
		<strong>{app.server?.name}</strong>
		<nav aria-label="Main">
			{#each links as { href, label } (href)}
				<a {href} aria-current={page.url.pathname === href ? 'page' : undefined}>{label}</a>
			{/each}
		</nav>
	</header>
	{#key app.server?.id + app.user.id}
		{@render children()}
	{/key}
{/if}

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 1.5rem;
		padding: 0.5rem 1.25rem;
		border-bottom: 1px solid var(--line);
		overflow-wrap: anywhere;
	}
	nav {
		display: flex;
		gap: 0.25rem;
	}
	nav a {
		padding: 0.6rem 0.75rem;
		border-radius: 8px;
		color: var(--muted);
		text-decoration: none;
	}
	nav a[aria-current] {
		color: var(--text);
		background: var(--surface);
	}
</style>
