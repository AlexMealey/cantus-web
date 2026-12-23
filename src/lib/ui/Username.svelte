<script lang="ts">
	let { value = $bindable(''), isNew = false }: { value?: string; isNew?: boolean } = $props();
</script>

<div class="field">
	<label for="username">Username</label>
	<input
		id="username"
		bind:value
		required
		autocomplete="username"
		autocapitalize="none"
		spellcheck="false"
		aria-describedby={isNew ? 'username-hint' : undefined}
	/>
	{#if isNew}<small id="username-hint">Letters, digits, dots, dashes and underscores.</small>{/if}
</div>
