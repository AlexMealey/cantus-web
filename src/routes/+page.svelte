<script lang="ts">
	import { onMount } from 'svelte';
	import { identify } from '#lib/api/client.js';
	import { serverOrigin } from '#lib/servers/address.js';
	import { currentServer, forgetServer, saveServer, type SavedServer } from '#lib/servers/db.js';

	let ready = $state(false);
	let server = $state<SavedServer>();
	let address = $state('');
	let busy = $state(false);
	let error = $state('');

	const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

	onMount(async () => {
		try {
			server = await currentServer();
		} catch (e) {
			error = `This browser is blocking saved data: ${message(e)}`;
		}
		ready = true;
	});

	async function connect(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = '';
		try {
			const origin = serverOrigin(address);
			const { id, name } = await identify(origin);
			await saveServer({ id, name, origin });
			server = await currentServer();
		} catch (e) {
			error = message(e);
		}
		busy = false;
	}

	async function disconnect() {
		if (!server) return;
		address = server.origin;
		await forgetServer(server.id);
		server = undefined;
	}
</script>

<main>
	{#if ready && server}
		<h1>{server.name}</h1>
		<p class="muted">Connected to {server.origin}</p>
		<button class="quiet" onclick={disconnect}>Use another server</button>
	{:else if ready}
		<h1>Cantus</h1>
		<form onsubmit={connect} novalidate>
			<label for="address">Server address</label>
			<input
				id="address"
				bind:value={address}
				placeholder="music.example.com"
				inputmode="url"
				autocomplete="url"
				autocapitalize="none"
				spellcheck="false"
				aria-invalid={!!error}
				aria-describedby="error"
			/>
			<button disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>
		</form>
	{/if}
	<p id="error" role="alert">{error}</p>
</main>

<style>
	main {
		max-width: 26rem;
		margin: 0 auto;
		padding: 20vh 1.25rem 2rem;
		overflow-wrap: anywhere;
	}
	h1 {
		margin: 0 0 1rem;
		font-size: 2rem;
		line-height: 1.2;
	}
	form {
		display: grid;
		gap: 0.75rem;
	}
	.muted {
		color: var(--muted);
	}
	#error {
		color: var(--danger);
	}
</style>
