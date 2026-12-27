<script lang="ts">
	import type { Schemas } from '#lib/api/client.js';
	import { fewNames } from '#lib/format.js';
	import { contextMenu } from './contextMenu.js';
	import Cover from './Cover.svelte';
	import { albumTarget } from './targets.js';

	let { releases }: { releases: Schemas['Release'][] } = $props();
</script>

<ul class="grid albums">
	{#each releases as release (release.id)}
		<li {@attach contextMenu(() => albumTarget(release))}>
			<a href="/album/{release.id}">
				<Cover id={release.cover_id} />
				<strong>{release.title}</strong>
				<small>{fewNames(release.artists)}</small>
			</a>
		</li>
	{/each}
</ul>

<style>
	/* Phones fit more of them as a list. */
	@media (width < 800px) {
		.albums {
			grid-template-columns: minmax(0, 1fr);
			gap: 0;
		}
		li + li {
			border-top: 1px solid var(--line);
		}
		a {
			grid-template: auto auto / 48px minmax(0, 1fr);
			align-content: center;
			gap: 0 0.8rem;
			min-height: 60px;
			border-radius: 12px;
			--cover-radius: 12px;
		}
		a > :global(.cover) {
			grid-row: 1 / 3;
		}
		strong,
		small {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		a strong {
			align-self: end;
			margin: 0;
		}
	}
</style>
