<script lang="ts">
	import { app } from '#lib/app.svelte.js';
	import { identify, messageOf, publicApi, unwrap, type Schemas } from '#lib/api/client.js';
	import { deviceName } from '#lib/auth/device.js';
	import { signedIn } from '#lib/auth/session.js';
	import { serverOrigin } from '#lib/servers/address.js';
	import { forgetServer, saveServer } from '#lib/servers/db.js';
	import Logo from './Logo.svelte';
	import Password from './Password.svelte';
	import Username from './Username.svelte';

	let address = $state('');
	let setupToken = $state('');
	let username = $state('');
	let password = $state('');
	let busy = $state(false);
	let error = $state('');
	let info = $state<Schemas['ServerInfo']>();

	// A saved server may still be waiting for its first administrator.
	$effect(() => {
		const server = app.server;
		if (server && info?.id !== server.id) {
			identify(server.origin).then(
				(found) => (info = found),
				(e) => (error = messageOf(e))
			);
		}
	});

	async function submit(event: SubmitEvent, work: () => Promise<void>) {
		event.preventDefault();
		busy = true;
		error = '';
		try {
			await work();
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}

	async function connect() {
		const origin = serverOrigin(address);
		info = await identify(origin);
		await saveServer({ id: info.id, name: info.name, origin });
	}

	async function signIn() {
		const { id, name, origin } = app.server!;
		const api = publicApi(origin);
		const body = { username, password, device_name: deviceName() };
		const tokens = await unwrap(
			info?.setup_required
				? api.POST('/api/v1/setup', { body: { ...body, setup_token: setupToken } })
				: api.POST('/api/v1/auth/login', { body })
		);
		await signedIn({ id, name, origin }, tokens);
	}

	async function changeServer() {
		const { id, origin } = app.server!;
		address = origin;
		error = '';
		info = undefined;
		await forgetServer(id);
	}
</script>

<main class="narrow glow">
	<div class="logo"><Logo size={88} /></div>
	{#if app.server}
		<h1>{app.server.name}</h1>
		<form onsubmit={(e) => submit(e, signIn)}>
			{#if info?.setup_required}
				<p>This server is new. Create its administrator account.</p>
				<div class="field">
					<label for="setup">Setup token</label>
					<input id="setup" bind:value={setupToken} required autocomplete="off" spellcheck="false" aria-describedby="setup-hint" />
					<small id="setup-hint">It is in the server's log.</small>
				</div>
			{/if}
			<Username bind:value={username} isNew={info?.setup_required} />
			<Password bind:value={password} isNew={info?.setup_required} />
			<button disabled={busy}>{info?.setup_required ? 'Create account' : 'Sign in'}</button>
		</form>
		<p><button type="button" class="link" onclick={changeServer}>Use another server</button></p>
	{:else}
		<h1>Cantus</h1>
		<form onsubmit={(e) => submit(e, connect)} novalidate>
			<div class="field">
				<label for="address">Server address</label>
				<input id="address" bind:value={address} placeholder="music.example.com" inputmode="url" autocomplete="url"
					autocapitalize="none" spellcheck="false" />
			</div>
			<button disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>
		</form>
	{/if}
	<p class="error" role="alert">{error || app.error}</p>
</main>

<style>
	.logo {
		margin-bottom: 1.5rem;
	}
</style>
