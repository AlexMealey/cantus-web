<script lang="ts">
	import type { Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { names } from '#lib/format.js';
	import { party } from '#lib/party/party.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import FriendList from '#lib/ui/FriendList.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PartyButton from '#lib/ui/PartyButton.svelte';
	import InvitePeople from '#lib/ui/InvitePeople.svelte';
	import { nearby } from '#lib/party/nearby.svelte.js';
	import ScreenGuests from '#lib/ui/ScreenGuests.svelte';
	import RunningParties from '#lib/ui/RunningParties.svelte';

	type Member = Schemas['PartyMember'];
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
	{#if !party.id || party.along}
		<h1>Friends</h1>
		{#if party.along}
			<section class="card along" aria-label="Listening along">
				<div>
					<strong>Listening along with {now?.host.username}</strong>
					<p class="muted">{!party.connected ? 'Connecting…' : song ? `${song.title} · ${names(song.artists)}` : 'Waiting for the next song'}</p>
				</div>
				<button class="quiet" onclick={() => party.leave()}><Icon name="stop" size={20} />Stop listening along</button>
			</section>
		{/if}
		<FriendList />
		<h2>Listening parties</h2>
		<p class="muted">Everyone in a party hears the same song at the same moment, each on their own device.</p>
		<RunningParties />
		{#if nearby.all?.length === 0}<p>No party is running right now.</p>{/if}
		{#if app.can('create_party')}
			<p class="muted">{song ? 'A new party starts with your current queue.' : 'Start one, then choose the music.'} Everyone on this server can join it, unless you make it private.</p>
		{/if}
		<PartyButton />
	{:else if now?.kind === 'screen'}
		<h1>{now.name}</h1>
		{#if song}
			<p>Now playing: <a href="/playing">{song.title}</a> <span class="muted">· {names(song.artists)}</span></p>
		{:else}
			<p>Nothing is playing yet. Choose a song, album or playlist.</p>
		{/if}
		<p class="muted">
			{#if party.role === 'speaker'}This device plays the music.
			{:else if party.canControl}The music comes from the screen, and this device stays silent. Your buttons control the screen.
			{:else}Add songs to the queue of {now.host.username}’s screen: open a song’s menu and choose “Add to queue”.{/if}
		</p>
		{#if party.isHost}<ScreenGuests />{/if}
		<div class="row buttons">
			{#if party.role === 'remote'}<button class="quiet" onclick={() => party.leave()}><Icon name="leave" size={20} />{party.canControl ? 'Stop controlling' : 'Leave'}</button>{/if}
			{#if party.role === 'speaker'}
				<button class="quiet" onclick={() => party.stopSharing()}><Icon name="stop" size={20} />Stop sharing</button>
			{:else if party.isHost}
				<button class="quiet" onclick={() => ending?.showModal()}><Icon name="stop" size={20} />Turn the screen off</button>
			{/if}
		</div>
		{@render end('Turn the screen off?', 'The music stops there, and nobody can control it until it is shared again.', 'Turn off', 'Keep it on')}
	{:else if !now}
		<h1>Friends</h1>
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
			<label class="check">
				<input type="checkbox" bind:checked={() => now.private, (on) => party.manage({ type: 'set_private', private: on })} />
				<span>Private <small>Only invited people see the party. Who is in it can stay.</small></span>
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
		{#if party.isHost}<div class="invite"><InvitePeople invited={now.invited.map(({ id }) => id)} onchange={(id, on) => party.invite(id, on)} /></div>{/if}
		<div class="row pair">
			<button class="quiet" onclick={() => party.leave()}><Icon name="leave" size={20} />Leave</button>
			{#if party.isHost}<button class="quiet" onclick={() => ending?.showModal()}><Icon name="stop" size={20} />End for everyone</button>{/if}
		</div>
		{#if party.isHost && now.members.length > 1}
			<p class="muted">If you leave, someone who can control the music becomes the host. Otherwise it pauses.</p>
		{/if}
		{@render end('End the party?', 'The music stops for everyone in it.', 'End party', 'Keep listening')}
	{/if}
	{#if now && !party.along}
		<h2>Friends</h2>
		<FriendList />
	{/if}
</main>

{#snippet end(title: string, text: string, yes: string, no: string)}
	<dialog bind:this={ending} aria-labelledby="end-title">
		<h2 id="end-title">{title}</h2>
		<p>{text}</p>
		<div class="row pair">
			<button class="danger" onclick={() => (ending?.close(), party.manage({ type: 'end' }))}>{yes}</button>
			<button class="quiet" onclick={() => ending?.close()}>{no}</button>
		</div>
	</dialog>
{/snippet}

<style>
	.along {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		margin-top: 0;
	}
	.along p {
		margin: 0;
	}
	.invite,
	.buttons {
		margin-block: 1.5rem;
	}
	.check small {
		display: block;
	}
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
		background-color: var(--well);
	}
</style>
