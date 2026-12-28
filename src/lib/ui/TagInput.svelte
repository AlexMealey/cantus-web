<script lang="ts">
	import { tick } from 'svelte';
	import type { Schemas } from '#lib/api/client.js';
	import { cleanTags, hasTag, kindNames, tagKey, type NewTag } from '#lib/tags.js';
	import Icon from './Icon.svelte';
	import { knownTags } from './knownTags.svelte.js';

	type Props = {
		label: string;
		tags: NewTag[];
		onchange: (tags: NewTag[]) => void;
		/** They only count once someone accepts them. */
		suggested?: (Schemas['FoundTag'] & { song_count?: number })[];
		/** Where they come from */
		hint?: string;
		/** Only takes tags that songs have already */
		existing?: boolean;
	};
	let { label, tags, onchange, suggested = [], hint = 'Suggested by MusicBrainz', existing = false }: Props = $props();
	const id = $props.id();
	let text = $state('');
	let kind = $state<NewTag['kind']>('genre');
	const known = $derived(knownTags.all.find((tag) => tagKey(tag.name) === tagKey(text)));
	const left = $derived(suggested.filter(({ name }) => !hasTag(tags, name)));
	const add = (more: NewTag[]) => onchange(cleanTags([...tags, ...more]));

	let box: HTMLElement;
	let input: HTMLInputElement;
	/** For screen readers, which do not see the tags change */
	let said = $state('');
	let unknown = $state('');

	function enter() {
		let names = text.split(/[,;]/).filter((name) => name.trim());
		text = '';
		if (!names.length) return;
		if (existing) {
			const isKnown = (name: string) => knownTags.all.some((tag) => tagKey(tag.name) === tagKey(name));
			unknown = names.filter((name) => !isKnown(name)).map((name) => `“${name.trim()}”`).join(', ');
			names = names.filter(isKnown);
			if (!names.length) return;
		}
		add(names.map((name) => knownTags.all.find((tag) => tagKey(tag.name) === tagKey(name)) ?? { name, kind }));
		said = `Added ${names.map((name) => name.trim()).join(', ')}`;
	}

	/** The next tag gets the focus. The field would open a phone's keyboard, so it only does once no tag is left. */
	async function remove(tag: NewTag) {
		const index = tags.indexOf(tag);
		onchange(tags.filter((other) => other !== tag));
		said = `Removed ${tag.name}`;
		await tick();
		const buttons = box.querySelectorAll<HTMLElement>('.chip button');
		(buttons[Math.min(index, buttons.length - 1)] ?? input).focus();
	}

	function keys(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (event.key === 'Enter' && text.trim()) {
			// Enter would send the form around this.
			event.preventDefault();
			enter();
		} else if (event.key === 'Backspace' && !text && !event.repeat && tags.length) {
			said = `Removed ${tags.at(-1)!.name}`;
			onchange(tags.slice(0, -1));
		}
	}
</script>

<!-- A tag that is typed but not added yet should not get lost when someone goes on to "Save". -->
<div class="tags" role="group" aria-label={label} onfocusout={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && enter()}>
	<!-- Tapping beside the text is an extra; the field itself does the same. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="box" bind:this={box} onmousedown={(e) => e.target === e.currentTarget && (e.preventDefault(), input.focus())}>
		{#each tags as tag (tagKey(tag.name))}
			<span class="chip" title={kindNames[tag.kind]}>
				<span class="name">{tag.name}</span>
				<button type="button" aria-label="Remove tag {tag.name}" onclick={() => remove(tag)}><Icon name="remove" size={14} /></button>
			</span>
		{/each}
		<!-- Phone keyboards do not say which key it was, so a comma is found in the text. -->
		<input aria-label="New tag" placeholder={tags.length ? 'Add another' : 'Add a tag'} list="{id}-known" maxlength="200" autocomplete="off" enterkeyhint="done"
			bind:this={input} bind:value={text} oninput={() => ((unknown = ''), /[,;]/.test(text) && enter())} onkeydown={keys} />
		{#if text.trim() && !known && !existing}
			<select aria-label="Kind of tag" bind:value={kind}>
				{#each Object.entries(kindNames) as [value, name] (value)}<option {value}>{name}</option>{/each}
			</select>
		{/if}
	</div>
	<datalist id="{id}-known">
		{#each knownTags.all as tag (tag.id)}{#if !hasTag(tags, tag.name)}<option value={tag.name}></option>{/if}{/each}
	</datalist>
	<span class="visually-hidden" aria-live="polite">{said}</span>
	{#if existing}<small class="error" role="status">{unknown && `No song has the tag ${unknown}.`}</small>{/if}
	{#if left.length}
		<ul>
			{#each left as tag (tagKey(tag.name))}
				<li><button type="button" class="new" aria-label="Add tag {tag.name}" title={kindNames[tag.kind]} onclick={() => add([tag])}><Icon name="add" size={14} />{tag.name}{#if tag.song_count}<small>{tag.song_count}</small>{/if}</button></li>
			{/each}
			{#if left.length > 1 && !existing}<li><button type="button" class="link" onclick={() => add(left)}>Add all</button></li>{/if}
		</ul>
		<small>{hint}</small>
	{/if}
</div>

<style>
	.tags {
		position: relative;
		display: grid;
		gap: 0.5rem;
		min-width: 0;
	}
	.box {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		min-width: 0;
		min-height: 44px;
		padding: 6px;
		border: 1px solid var(--control-line);
		border-radius: 22px;
		background: var(--well);
		cursor: text;
	}
	.box:has(input:focus) {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		max-width: 100%;
		height: 30px;
		padding-left: 0.8rem;
		border-radius: var(--pill);
		background: var(--fill-raised);
		box-shadow: var(--edge);
		font-size: 0.9rem;
		font-weight: 500;
		cursor: default;
	}
	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.chip button {
		position: relative;
		display: grid;
		place-items: center;
		flex-shrink: 0;
		width: 32px;
		min-height: 30px;
		margin-left: 0.6rem;
		padding: 0 4px 0 0;
		border-left: 1px solid var(--control-line);
		border-radius: 0 15px 15px 0;
		background: none;
		color: var(--text);
	}
	/* Fingers get a little more than they see. */
	.chip button::before {
		content: '';
		position: absolute;
		inset: -3px;
	}
	.chip button:focus-visible {
		outline-offset: -2px;
	}
	/* The box around them is the field. */
	.tags .box input,
	.tags .box select {
		min-height: 30px;
		border: 0;
		border-radius: 15px;
		background-color: transparent;
	}
	.tags .box input {
		flex: 1 1 6.5rem;
		width: auto;
		min-width: 0;
		padding: 0 0.5rem;
		outline: none;
	}
	/* Browsers show the known tags while someone types; an arrow for them only takes up room. */
	.box input::-webkit-calendar-picker-indicator {
		display: none !important;
	}
	.tags .box select {
		width: auto;
		padding: 0 1.9rem 0 0.7rem;
		background-color: var(--fill-raised);
		background-position: right 0.5rem center;
		font-size: 0.9rem;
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
	.new {
		gap: 0.3rem;
		min-height: 32px;
		padding: 0 0.8rem 0 0.6rem;
		border: 1px dashed var(--control-line);
		background: none;
		color: var(--text);
		font-size: 0.9rem;
		font-weight: 500;
	}
	.link {
		min-height: 32px;
		padding-inline: 0.5rem;
	}
</style>
