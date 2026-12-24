<script lang="ts">
	import { onMount } from 'svelte';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { names } from '#lib/format.js';
	import Cover from '#lib/ui/Cover.svelte';

	const name = $derived(app.user?.username ?? '');
	let releases = $state.raw<Schemas['Release'][]>([]);
	let total = $state<number>();
	let busy = $state(false);
	let error = $state('');

	async function load() {
		busy = true;
		error = '';
		try {
			const query = { offset: releases.length, limit: 60 };
			const page = await unwrap(app.api.GET('/api/v1/releases', { params: { query } }));
			// An album added meanwhile moves the others along.
			const known = new Set(releases.map((release) => release.id));
			releases = [...releases, ...page.items.filter((release) => !known.has(release.id))];
			total = page.total;
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}
	onMount(load);
</script>

<main class="wide glow">
	<div class="row top">
		<span class="avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
		<span>{app.server?.name}</span>
	</div>
	<h1>Hi, {name}</h1>
	{#if total === 0}
		<div class="feature">
			<h2>Your music starts here</h2>
			{#if app.can('upload')}
				<p>Add songs and albums from this device.</p>
				<a class="button" href="/upload">Add music</a>
			{:else}
				<p>Songs and albums will appear here once someone adds them.</p>
			{/if}
		</div>
	{/if}
	<p class="error" role="alert">{error}</p>
	{#if error && total === undefined}
		<button class="quiet" onclick={load}>Try again</button>
	{/if}
	{#if releases.length}
		<h2 class="albums">Albums</h2>
		<ul>
			{#each releases as release (release.id)}
				<li>
					<a href="/album/{release.id}">
						<Cover id={release.cover_id} />
						<strong>{release.title}</strong>
						<small>{names(release.artists)}</small>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
	{#if total && releases.length < total}
		<button class="quiet" disabled={busy} onclick={load}>Show more</button>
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
		background: var(--surface);
		font-size: 1.35rem;
	}
	/* The server name sits over the brightest light. */
	.top span:last-child {
		padding: 0.4rem 0.9rem;
		border-radius: 20px;
		background: #08080db3;
	}
	@media (width >= 800px) {
		.top span:last-child {
			display: none; /* The sidebar shows it. */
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
	.albums {
		margin-top: 2rem;
	}
	ul {
		list-style: none;
		margin: 0 0 1.5rem;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
		gap: 1.5rem 1rem;
	}
	li a {
		display: grid;
		gap: 0.1rem;
		border-radius: 20px;
		color: inherit;
		text-decoration: none;
	}
	strong {
		margin-top: 0.5rem;
		font-weight: 500;
	}
</style>
