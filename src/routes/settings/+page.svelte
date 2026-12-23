<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { signOut } from '#lib/auth/session.js';
	import Password from '#lib/ui/Password.svelte';

	let devices = $state.raw<Schemas['Device'][]>([]);
	let current = $state('');
	let next = $state('');
	let busy = $state(false);
	let error = $state('');
	let status = $state('');

	const load = async () => (devices = await unwrap(app.api.GET('/api/v1/me/devices')));
	onMount(() => run(load));

	async function run(work: () => Promise<unknown>) {
		busy = true;
		error = status = '';
		try {
			await work();
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}

	const changePassword = () =>
		run(async () => {
			await unwrap(app.api.PUT('/api/v1/me/password', { body: { current_password: current, new_password: next } }));
			current = next = '';
			status = 'Password changed. Your other devices were signed out.';
			await load();
		});

	const remove = (id: string) =>
		run(async () => {
			await unwrap(app.api.DELETE('/api/v1/me/devices/{id}', { params: { path: { id } } }));
			await load();
		});

	const leave = () =>
		run(async () => {
			await signOut(app.server!);
			await goto('/');
		});

	const date = (seconds: number) => new Date(seconds * 1000).toLocaleDateString(undefined, { dateStyle: 'medium' });
</script>

<main>
	<h1>Settings</h1>
	<p class="muted">Signed in as {app.user?.username} on {app.server?.origin}</p>
	<p class="error" role="alert">{error}</p>
	<p role="status">{status}</p>

	<section>
		<h2>Devices</h2>
		<ul class="list">
			{#each devices as device (device.id)}
				<li>
					<div>
						{device.device_name}
						<small>{device.current ? 'This device' : `Last used ${date(device.last_used_at)}`}</small>
					</div>
					{#if !device.current}
						<button class="quiet" disabled={busy} aria-label="Sign out {device.device_name}" onclick={() => remove(device.id)}>Sign out</button>
					{/if}
				</li>
			{/each}
		</ul>
		<button class="quiet" disabled={busy} onclick={leave}>Sign out of this device</button>
	</section>

	<section>
		<h2>Password</h2>
		<form onsubmit={(e) => (e.preventDefault(), changePassword())}>
			<input type="text" hidden autocomplete="username" value={app.user?.username} />
			<Password id="current" label="Current password" bind:value={current} />
			<Password id="next" label="New password" bind:value={next} isNew />
			<button disabled={busy}>Change password</button>
		</form>
	</section>
</main>
