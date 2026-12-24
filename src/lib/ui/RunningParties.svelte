<script lang="ts">
	import { onMount } from 'svelte';
	import { unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { count, names } from '#lib/format.js';
	import { party } from '#lib/party/party.svelte.js';

	let { onlist }: { onlist?: (parties: number) => void } = $props();
	let parties = $state.raw<Schemas['PartySummary'][]>([]);
	const others = $derived(parties.filter(({ id }) => id !== party.id));

	async function load() {
		if (document.hidden) return;
		// Nobody is told about a failure: the next try follows soon.
		parties = await unwrap(app.api.GET('/api/v1/parties')).catch(() => []);
		onlist?.(parties.length);
	}
	onMount(() => {
		void load();
		const timer = setInterval(load, 10_000);
		return () => clearInterval(timer);
	});
</script>

<svelte:document onvisibilitychange={load} />

{#each others as { id, host, listeners, song } (id)}
	<section class="feature" aria-label="Party of {host.username}">
		<div>
			<strong>{host.username} is listening{listeners > 1 ? ` with ${count(listeners - 1, 'other')}` : ''}</strong>
			{#if song}<p>{song.title} · {names(song.artists)}</p>{/if}
		</div>
		<button onclick={() => party.join(app.server!, app.user!, id)}>Join</button>
	</section>
{/each}

<style>
	section {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		max-width: 44rem;
		margin: 0 0 1rem;
		padding: 1.1rem 1.5rem;
	}
	div {
		min-width: 0;
	}
	strong {
		font-weight: 600;
	}
	p {
		margin: 0.15rem 0 0;
	}
	button {
		flex-shrink: 0;
		background: var(--on-feature);
		color: var(--text);
	}
</style>
