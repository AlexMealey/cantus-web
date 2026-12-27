<script lang="ts">
	import { messageOf, type Schemas } from '#lib/api/client.js';
	import { clock } from '#lib/format.js';
	import { lookup } from '#lib/lookup.svelte.js';
	import { parseLrc } from '#lib/lyrics/lrc.js';
	import { findLyrics, lyrics } from '#lib/lyrics/lyrics.svelte.js';

	let dialog = $state<HTMLDialogElement>();
	let text = $state('');
	let found = $state.raw<Schemas['FoundLyrics'][]>();
	let busy = $state('');
	let error = $state('');
	const synced = $derived(parseLrc(text));

	$effect(() => {
		if (!lyrics.target) return dialog?.close();
		const { load } = lyrics.target;
		text = '';
		found = undefined;
		dialog?.showModal();
		void lookup.check().catch(() => {});
		void run('Loading…', async () => void (text = await load()));
	});

	async function run(what: string, work: () => Promise<void>) {
		const { target } = lyrics;
		busy = what;
		error = '';
		try {
			await work();
		} catch (e) {
			if (target === lyrics.target) error = messageOf(e);
		}
		busy = '';
	}

	const find = () =>
		run('Searching…', async () => {
			const { title, artist, seconds } = lyrics.target!;
			found = undefined;
			found = await findLyrics(title, artist, seconds);
		});

	const save = () =>
		run('Saving…', async () => {
			await lyrics.target!.save(text);
			lyrics.version++;
			lyrics.close();
		});

	async function choose(event: Event & { currentTarget: HTMLInputElement }) {
		const file = event.currentTarget.files?.[0];
		event.currentTarget.value = '';
		if (file) text = await file.text();
	}
	import Icon from './Icon.svelte';
</script>

<dialog bind:this={dialog} aria-labelledby="lyrics-title" onclose={() => lyrics.close()}>
	{#if lyrics.target}
		<h2 id="lyrics-title">Lyrics of {lyrics.target.title}</h2>
		<p class="error" role="alert">{error}</p>
		<textarea aria-label="Lyrics" rows="12" bind:value={text} disabled={!!busy} placeholder="Type or paste lyrics"></textarea>
		<p><small>{synced ? 'These have times and will follow the music.' : 'Lines that start with a time, such as [01:23.45], follow the music.'}</small></p>
		<div class="row pair">
			{#if lookup.enabled}<button class="quiet" disabled={!!busy} onclick={find}><Icon name="find" size={20} />Find online</button>{/if}
			<label class="button quiet"><Icon name="folder" size={20} />Open a file<input type="file" accept=".lrc,.txt,text/plain" onchange={choose} /></label>
		</div>
		<p role="status">{busy || (found && !found.length ? 'No lyrics found.' : '')}</p>
		{#if found?.length}
			<ul>
				{#each found as match, index (index)}
					<li>
						<button class="result" onclick={() => (text = match.text)}>
							{match.title} – {match.artist}
							<small>{[match.album, clock(match.duration_ms / 1000), match.synced ? 'follows the music' : 'text only',
								match.same_length ? '' : 'different length'].filter(Boolean).join(' · ')}</small>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
		<div class="row pair end">
			<button disabled={!!busy} onclick={save}>Save lyrics</button>
			<button class="quiet" onclick={() => lyrics.close()}>Cancel</button>
		</div>
	{/if}
</dialog>

<style>
	dialog {
		width: 34rem;
		max-width: calc(100% - 2rem);
	}
	textarea {
		width: 100%;
		background: var(--well);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		max-height: 25vh;
		overflow-y: auto;
	}
	.result {
		display: grid;
		width: 100%;
		border-radius: 14px;
		background: none;
		color: var(--text);
		font-weight: 400;
		text-align: left;
	}
	.result:hover {
		background: var(--raised);
	}
	.end {
		margin-top: 1rem;
	}
</style>
