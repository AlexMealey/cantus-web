<script lang="ts">
	import { goto } from '$app/navigation';
	import type { Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { count, names } from '#lib/format.js';
	import { nearby } from '#lib/party/nearby.svelte.js';
	import { party } from '#lib/party/party.svelte.js';

	const mine = ({ host }: Schemas['PartySummary']) => host.id === app.user?.id;
</script>

{#snippet song({ song }: Schemas['PartySummary'])}
	{#if song}<p>{song.title} · {names(song.artists)}</p>{/if}
{/snippet}

{#each nearby.parties as one (one.id)}
	<section class="feature" aria-label="Party of {one.host.username}">
		<div>
			<strong>{one.host.username} is listening{one.listeners > 1 ? ` with ${count(one.listeners - 1, 'other')}` : ''}</strong>
			{@render song(one)}
		</div>
		<button onclick={() => party.join(app.server!, app.user!, one.id)}>Join</button>
	</section>
{/each}
{#each nearby.screens as one (one.id)}
	<section class="feature" aria-label="Screen {one.name}">
		<div>
			<strong>{mine(one) ? one.name : `${one.name} of ${one.host.username}`}</strong>
			{@render song(one)}
		</div>
		<button onclick={() => {
			party.join(app.server!, app.user!, one.id);
			void goto('/friends');
		}}>{mine(one) ? 'Control' : 'Add music'}</button>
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
