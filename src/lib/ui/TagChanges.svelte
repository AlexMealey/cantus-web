<script lang="ts">
	import type { Schemas } from '#lib/api/client.js';
	import { count, names } from '#lib/format.js';
	import { byAlbum, compareTags, type NewTag } from '#lib/tags.js';
	import Cover from './Cover.svelte';
	import Icon from './Icon.svelte';

	/** What will happen to the tags of songs, by album, so that someone can leave songs out. */
	type Props = {
		songs: Schemas['TaggedSong'][];
		remove: NewTag[];
		add: NewTag[];
		/** IDs of the songs to leave out */
		left: ReadonlySet<string>;
		onleave: (left: Set<string>) => void;
	};
	let { songs, remove, add, left, onleave }: Props = $props();
	const albums = $derived(byAlbum(songs));
	let opened = $state.raw<string[]>([]);
	const toggle = (id: string) => (opened = opened.includes(id) ? opened.filter((other) => other !== id) : [...opened, id]);

	/** Songs that are left out keep theirs. */
	function outcome(some: Schemas['TaggedSong'][]) {
		const ticked = some.filter((song) => !left.has(song.recording_id));
		return ticked.length ? compareTags(ticked, remove, add) : compareTags(some, [], []);
	}

	function tick(some: Schemas['TaggedSong'][], on: boolean) {
		const next = new Set(left);
		for (const { recording_id } of some) {
			if (on) next.delete(recording_id);
			else next.add(recording_id);
		}
		onleave(next);
	}
</script>

{#snippet tags(some: Schemas['TaggedSong'][])}
	<ul class="tags">
		{#each outcome(some) as { name, change } (name)}
			<li class={change}>
				{#if change}<span class="visually-hidden">{change === 'gone' ? 'Loses' : 'Gets'}</span>{/if}
				{#if change === 'new'}<Icon name="add" size={12} />{/if}<span>{name}</span>
			</li>
		{/each}
	</ul>
{/snippet}

<ul class="albums" aria-label="Songs to change">
	{#each albums as album (album.id)}
		{const ticked = $derived(album.songs.filter((song) => !left.has(song.recording_id)).length)}
		{const open = $derived(opened.includes(album.id))}
		<li class={['album', !ticked && 'out']}>
			<div class="line">
				<label>
					<input type="checkbox" aria-label="Change {album.title}" checked={ticked === album.songs.length} indeterminate={ticked > 0 && ticked < album.songs.length}
						onchange={(e) => tick(album.songs, e.currentTarget.checked)} />
					<span class="art"><Cover id={album.cover} /></span>
					<span class="name">
						<span class="title">{album.title}</span>
						<small>{[album.artist, ticked < album.songs.length ? `${ticked} of ${count(album.songs.length, 'song')}` : count(ticked, 'song')].filter(Boolean).join(' · ')}</small>
					</span>
				</label>
				<button type="button" class="bare icon opener" aria-label="Songs of {album.title}" title="Songs" aria-expanded={open} onclick={() => toggle(album.id)}>
					<Icon name="collapse" size={20} />
				</button>
			</div>
			{#if open}
				<ul class="songs">
					{#each album.songs as song (song.recording_id)}
						<li class={{ out: left.has(song.recording_id) }}>
							<label>
								<input type="checkbox" aria-label="Change {song.title}" checked={!left.has(song.recording_id)} onchange={(e) => tick([song], e.currentTarget.checked)} />
								<span class="name">
									<span class="title">{song.title}</span>
									{#if !album.artist || album.artist === 'Several artists'}<small>{names(song.artists)}</small>{/if}
								</span>
							</label>
							{@render tags([song])}
						</li>
					{/each}
				</ul>
			{:else}
				{@render tags(album.songs)}
			{/if}
		</li>
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.albums {
		display: grid;
		gap: 0.5rem;
		margin-bottom: 1.25rem;
	}
	.album {
		min-width: 0;
		padding: 0.6rem 0.6rem 0.75rem 1rem;
		border-radius: var(--radius);
		background: var(--surface);
	}
	.line {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	label {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 0.9rem;
		min-width: 0;
		min-height: 44px;
		cursor: pointer;
	}
	input {
		flex-shrink: 0;
		width: 1.25rem;
		min-height: 1.25rem;
		height: 1.25rem;
		margin: 0;
		accent-color: var(--accent);
	}
	.art {
		width: 44px;
		flex-shrink: 0;
		--cover-radius: 12px;
	}
	.name {
		min-width: 0;
	}
	.title,
	.name small {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.opener :global(svg) {
		transition: rotate 0.15s;
	}
	.opener[aria-expanded='true'] :global(svg) {
		rotate: 180deg;
	}
	/* Below the names, not the checkboxes */
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin: 0.4rem 0 0 2.15rem;
	}
	.tags li {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		min-width: 0;
		padding: 0.1rem 0.6rem;
		border-radius: var(--pill);
		background: var(--fill-raised);
		color: var(--muted);
		font-size: 0.85rem;
	}
	.tags .gone {
		background: none;
		box-shadow: inset 0 0 0 1px var(--danger);
		color: var(--danger);
	}
	.gone span:last-child {
		text-decoration: line-through;
	}
	.tags .new {
		background: var(--accent-fill);
		color: var(--on-accent);
		font-weight: 600;
	}
	.out .tags,
	.out .title {
		opacity: 0.5;
	}
	.out .out .tags,
	.out .out .title {
		opacity: 1;
	}
	.album.out .songs {
		opacity: 0.5;
	}
	.songs > li {
		padding: 0.4rem 0;
		border-top: 1px solid var(--line);
	}
	.songs > li:first-child {
		margin-top: 0.6rem;
	}
</style>
