<script lang="ts">
	import { goto } from '$app/navigation';
	import { app } from '#lib/app.svelte.js';
	import { nearby } from '#lib/party/nearby.svelte.js';
	import { party } from '#lib/party/party.svelte.js';
	import Icon from './Icon.svelte';
	import IconButton from './IconButton.svelte';

	// One at a time is enough of an interruption.
	const invitation = $derived(party.id ? undefined : nearby.invitations[0]);
</script>

{#if invitation}
	{@render notice(invitation)}
{/if}

{#snippet notice({ id, host, kind, name }: NonNullable<typeof invitation>)}
	<section aria-label="Invitation">
		<Icon name={kind === 'screen' ? 'screen' : 'party'} />
		<p>
			{#if kind === 'screen'}{host.username} lets you add music on “{name}”.{:else}{host.username} invites you to listen together.{/if}
		</p>
		<div>
			<button onclick={() => {
				party.join(app.server!, app.user!, id);
				void goto('/friends');
			}}>{kind === 'screen' ? 'Open' : 'Join'}</button>
			<IconButton label="Dismiss" icon="remove" onclick={() => nearby.dismiss(id)} />
		</div>
	</section>
{/snippet}

<style>
	section {
		display: flex;
		align-items: center;
		gap: 0.5rem 0.9rem;
		width: fit-content;
		max-width: min(44rem, 100% - 2rem);
		margin: 0.75rem auto 0;
		padding: 0.6rem 0.75rem 0.6rem 1.25rem;
		border: 1px solid var(--accent);
		border-radius: var(--radius);
		background: var(--surface);
	}
	p {
		flex: 1;
		min-width: 0;
		margin: 0;
	}
	div {
		display: flex;
		flex-shrink: 0;
		gap: 0.5rem;
	}
</style>
