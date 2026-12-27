<script lang="ts">
	import type { Hint } from '#lib/albums/suggest.js';

	/** Buttons that take over a value from the library or MusicBrainz */
	let { hints, about }: { hints: Hint[]; about?: string } = $props();
	const fields = { title: 'title', artists: 'artists', year: 'year', type: 'type', place: 'place' };
	const sources = { library: 'In your library', musicbrainz: 'MusicBrainz' };
	/** Reads as one sentence, since the button is not next to its field for everyone. */
	const describe = ({ field, value, from, instead }: Hint) =>
		`Use ${fields[field]} ${value}${instead ? ` instead of ${instead}` : ''}${about ? ` for ${about}` : ''}, ${from === 'library' ? 'from your library' : 'from MusicBrainz'}`;
</script>

{#if hints.length}
	<div class="hints">
		{#each hints as hint (hint)}
			<button type="button" class="quiet" aria-label={describe(hint)} title={hint.instead && `Instead of “${hint.instead}”`} onclick={hint.apply}>
				<small>{sources[hint.from]}:</small> {hint.value}
			</button>
		{/each}
	</div>
{/if}

<style>
	.hints {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-top: 0.4rem;
	}
	button {
		display: block;
		max-width: 100%;
		min-height: 40px;
		padding: 0.35rem 0.85rem;
		border-radius: 14px;
		font-size: 0.95rem;
		font-weight: 500;
		text-align: left;
		overflow-wrap: anywhere;
	}
	@media (width < 800px) {
		.hints {
			margin: 0 0 0.5rem;
		}
		button {
			min-height: 32px;
			padding: 0.2rem 0.75rem;
			font-size: 0.9rem;
		}
	}
</style>
