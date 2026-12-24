<script lang="ts">
	import { onMount } from 'svelte';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';

	/** Account IDs of those who are invited */
	type Props = { invited: string[]; onchange: (id: string, invited: boolean) => void };
	let { invited, onchange }: Props = $props();
	let people = $state.raw<Schemas['Person'][]>();
	let error = $state('');

	onMount(() => {
		unwrap(app.api.GET('/api/v1/people')).then((all) => (people = all), (e) => (error = messageOf(e)));
	});
</script>

<fieldset>
	<legend>Invite people</legend>
	<p class="error" role="alert">{error}</p>
	{#each people ?? [] as { id, username } (id)}
		<label class="check">
			<input type="checkbox" bind:checked={() => invited.includes(id), (on) => onchange(id, on)} />
			{username}
		</label>
	{:else}
		{#if people}<p class="muted">Nobody else has an account on this server yet.</p>{/if}
	{/each}
</fieldset>

<style>
	fieldset {
		gap: 0;
		max-height: 40vh;
		overflow-y: auto;
	}
	legend {
		padding: 0;
		font-weight: 600;
	}
	.check + .check {
		margin: 0;
	}
	p {
		margin: 0;
	}
</style>
