<script lang="ts">
	import Icon from './Icon.svelte';

	let {
		value = $bindable(''),
		label = 'Password',
		id = 'password',
		isNew = false
	}: { value?: string; label?: string; id?: string; isNew?: boolean } = $props();
	let shown = $state(false);
</script>

<div class="field">
	<label for={id}>{label}</label>
	<div class="row">
		<input
			{id}
			type={shown ? 'text' : 'password'}
			bind:value
			required
			minlength={isNew ? 10 : undefined}
			maxlength="256"
			autocomplete={isNew ? 'new-password' : 'current-password'}
			aria-describedby={isNew ? `${id}-hint` : undefined}
		/>
		<button type="button" class="quiet icon" aria-pressed={shown} aria-label="Show {label.toLowerCase()}" onclick={() => (shown = !shown)}>
			<Icon name={shown ? 'hide' : 'show'} />
		</button>
	</div>
	{#if isNew}<small id="{id}-hint">At least 10 characters.</small>{/if}
</div>

<style>
	.row {
		flex-wrap: nowrap;
	}
</style>
