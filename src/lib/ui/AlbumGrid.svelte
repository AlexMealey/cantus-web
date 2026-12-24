<script lang="ts">
	import type { Schemas } from '#lib/api/client.js';
	import { names } from '#lib/format.js';
	import Cover from './Cover.svelte';

	let { releases }: { releases: Schemas['Release'][] } = $props();
</script>

<ul class="grid">
	{#each releases as release (release.id)}
		<li>
			<a href="/album/{release.id}">
				<Cover id={release.cover_id} />
				<strong>{release.title}</strong>
				<small>{names(release.artists)}</small>
			</a>
		</li>
	{/each}
</ul>
