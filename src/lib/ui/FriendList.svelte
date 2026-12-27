<script lang="ts">
	import { onMount } from 'svelte';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { names } from '#lib/format.js';
	import { party } from '#lib/party/party.svelte.js';
	import { presence } from '#lib/party/presence.js';
	import Cover from './Cover.svelte';
	import Icon from './Icon.svelte';

	type Friend = Schemas['Friend'];
	const EVERY = 5000;

	let all = $state.raw<Schemas['Friends']>();
	let error = $state('');
	let busy = $state(false);

	const rank = ({ listening }: Friend) => (listening?.playing ? 0 : listening ? 1 : 2);
	const friends = $derived([...(all?.friends ?? [])].sort((a, b) => rank(a) - rank(b)));

	async function load() {
		if (document.hidden) return;
		try {
			const found = await unwrap(app.api.GET('/api/v1/friends'));
			// An answer from before the switch was used would turn it back for a moment.
			if (!busy) all = found;
			error = '';
		} catch (e) {
			error = messageOf(e);
		}
	}
	onMount(() => {
		const timer = setInterval(load, EVERY);
		return () => clearInterval(timer);
	});
	// At first, and at once after joining and leaving
	$effect(() => {
		if (party.connected || !party.id) void load();
	});

	async function setSharing(sharing: boolean) {
		busy = true;
		all = { ...all!, sharing };
		let problem = '';
		try {
			await unwrap(app.api.PUT('/api/v1/me/sharing', { body: { sharing } }));
			if (sharing) presence.repeat();
		} catch (e) {
			problem = messageOf(e);
		}
		busy = false;
		await load();
		error ||= problem;
	}

	async function join({ id, listening }: Friend) {
		busy = true;
		error = '';
		try {
			const there = listening?.party?.id ?? (await unwrap(app.api.POST('/api/v1/friends/{id}/along', { params: { path: { id } } }))).id;
			party.join(app.server!, app.user!, there);
		} catch (e) {
			error = messageOf(e);
			// They stopped just now.
			if ((e as { code?: string }).code === 'not_found') error = 'They are not listening to anything any more.';
		}
		busy = false;
	}

	/** What they do, besides the song */
	function doing({ listening }: Friend) {
		if (!listening) return 'Not listening right now';
		const { party: place, playing } = listening;
		if (place?.kind === 'along') return `Listening along with ${place.host.id === app.user?.id ? 'you' : place.host.username}`;
		if (place) return 'In a listening party';
		return playing ? 'Listening now' : 'Paused';
	}
	const together = ({ id, listening }: Friend) =>
		!!party.id && (listening?.party?.id === party.id || (party.along && party.state?.host.id === id));
	const inParty = ({ listening }: Friend) => listening?.party?.kind === 'party';
	const mine = ({ listening }: Friend) => listening?.party?.host.id === app.user?.id && listening?.party?.kind === 'along';
</script>

<p class="error" role="alert">{error}</p>
{#if all}
	<ul class="list" aria-label="Friends">
		{#each friends as friend (friend.id)}
			<li aria-label={friend.username}>
				<span class="art">
					{#if friend.listening}<Cover id={friend.listening.song.album.cover_id} />{:else}<span class="letter" aria-hidden="true">{friend.username.charAt(0).toUpperCase()}</span>{/if}
				</span>
				<div>
					<strong>{friend.username}</strong>
					{#if friend.listening}<span class="song">{friend.listening.song.title} · {names(friend.listening.song.artists)}</span>{/if}
					<small>{doing(friend)}</small>
				</div>
				{#if together(friend)}
					<span class="muted">Together</span>
				{:else if friend.listening && !mine(friend)}
					<button class="quiet" disabled={busy} aria-label="{inParty(friend) ? 'Join party with' : 'Listen along with'} {friend.username}" onclick={() => join(friend)}>
						<Icon name="headphones" size={20} />{inParty(friend) ? 'Join' : 'Listen'}<span class="long">{inParty(friend) ? 'party' : 'along'}</span>
					</button>
				{/if}
			</li>
		{:else}
			<li class="muted">Nobody else has an account on this server yet.</li>
		{/each}
	</ul>
	<label class="check">
		<input type="checkbox" role="switch" disabled={busy} bind:checked={() => all!.sharing, (on) => void setSharing(on)} />
		<span>Share what I listen to <small>{all.sharing ? 'Everyone on this server can see your current song and listen along.' : 'Nobody sees your songs or can listen along. Listening parties still work.'}</small></span>
	</label>
	{#if all.followers.length}
		<p role="status">{names(all.followers.map(({ id, username }) => ({ id, name: username })))} {all.followers.length > 1 ? 'listen' : 'listens'} along with you.</p>
	{/if}
{/if}

<style>
	li {
		justify-content: flex-start !important;
		padding: 0.75rem 1rem !important;
	}
	.art {
		--cover-radius: 12px;
		flex-shrink: 0;
		width: 52px;
	}
	.letter {
		display: grid;
		place-items: center;
		aspect-ratio: 1;
		border-radius: 50%;
		background: var(--raised);
		font-weight: 600;
	}
	div {
		flex: 1;
		min-width: 0;
	}
	strong {
		font-weight: 600;
	}
	.song {
		display: block;
	}
	/* The gap between words, not the one after the icon */
	.long {
		margin-left: -0.35rem;
	}
	.check {
		margin-top: 1rem;
	}
	.check small {
		display: block;
	}
	@media (width < 480px) {
		.long {
			display: none;
		}
		li button {
			padding-inline: 1rem;
		}
	}
</style>
