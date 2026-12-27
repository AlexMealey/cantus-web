<script lang="ts">
	import type { Schemas } from '#lib/api/client.js';
	import { fewNames } from '#lib/format.js';
	import { contextMenu } from './contextMenu.js';
	import Cover from './Cover.svelte';
	import { albumTarget } from './targets.js';

	let { releases }: { releases: Schemas['Release'][] } = $props();
</script>

<ul class="grid">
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
