<script lang="ts">
	import { update } from '#lib/update.svelte.js';
	import { uploads } from '#lib/upload/uploads.svelte.js';
	import Icon from './Icon.svelte';
</script>

<!-- A restart would lose music that is still being added. -->
<button disabled={update.applying || uploads.unfinished} onclick={() => update.apply()}>
	<Icon name="refresh" size={20} />{update.applying ? 'Updating…' : 'Update'}
</button>
