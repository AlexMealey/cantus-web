<script lang="ts">
	import { onMount } from 'svelte';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { lookup } from '#lib/lookup.svelte.js';

	/** Nothing until it is loaded */
	let saved = $state.raw<Schemas['LookupSettings']>();
	let contact = $state('');
	let busy = $state(false);
	let error = $state('');
	let status = $state('');

	onMount(() =>
		run(async () => {
			saved = await unwrap(app.api.GET('/api/v1/settings/lookup'));
			contact = saved.contact ?? '';
		})
	);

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

	const save = (enabled: boolean) =>
		run(async () => {
			saved = await unwrap(app.api.PUT('/api/v1/settings/lookup', { body: { enabled, contact } }));
			contact = saved.contact ?? '';
			lookup.enabled = saved.enabled;
			status = saved.enabled ? 'Online lookups are on.' : 'Online lookups are off.';
		});

	/** The switch only moves once the server agrees. */
	async function toggle(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		await save(input.checked);
		input.checked = !!saved?.enabled;
	}
</script>

<p>Finds album details, covers, genres and lyrics on <a href="https://musicbrainz.org" target="_blank" rel="noreferrer">MusicBrainz</a>, the <a href="https://coverartarchive.org" target="_blank" rel="noreferrer">Cover Art Archive</a> and <a href="https://lrclib.net" target="_blank" rel="noreferrer">LRCLIB</a>. They are public and need no account or API key.</p>
<form onsubmit={(e) => (e.preventDefault(), save(!!saved?.enabled))}>
	<label class="check">
		<input type="checkbox" role="switch" aria-describedby="lookup-hint" disabled={!saved || busy} checked={!!saved?.enabled} onchange={toggle} />
		Look up music online
	</label>
	<small id="lookup-hint">While this is on, your server sends them the titles, artists and lengths of all music that anyone adds. Nothing is sent while it is off.</small>
	<div class="field">
		<label for="contact">Contact address</label>
		<input id="contact" bind:value={contact} disabled={!saved} placeholder="Email or web address" autocomplete="off" aria-describedby="contact-hint" />
		<small id="contact-hint">Needed to turn this on. These services want to know whom to contact about an app’s requests, so they receive this address with each one.</small>
	</div>
	{#if saved && contact.trim() !== (saved.contact ?? '') && (saved.enabled || saved.contact)}
		<button disabled={busy}>Save address</button>
	{/if}
</form>
<p class="error" role="alert">{error}</p>
<p role="status">{status}</p>

<style>
	.field {
		max-width: 26rem;
		margin-top: 1.25rem;
	}
</style>
