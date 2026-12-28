<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import { count } from '#lib/format.js';
	import { library } from '#lib/library.svelte.js';
	import { cleanTags, tagKey, type NewTag } from '#lib/tags.js';
	import { knownTags } from '#lib/ui/knownTags.svelte.js';
	import { menu } from '#lib/ui/menu.svelte.js';
	import TagChanges from '#lib/ui/TagChanges.svelte';
	import TagInput from '#lib/ui/TagInput.svelte';

	type Known = Pick<Schemas['Tag'], 'id' | 'name' | 'kind'>;
	const allowed = $derived(app.can('upload') || app.can('edit_any'));
	let ready = $state(false);
	// Tags that songs have already are known by their ID.
	let chosen = $state.raw<Record<'with' | 'without' | 'remove', Known[]>>({ with: [], without: [], remove: [] });
	let add = $state.raw<NewTag[]>([]);
	/** The songs that someone unticked. They stay so after a change, until the tags above are others. */
	let left = $state.raw(new Set<string>());
	let busy = $state(false);
	let error = $state('');

	/** The address holds the tags that are looked for and removed, so that going back finds them again. */
	onMount(async () => {
		await knownTags.load();
		const find = async (id: string) =>
			knownTags.all.find((tag) => tag.id === id) ??
			(await unwrap(app.api.GET('/api/v1/tags/{id}', { params: { path: { id } } })).then(({ tag }) => tag, () => undefined));
		const read = async (part: string) => {
			const ids = page.url.searchParams.get(part)?.split(',').filter(Boolean) ?? [];
			return (await Promise.all(ids.map(find))).filter((tag) => !!tag);
		};
		const [with_, without, remove] = await Promise.all(['with', 'without', 'remove'].map(read));
		chosen = { with: with_, without, remove };
		ready = true;
	});

	function choose(part: keyof typeof chosen, tags: NewTag[]) {
		const pool: Known[] = [...chosen[part], ...others, ...knownTags.all];
		const found = tags.map(({ name }) => pool.find((tag) => tagKey(tag.name) === tagKey(name))).filter((tag) => !!tag);
		chosen = { ...chosen, [part]: found };
		left = new Set();
		const query = Object.entries(chosen).filter(([, tags]) => tags.length).map(([part, tags]) => `${part}=${tags.map(({ id }) => id).join(',')}`);
		void goto(query.length ? `/tags?${query.join('&')}` : '/tags', { replace: true, reset: false });
	}

	const ids = (tags: Known[]) => tags.map(({ id }) => id);
	const matches = fetched(async () => {
		const body = { with: ids(chosen.with), without: ids(chosen.without), remove: ids(chosen.remove), add: add.map(({ name }) => name) };
		return body.with.length ? unwrap(app.api.POST('/api/v1/tags/match', { body })) : undefined;
	});
	/** Stays on the screen while the next one loads */
	let shown = $state.raw<Schemas['TagMatches']>();
	$effect(() => {
		if (matches.data || matches.error || !chosen.with.length) shown = matches.data;
	});
	const others = $derived(shown?.others ?? []);
	const changing = $derived(chosen.remove.length + add.length > 0);
	const ticked = $derived(shown?.songs.filter((song) => !left.has(song.recording_id)) ?? []);
	const albums = $derived(new Set(ticked.filter(({ album }) => !album.loose).map(({ album }) => album.id)).size);
	const current = $derived(!!shown && shown === matches.data);

	async function change() {
		busy = true;
		error = '';
		try {
			const body = { recording_ids: ticked.map((song) => song.recording_id), remove: ids(chosen.remove), add };
			const { changed } = await unwrap(app.api.POST('/api/v1/tags/replace', { body }));
			menu.say(`Changed ${count(changed, 'song')}. You can undo this in the history.`);
			library.changed();
			void knownTags.load();
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}
</script>

<main>
	<h1>Change tags</h1>
	{#if !allowed}
		<p>You can only change the tags of music that you may edit.</p>
	{:else if ready}
		<p class="muted">Finds songs by their tags, and changes those of all of them at once.</p>
		<!-- Not a form, so that Enter never changes anything by accident. -->
		<div class="parts">
			<div class="field">
				<span>Songs tagged</span>
				<TagInput label="Songs tagged" existing tags={chosen.with} onchange={(tags) => choose('with', tags)} />
				{#if chosen.with.length > 1}<small>Only songs that have all of these</small>{/if}
			</div>
			<div class="field">
				<span>But not</span>
				<TagInput label="But not" existing tags={chosen.without} onchange={(tags) => choose('without', tags)} />
			</div>
			<div class="field">
				<span>Remove</span>
				<TagInput label="Remove" existing tags={chosen.remove} suggested={others.slice(0, 10)} hint="Also on these songs"
					onchange={(tags) => choose('remove', tags)} />
			</div>
			<div class="field">
				<span>Add</span>
				<TagInput label="Add" tags={add} onchange={(tags) => ((add = cleanTags(tags)), (left = new Set()))} />
			</div>
		</div>

		<p class="error" role="alert">{error || matches.error}</p>
		{#if shown}
			<div class="row summary">
				<p role="status">
					{#if !changing}
						{count(shown.total, 'song')} found. Choose which tags to remove or add.
					{:else if !shown.total}
						No songs to change.
					{:else}
						{ticked.length < shown.songs.length ? `${ticked.length} of ${count(shown.songs.length, 'song')}` : count(ticked.length, 'song')}{albums ? `, on ${count(albums, 'album')}` : ''}
					{/if}
				</p>
				{#if changing && shown.total}
					<button type="button" class="link" onclick={() => (left = new Set(ticked.length ? shown!.songs.map((song) => song.recording_id) : []))}>
						{ticked.length ? 'Untick all' : 'Tick all'}
					</button>
				{/if}
			</div>
			{#if shown.locked}
				<p class="muted">{shown.locked === 1 ? '1 more was' : `${shown.locked} more were`} added by others, so you cannot change {shown.locked === 1 ? 'it' : 'them'}.</p>
			{/if}
			{#if changing && shown.total}
				{#if shown.total > shown.songs.length}
					<p class="muted">These are the first {shown.songs.length} of {shown.total}. The others follow once these are changed.</p>
				{/if}
				<TagChanges songs={shown.songs} remove={chosen.remove} {add} {left} onleave={(next) => (left = next)} />
				<div class="row pair sticky">
					<button disabled={busy || !current || !ticked.length} onclick={change}>Change {count(ticked.length, 'song')}</button>
				</div>
				<p><small>You can undo this for 30 days in the <a href="/history">history</a>.</small></p>
			{/if}
		{/if}
	{/if}
</main>

<style>
	.parts {
		display: grid;
		gap: 1.1rem;
		margin-bottom: 1.75rem;
	}
	.summary {
		justify-content: space-between;
		margin-bottom: 0.75rem;
	}
	.summary p {
		margin: 0;
	}
	@media (width >= 800px) {
		.parts {
			grid-template-columns: 1fr 1fr;
			align-items: start;
		}
	}
</style>
