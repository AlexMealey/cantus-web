<script lang="ts">
	import Cover from './Cover.svelte';

	let { ids }: { ids: string[] } = $props();
</script>

{#if ids.length === 4}
	<div class="four">
		{#each ids as id (id)}<Cover {id} />{/each}
	</div>
{:else}
	<Cover id={ids[0]} />
{/if}

<style>
	.four {
		display: grid;
		grid-template-columns: 1fr 1fr;
		overflow: hidden;
		border-radius: 20px;
		--cover-radius: 0;
	}
</style>
