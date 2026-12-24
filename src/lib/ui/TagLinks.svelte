<script lang="ts">
	import type { Schemas } from '#lib/api/client.js';

	let { tags, label = 'Tags' }: { tags: Pick<Schemas['Tag'], 'id' | 'name'>[]; label?: string } = $props();
</script>

{#if tags.length}
	<ul aria-label={label}>
		{#each tags as tag (tag.id)}<li><a href="/tag/{tag.id}">{tag.name}</a></li>{/each}
	</ul>
{/if}

<style>
	ul {
		list-style: none;
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0 0 1rem;
		padding: 0;
	}
	a {
		display: grid;
		align-items: center;
		min-height: 40px;
		padding: 0 1rem;
		border-radius: var(--pill);
		background: var(--fill);
		box-shadow: var(--edge);
		color: var(--text);
		font-size: 0.95rem;
		text-decoration: none;
	}
	@media (hover: hover) {
		a:hover {
			background: var(--fill-raised);
		}
	}
</style>
