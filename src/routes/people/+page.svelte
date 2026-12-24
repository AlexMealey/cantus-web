<script lang="ts">
	import { onMount } from 'svelte';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { joinLink } from '#lib/auth/links.js';
	import LinkBox from '#lib/ui/LinkBox.svelte';

	type Account = Schemas['Account'];
	type Role = Schemas['Role'];
	type Permission = Schemas['Permission'];

	const roles: Record<Role, { label: string; permissions: Permission[] }> = {
		listener: { label: 'Listener', permissions: ['download_offline', 'create_party'] },
		contributor: { label: 'Contributor', permissions: ['upload', 'download_offline', 'create_party'] },
		admin: { label: 'Administrator', permissions: [] }
	};
	const labels: Record<Permission, string> = {
		upload: 'Add music',
		edit_any: "Edit other people's music",
		delete_any: "Delete other people's music",
		merge: 'Combine duplicates',
		download_offline: 'Download for offline listening',
		create_party: 'Start listening parties',
		manage_users: 'Manage people'
	};
	const permissions = Object.entries(labels) as [Permission, string][];

	let users = $state.raw<Account[]>([]);
	let invites = $state.raw<Schemas['Invite'][]>([]);
	let role = $state<Role>('listener');
	let note = $state('');
	let days = $state(7);
	let created = $state.raw<{ link: string; label: string }>();
	let busy = $state(false);
	let error = $state('');

	const isAdmin = $derived(app.user?.role === 'admin');
	// The server enforces these rules; this only avoids offering what it would refuse.
	const mayGive = (r: Role) => isAdmin || (r !== 'admin' && roles[r].permissions.every((p) => app.can(p)));
	const mayManage = (u: Account) =>
		u.id !== app.user?.id && (isAdmin || (u.role !== 'admin' && u.permissions.every((p) => app.can(p))));

	async function load() {
		[users, invites] = await Promise.all([
			unwrap(app.api.GET('/api/v1/users')),
			unwrap(app.api.GET('/api/v1/invites'))
		]);
	}
	onMount(() => run(async () => {}));

	/** Does something, then shows the server's state, which also undoes a refused change on screen. */
	async function run(work: () => Promise<unknown>) {
		busy = true;
		error = '';
		try {
			await work();
		} catch (e) {
			error = messageOf(e);
		}
		try {
			await load();
		} catch (e) {
			error ||= messageOf(e);
		}
		busy = false;
	}

	const update = (user: Account, body: Schemas['UpdateUser']) =>
		run(() => unwrap(app.api.PATCH('/api/v1/users/{id}', { params: { path: { id: user.id } }, body })));

	const show = (token: string, label: string) =>
		(created = { link: joinLink(location.origin, app.server!.origin, token), label });

	const invite = () =>
		run(async () => {
			const { token } = await unwrap(
				app.api.POST('/api/v1/invites', { body: { role, note, expires_in_days: days } })
			);
			show(token, note.trim() ? `Invite link for ${note.trim()}` : 'Invite link');
			note = '';
		});

	const reset = (user: Account) =>
		run(async () => {
			const params = { path: { id: user.id } };
			const { token } = await unwrap(app.api.POST('/api/v1/users/{id}/reset-link', { params }));
			show(token, `Password reset link for ${user.username}, valid for one day`);
		});

	const cancel = (id: string) =>
		run(() => unwrap(app.api.DELETE('/api/v1/invites/{id}', { params: { path: { id } } })));

	const date = (seconds: number) => new Date(seconds * 1000).toLocaleDateString(undefined, { dateStyle: 'medium' });
	import Icon from '#lib/ui/Icon.svelte';
</script>

<main>
	<h1>People</h1>
	<p class="error" role="alert">{error}</p>
	{#if created}{#key created.link}<LinkBox {...created} />{/key}{/if}

	<section>
		<h2>Invite someone</h2>
		<form onsubmit={(e) => (e.preventDefault(), invite())}>
			<div class="field">
				<label for="note">Who is it for?</label>
				<input id="note" bind:value={note} maxlength="100" placeholder="Optional" />
			</div>
			<div class="row">
				<div class="field">
					<label for="role">Role</label>
					<select id="role" bind:value={role}>
						{#each Object.entries(roles) as [value, { label }] (value)}
							{#if mayGive(value as Role)}<option {value}>{label}</option>{/if}
						{/each}
					</select>
				</div>
				<div class="field">
					<label for="days">Expires after</label>
					<select id="days" bind:value={days}>
						<option value={1}>1 day</option>
						<option value={7}>7 days</option>
						<option value={30}>30 days</option>
					</select>
				</div>
			</div>
			<button disabled={busy}><Icon name="invite" size={20} />Create invite link</button>
		</form>
		{#if invites.length}
			<h3>Waiting for a reply</h3>
			<ul class="list">
				{#each invites as item (item.id)}
					<li>
						<div>
							{item.note || 'No name'}
							<small>{roles[item.role].label}, from {item.created_by}, until {date(item.expires_at)}</small>
						</div>
						<button class="quiet" disabled={busy} aria-label="Cancel invite for {item.note || 'no name'}" onclick={() => cancel(item.id)}>Cancel</button>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<section>
		<h2>Accounts</h2>
		{#each users as user (user.id)}
			<details class="card">
				<summary>
					{user.username}
					<small>{user.id === app.user?.id ? 'You, ' : ''}{roles[user.role].label}{user.disabled ? ', disabled' : ''}</small>
				</summary>
				<fieldset disabled={busy || !mayManage(user)}>
					<legend class="visually-hidden">Access for {user.username}</legend>
					<div class="field">
						<label for="role-{user.id}">Role</label>
						<select id="role-{user.id}" value={user.role}
							onchange={(e) => update(user, { role: e.currentTarget.value as Role, overrides: {} })}>
							{#each Object.entries(roles) as [value, { label }] (value)}
								{#if value === user.role || mayGive(value as Role)}<option {value}>{label}</option>{/if}
							{/each}
						</select>
					</div>
					{#if user.role === 'admin'}
						<p class="muted">Administrators can do everything.</p>
					{:else}
						{#each permissions as [permission, label] (permission)}
							<label class="check">
								<input type="checkbox" checked={user.permissions.includes(permission)} disabled={!app.can(permission)}
									onchange={(e) => update(user, { overrides: { ...user.overrides, [permission]: e.currentTarget.checked } })} />
								{label}
							</label>
						{/each}
					{/if}
					{#if mayManage(user)}
						<div class="row">
							{#if !user.disabled}
								<button type="button" class="quiet" onclick={() => reset(user)}>Create password reset link</button>
							{/if}
							<button type="button" class="quiet" onclick={() => update(user, { disabled: !user.disabled })}>
								{user.disabled ? 'Enable account' : 'Disable account'}
							</button>
						</div>
					{/if}
				</fieldset>
			</details>
		{/each}
	</section>
</main>
