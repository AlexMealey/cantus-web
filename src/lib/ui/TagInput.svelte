<script lang="ts">
	import type { Schemas } from '#lib/api/client.js';
	import { cleanTags, hasTag, kindNames, tagKey, type NewTag } from '#lib/tags.js';
	import Icon from './Icon.svelte';
	import { knownTags } from './knownTags.svelte.js';

	type Props = {
		label: string;
		tags: NewTag[];
		onchange: (tags: NewTag[]) => void;
		/** Found online. They only count once someone accepts them. */
		suggested?: Schemas['FoundTag'][];
	};
	let { label, tags, onchange, suggested = [] }: Props = $props();
	const id = $props.id();
	let text = $state('');
	let kind = $state<NewTag['kind']>('genre');
	const known = $derived(knownTags.all.find((tag) => tagKey(tag.name) === tagKey(text)));
	const left = $derived(suggested.filter(({ name }) => !hasTag(tags, name)));
	const add = (more: NewTag[]) => onchange(cleanTags([...tags, ...more]));

	function enter() {
		const names = text.split(/[,;]/).filter((name) => name.trim());
		if (names.length) add(names.map((name) => knownTags.all.find((tag) => tagKey(tag.name) === tagKey(name)) ?? { name, kind }));
		text = '';
	}
</script>

<!-- A tag that is typed but not added yet should not get lost when someone goes on to "Save". -->
<div class="tags" role="group" aria-label={label} onfocusout={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && enter()}>
	{#if tags.length || left.length}
		<ul>
			{#each tags as tag (tagKey(tag.name))}
				<li class="chip" title={kindNames[tag.kind]}>
					{tag.name}
					<button type="button" aria-label="Remove tag {tag.name}" onclick={() => onchange(tags.filter((other) => other !== tag))}><Icon name="remove" size={14} /></button>
				</li>
			{/each}
			{#each left as tag (tagKey(tag.name))}
				<li><button type="button" class="chip new" aria-label="Add tag {tag.name}" title={kindNames[tag.kind]} onclick={() => add([tag])}><Icon name="add" size={14} />{tag.name}</button></li>
			{/each}
			{#if left.length > 1}<li><button type="button" class="link" onclick={() => add(left)}>Add all</button></li>{/if}
		</ul>
	{/if}
	{#if left.length}
		<small>
			Suggested by MusicBrainz{#if left.some((tag) => tag.source === 'lastfm')}{' '}and <a href="https://www.last.fm" target="_blank" rel="noreferrer">Last.fm</a>{/if}.
		</small>
	{/if}
	<div class="entry">
		<input aria-label="New tag" placeholder="Add a tag" list="{id}-known" maxlength="200" autocomplete="off" bind:value={text}
			onkeydown={(e) => {
				if (e.key !== 'Enter' && e.key !== ',') return;
				// Enter would send the form around this.
				if (e.key === ',' || text.trim()) e.preventDefault();
				enter();
			}} />
		<datalist id="{id}-known">
			{#each knownTags.all as tag (tag.id)}{#if !hasTag(tags, tag.name)}<option value={tag.name}></option>{/if}{/each}
		</datalist>
		{#if text.trim() && !known}
			<select aria-label="Kind of tag" bind:value={kind}>
				{#each Object.entries(kindNames) as [value, name] (value)}<option {value}>{name}</option>{/each}
			</select>
		{/if}
		{#if text.trim()}<button type="button" class="quiet" onclick={enter}>Add</button>{/if}
	</div>
</div>

<style>
	.tags {
		display: grid;
		gap: 0.5rem;
		min-width: 0;
	}
	ul {
		list-style: none;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		margin: 0;
		padding: 0;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-height: 36px;
		padding: 0 0.2rem 0 0.85rem;
		border: 1px solid transparent;
		border-radius: var(--pill);
		background: var(--fill-raised);
		box-shadow: var(--edge);
		font-size: 0.9rem;
		font-weight: 500;
	}
	.chip button {
		display: grid;
		place-items: center;
		width: 32px;
		min-height: 32px;
		padding: 0;
		background: none;
		color: var(--muted);
	}
	.new {
		padding: 0 0.85rem 0 0.6rem;
		border: 1px dashed var(--control-line);
		background: none;
		color: var(--text);
	}
	.link {
		min-height: 36px;
		padding-inline: 0.5rem;
	}
	.entry {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.entry input {
		flex: 1 1 9rem;
		width: auto;
		min-width: 0;
		background: var(--well);
	}
	.entry select {
		width: auto;
		background-color: var(--well);
	}
</style>
