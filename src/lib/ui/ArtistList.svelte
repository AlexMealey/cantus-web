<script lang="ts">
	import type { Schemas } from '#lib/api/client.js';
	import { count } from '#lib/format.js';
	import { contextMenu } from './contextMenu.js';
	import { artistTarget } from './targets.js';

	let { artists }: { artists: Schemas['Artist'][] } = $props();
</script>

<ul>
	{#each artists as artist (artist.id)}
		<li {@attach contextMenu(() => artistTarget(artist))}>
			<a href="/artist/{artist.id}">
				{artist.name}
				<small>{count(artist.song_count, 'song')}</small>
			</a>
		</li>
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(15rem, 100%), 1fr));
		gap: 0.5rem;
		margin: 0 0 2rem;
		padding: 0;
	}
	a {
		display: block;
		height: 100%;
		padding: 0.75rem 1.25rem;
		border-radius: 20px;
		background: var(--surface);
		color: inherit;
		text-decoration: none;
	}
	small {
		display: block;
	}
</style>
