<script lang="ts">
	let { link, label }: { link: string; label: string } = $props();
	let status = $state('');

	async function copy() {
		try {
			await navigator.clipboard.writeText(link);
			status = 'Copied.';
		} catch {
			status = 'Copying is blocked. Select the link and copy it.';
		}
	}
	import Icon from './Icon.svelte';
</script>

<div class="card field">
	<label for="new-link">{label}</label>
	<input id="new-link" readonly value={link} onfocus={(e) => e.currentTarget.select()} />
	<div class="row">
		<button type="button" onclick={copy}><Icon name="copy" size={20} />Copy link</button>
		<span role="status">{status}</span>
	</div>
	<small>Send it privately. It works once and cannot be shown again.</small>
</div>
