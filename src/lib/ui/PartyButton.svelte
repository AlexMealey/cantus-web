<script lang="ts">
	import { goto } from '$app/navigation';
	import { messageOf } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { party } from '#lib/party/party.svelte.js';
	import { menu } from './menu.svelte.js';

	let busy = $state(false);

	async function start() {
		busy = true;
		try {
			await party.start(app.server!, app.user!);
			await goto('/party');
		} catch (error) {
			menu.say(messageOf(error));
		}
		busy = false;
	}
</script>

{#if !party.id && app.can('create_party')}
	<button class="quiet" disabled={busy} onclick={start}>Start a listening party</button>
{/if}

<style>
	button {
		margin-top: 1rem;
	}
</style>
