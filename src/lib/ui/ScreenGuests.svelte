<script lang="ts">
	import { party } from '#lib/party/party.svelte.js';
	import InvitePeople from './InvitePeople.svelte';
</script>

<!-- For the owner of a screen -->
{#if party.state}
	<InvitePeople invited={party.state.invited.map(({ id }) => id)} onchange={(id, on) => party.invite(id, on)} />
	<label class="check">
		<input type="checkbox" role="switch" bind:checked={() => party.state!.everyone_controls, (allowed) => party.manage({ type: 'allow_everyone', allowed })} />
		<span>Guests can control everything <small>Otherwise they only add songs to the end.</small></span>
	</label>
{/if}

<style>
	.check {
		margin-top: 0.75rem !important;
	}
	small {
		display: block;
	}
</style>
