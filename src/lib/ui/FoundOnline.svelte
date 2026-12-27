<script lang="ts">
	import type { AlbumForm } from '#lib/albums/form.svelte.js';
	import { messageOf } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { count } from '#lib/format.js';

	/** What MusicBrainz knows about a form as a whole. Suggestions for single values are next to those. */
	let { form }: { form: AlbumForm } = $props();
	let busy = $state(false);
	let error = $state('');
	const list = new Intl.ListFormat('en');

	async function useCover() {
		busy = true;
		error = '';
		try {
			await form.takeCover(app.api);
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}
</script>

{#if form.filled}
	<p class="note">
		Filled in from MusicBrainz: {list.format(form.filled.words)}. <button type="button" class="link" onclick={() => form.filled?.undo()}>Undo</button>
	</p>
{/if}
{#if form.preview || form.differences}
	<div class="found" role="group" aria-label="Suggestions from MusicBrainz">
		{#if form.preview}<img src={form.preview} alt="Cover on MusicBrainz" />{/if}
		<div>
			<span>{form.differences ? `MusicBrainz has ${count(form.differences, 'other detail')}.` : 'MusicBrainz has this cover.'}</span>
			<div class="row">
				{#if form.preview}<button type="button" class="quiet" disabled={busy} onclick={useCover}>Use this cover</button>{/if}
				{#if form.differences}<button type="button" class="quiet" onclick={() => form.useAll()}>Use all details</button>{/if}
				<button type="button" class="quiet" onclick={() => form.ignoreHints()}>Ignore</button>
			</div>
		</div>
	</div>
	<p class="error" role="alert">{error}</p>
{/if}

<style>
	.note {
		margin: 0.75rem 0 0;
	}
	.found {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin-top: 1rem;
	}
	.found > div {
		display: grid;
		gap: 0.4rem;
		min-width: 0;
	}
	img {
		flex-shrink: 0;
		width: 5rem;
		aspect-ratio: 1;
		object-fit: cover;
		border-radius: 14px;
	}
	.row {
		gap: 0.5rem;
	}
	p.error {
		margin: 0;
	}
	@media (width < 800px) {
		.note {
			margin: 0.5rem 0;
			font-size: 0.9rem;
		}
		.note .link {
			min-height: 32px;
		}
		.found {
			gap: 0.75rem;
			margin-top: 0.75rem;
		}
		img {
			width: 4rem;
		}
		.row {
			gap: 0.4rem;
		}
		.row button {
			min-height: 36px;
			padding: 0.2rem 0.8rem;
			font-size: 0.9rem;
		}
	}
</style>
