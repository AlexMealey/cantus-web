<script lang="ts">
	import type { Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { names } from '#lib/format.js';
	import { party } from '#lib/party/party.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import PartyButton from '#lib/ui/PartyButton.svelte';
	import RunningParties from '#lib/ui/RunningParties.svelte';

	type Member = Schemas['PartyMember'];
	let running = $state<number>();
	let ending = $state<HTMLDialogElement>();

	const now = $derived(party.state);
	const song = $derived(player.current);
	const roleOf = (member: Member) => {
		if (member.id === now?.host.id) return 'host';
		return member.can_control ? 'control' : 'listen';
	};
	const roles = { host: 'Host', control: 'Can control', listen: 'Listens' };

	function setRole({ id }: Member, role: string) {
		if (role === 'host') party.manage({ type: 'make_host', user_id: id });
		else party.manage({ type: 'allow', user_id: id, allowed: role === 'control' });
	}
</script>

<main>
	{#if !party.id}
		<h1>Listen together</h1>
		<p class="muted">Everyone in a party hears the same song at the same moment, each on their own device.</p>
		<RunningParties onlist={(parties) => (running = parties)} />
		{#if running === 0}<p>No party is running right now.</p>{/if}
		{#if app.can('create_party')}
			<p class="muted">{song ? 'A new party starts with your current queue.' : 'Start one, then choose the music.'} Everyone on this server can join it.</p>
		{/if}
		<PartyButton />
	{:else if !now}
		<h1>Listen together</h1>
		<p role="status">Connecting…</p>
		<button class="quiet" onclick={() => party.leave()}>Cancel</button>
	{:else}
		<h1>{party.isHost ? 'Your party' : `${now.host.username}’s party`}</h1>
		{#if song}
			<p>Now playing: <a href="/playing">{song.title}</a> <span class="muted">· {names(song.artists)}</span></p>
		{:else if party.canControl}
			<p>Nothing is playing yet. Choose a song, album or playlist, and it plays for everyone.</p>
		{:else}
			<p>Nothing is playing yet.</p>
		{/if}
		{#if !party.canControl}<p class="muted">{now.host.username} decides who can choose the music.</p>{/if}

		<h2>People</h2>
		{#if party.isHost}
			<label class="check">
				<input type="checkbox" bind:checked={() => now.everyone_controls, (allowed) => party.manage({ type: 'allow_everyone', allowed })} />
				Everyone can control the music
			</label>
		{/if}
		<ul class="list">
			{#each now.members as member (member.id)}
				<li>
					<div>
						{member.username}{member.id === app.user?.id ? ' (you)' : ''}
						{#if !member.connected}<small>Reconnecting…</small>{/if}
					</div>
					{#if party.isHost && member.id !== app.user?.id}
						<select aria-label="Role of {member.username}" bind:value={() => roleOf(member), (role) => setRole(member, role)}>
							<option value="listen" disabled={now.everyone_controls}>{roles.listen}</option>
							<option value="control">{roles.control}</option>
							<option value="host">{roles.host}</option>
						</select>
					{:else}
						<span class="muted">{roles[roleOf(member)]}</span>
					{/if}
				</li>
			{/each}
		</ul>
		<div class="row">
			<button class="quiet" onclick={() => party.leave()}>Leave</button>
			{#if party.isHost}<button class="quiet" onclick={() => ending?.showModal()}>End for everyone</button>{/if}
		</div>
		{#if party.isHost && now.members.length > 1}
			<p class="muted">If you leave, someone who can control the music becomes the host. Otherwise it pauses.</p>
		{/if}
		<dialog bind:this={ending} aria-labelledby="end-title">
			<h2 id="end-title">End the party?</h2>
			<p>The music stops for everyone in it.</p>
			<div class="row">
				<button class="danger" onclick={() => (ending?.close(), party.manage({ type: 'end' }))}>End party</button>
				<button class="quiet" onclick={() => ending?.close()}>Keep listening</button>
			</div>
		</dialog>
	{/if}
</main>

<style>
	h2 {
		margin-top: 2rem;
	}
	.check {
		margin-bottom: 1rem;
	}
	.list li {
		padding-right: 1.25rem;
	}
	.list div {
		min-width: 0;
	}
	select {
		flex-shrink: 0;
		background-color: var(--bg);
	}
</style>
