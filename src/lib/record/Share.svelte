<script lang="ts">
	import { messageOf } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { party } from '#lib/party/party.svelte.js';
	import { screenName } from '#lib/party/screen.js';
	import InvitePeople from '#lib/ui/InvitePeople.svelte';
	import ScreenGuests from '#lib/ui/ScreenGuests.svelte';

	let { onclose }: { onclose: () => void } = $props();
	let dialog = $state<HTMLDialogElement>();
	let name = $state(screenName());
	let invited = $state.raw<string[]>([]);
	let busy = $state(false);
	let error = $state('');
	$effect(() => dialog?.showModal());

	async function start() {
		busy = true;
		error = '';
		try {
			await party.share(app.server!, app.user!, name.trim(), invited);
			dialog?.close();
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}
</script>

<dialog bind:this={dialog} aria-labelledby="share-title" {onclose}>
	{#if party.role === 'speaker'}
		<h2 id="share-title">“{party.state?.name ?? name}” is shared</h2>
		<p>Open Cantus on your phone and choose “Control” on Home.</p>
		<ScreenGuests />
		<div class="row pair">
			<button onclick={() => dialog?.close()}>Done</button>
			<button class="quiet" onclick={() => (party.stopSharing(), dialog?.close())}>Stop sharing</button>
		</div>
	{:else}
		<h2 id="share-title">Use as a screen</h2>
		<p>This device keeps playing, and you choose the music from your phone. People you invite can add songs.</p>
		{#if party.id}
			<p>Leave the party or screen you are in first.</p>
			<button class="quiet" onclick={() => dialog?.close()}>Close</button>
		{:else}
			<form onsubmit={(e) => (e.preventDefault(), start())}>
				<div class="field"><label for="screen-name">Name</label><input id="screen-name" bind:value={name} required maxlength="60" /></div>
				<InvitePeople {invited} onchange={(id, on) => (invited = on ? [...invited, id] : invited.filter((other) => other !== id))} />
				<p class="error" role="alert">{error}</p>
				<div class="row pair">
					<button disabled={busy}>Share screen</button>
					<button type="button" class="quiet" onclick={() => dialog?.close()}>Cancel</button>
				</div>
			</form>
		{/if}
	{/if}
</dialog>

<style>
	#screen-name {
		background: var(--well);
	}
	.row {
		margin-top: 1rem;
	}
</style>
