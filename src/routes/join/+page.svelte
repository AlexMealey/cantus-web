<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { ApiError, identify, messageOf, publicApi, unwrap, type Schemas } from '#lib/api/client.js';
	import { deviceName } from '#lib/auth/device.js';
	import { parseJoinLink } from '#lib/auth/links.js';
	import { signedIn } from '#lib/auth/session.js';
	import Logo from '#lib/ui/Logo.svelte';
	import Password from '#lib/ui/Password.svelte';
	import Username from '#lib/ui/Username.svelte';

	let link = $state.raw<{ origin: string; token: string }>();
	let server = $state.raw<Schemas['ServerInfo']>();
	let info = $state.raw<Schemas['LinkInfo']>();
	let username = $state('');
	let password = $state('');
	let busy = $state(false);
	let error = $state('');

	async function open() {
		link = server = info = undefined;
		error = '';
		try {
			const parsed = parseJoinLink(location.hash);
			server = await identify(parsed.origin);
			info = await unwrap(
				publicApi(parsed.origin).POST('/api/v1/links/inspect', { body: { token: parsed.token } })
			);
			link = parsed;
		} catch (e) {
			error = messageOf(e);
		}
	}
	onMount(open);

	async function accept(event: SubmitEvent) {
		event.preventDefault();
		if (!link || !server || !info) return;
		busy = true;
		error = '';
		try {
			const tokens = await unwrap(
				publicApi(link.origin).POST('/api/v1/links/accept', {
					body: {
						token: link.token,
						username: info.kind === 'invite' ? username : null,
						password,
						device_name: deviceName()
					}
				})
			);
			await signedIn({ id: server.id, name: server.name, origin: link.origin }, tokens);
			await goto('/', { replaceState: true });
		} catch (e) {
			error = messageOf(e);
			if (e instanceof ApiError && e.code === 'link_invalid') info = undefined;
		}
		busy = false;
	}
</script>

<svelte:window onhashchange={open} />

<main class="narrow glow">
	<div class="logo"><Logo size={88} /></div>
	{#if server && link && info}
		<h1>{info.kind === 'invite' ? `Join ${server.name}` : 'Choose a new password'}</h1>
		<p class="muted">
			{info.kind === 'invite' ? `You are invited as a ${info.role}` : `For ${info.username}`} on {new URL(link.origin).host}.
		</p>
		<form onsubmit={accept}>
			{#if info.kind === 'invite'}<Username bind:value={username} isNew />{/if}
			<Password bind:value={password} isNew />
			<button disabled={busy}>{info.kind === 'invite' ? 'Create account' : 'Save password'}</button>
		</form>
	{:else if error}
		<h1>This link did not open</h1>
	{:else}
		<p role="status">Opening your link…</p>
	{/if}
	<p class="error" role="alert">{error}</p>
	{#if error && !info}<p><a href="/">Go to Cantus</a></p>{/if}
</main>

<style>
	.logo {
		margin-bottom: 1.5rem;
	}
</style>
