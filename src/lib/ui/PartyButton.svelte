<script lang="ts">
	import { goto } from '$app/navigation';
	import { messageOf } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { party } from '#lib/party/party.svelte.js';
	import Icon from './Icon.svelte';
	import IconButton from './IconButton.svelte';
	import InvitePeople from './InvitePeople.svelte';

	/** Only an icon. During a party it leads there. */
	let { compact = false }: { compact?: boolean } = $props();
	let dialog = $state<HTMLDialogElement>();
	let open = $state(false);
	let secret = $state(false);
	let invited = $state.raw<string[]>([]);
	let busy = $state(false);
	let error = $state('');

	function ask() {
		[open, secret, invited, error] = [true, false, [], ''];
		dialog?.showModal();
	}

	async function start() {
		busy = true;
		error = '';
		try {
			await party.start(app.server!, app.user!, { private: secret, invited });
			dialog?.close();
			await goto('/friends');
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}
</script>

{#if party.id}
	{#if compact}<IconButton label="Go to the party" icon="party" class="bare on" href="/friends" />{/if}
{:else if app.can('create_party')}
	{#if compact}
		<IconButton label="Start a listening party" icon="party" class="bare" onclick={ask} />
	{:else}
		<button class="quiet" onclick={ask}><Icon name="party" size={20} />Start a listening party</button>
	{/if}
{/if}

<dialog bind:this={dialog} aria-labelledby="party-title" onclose={() => (open = false)}>
	<h2 id="party-title">Start a listening party</h2>
	<form onsubmit={(e) => (e.preventDefault(), start())}>
		<label class="check"><input type="checkbox" role="switch" bind:checked={secret} /><span>Private <small>Only invited people see it.</small></span></label>
		{#if open}
			<InvitePeople {invited} onchange={(id, on) => (invited = on ? [...invited, id] : invited.filter((other) => other !== id))} />
		{/if}
		<p class="error" role="alert">{error}</p>
		<div class="row pair">
			<button disabled={busy}>Start party</button>
			<button type="button" class="quiet" onclick={() => dialog?.close()}>Cancel</button>
		</div>
	</form>
</dialog>

<style>
	small {
		display: block;
	}
	dialog {
		text-align: left;
	}
</style>
