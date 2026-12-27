<script lang="ts">
	import { page } from '$app/state';
	import { count } from '#lib/format.js';
	import { party } from '#lib/party/party.svelte.js';
	import Icon, { type IconName } from './Icon.svelte';
	import IconButton from './IconButton.svelte';

	const others = $derived((party.state?.members.length ?? 1) - 1);
	const name = $derived(party.state?.name ?? '…');
	const connecting = $derived(party.connected ? '' : ': connecting…');

	const look = $derived.by((): { icon: IconName; text: string; href?: string } => {
		if (party.role === 'speaker') return { icon: 'screen', text: `This device is the screen “${name}”`, href: '/record' };
		if (party.role === 'remote') {
			const lost = party.connected && !party.state?.speaker ? ': the screen is not connected' : connecting;
			return { icon: 'screen', text: `${party.canControl ? 'Controlling' : 'Adding to'} “${name}”${lost}` };
		}
		if (party.away) return { icon: 'headphones', text: 'Paused on this device.' };
		if (party.along) return { icon: 'headphones', text: `Listening with ${party.state?.host.username}${connecting}` };
		if (!party.connected) return { icon: 'party', text: 'Listening party: connecting…' };
		return { icon: 'party', text: `Listening party${others ? ` with ${count(others, 'other')}` : ': nobody else is here yet'}` };
	});
	/** The friends page has a card that says the same. */
	const shown = $derived(party.id && !(party.along && !party.away && page.route.id === '/friends'));
</script>

{#if shown}
	<div class="pill" role="status">
		<a href={look.href ?? '/friends'}><Icon name={look.icon} size={20} /><span>{look.text}</span></a>
		{#if party.away}
			<button class="link" onclick={() => party.comeBack()}>Listen again</button>
		{:else if party.along}
			<IconButton label="Stop listening along" icon="stop" class="bare" onclick={() => party.leave()} />
		{/if}
	</div>
{/if}

<style>
	.pill {
		display: flex;
		width: fit-content;
		max-width: calc(100% - 2rem);
		margin: 0.75rem auto 0;
		border-radius: var(--pill);
		background: var(--fill);
		box-shadow: var(--edge);
	}
	/* Everything but the button is the link. */
	a {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-width: 0;
		min-height: var(--control);
		padding: 0 1.25rem;
		border-radius: inherit;
		color: var(--text);
		font-weight: 500;
		text-decoration: none;
	}
	a:not(:only-child) {
		padding-right: 0.5rem;
	}
	a :global(svg) {
		flex-shrink: 0;
		color: var(--accent);
	}
	span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.link {
		flex-shrink: 0;
		padding: 0 1.25rem 0 0.5rem;
		border-radius: var(--pill);
	}
	@media (hover: hover) {
		a:hover {
			background: #ffffff1a;
		}
	}
</style>
