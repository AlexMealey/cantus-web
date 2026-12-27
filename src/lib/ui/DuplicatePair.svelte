<script lang="ts">
	import { onMount } from 'svelte';
	import type { Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { better } from '#lib/duplicates/better.js';
	import { clock, names, quality, size } from '#lib/format.js';
	import { media } from '#lib/media.svelte.js';
	import { player } from '#lib/player/player.svelte.js';

	type Song = Schemas['Song'];
	type Props = {
		pair: Schemas['DuplicatePair'];
		busy: boolean;
		/** Whether the server can make smaller files */
		canShrink: boolean;
		/** `both` means that the kept song also gets a smaller file */
		onkeep: (song: Song, other: Song, both?: boolean) => void;
		ondismiss: () => void;
	};
	let { pair, busy, canShrink, onkeep, ondismiss }: Props = $props();
	const songs = $derived([pair.first, pair.second]);
	const suggested = $derived(better(pair.first.audio, pair.second.audio));

	/** The only lossless copy, if it can have a smaller file next to it */
	const large = $derived.by(() => {
		const [index, second] = [0, 1].filter((index) => songs[index].audio.format === 'flac');
		if (index === undefined || second !== undefined) return;
		const { size, duration_ms, small_size } = songs[index].audio;
		// The server makes copies of 160 kbps, which has to save something.
		return small_size || (canShrink && size > duration_ms * 20) ? index : undefined;
	});

	/** Which copy is heard; both keep the same position. */
	let heard = $state<number>();
	let elements: HTMLAudioElement[] = [];
	onMount(() => () => elements.forEach((element) => element.pause()));

	async function hear(index: number) {
		const from = heard === undefined ? undefined : elements[heard];
		from?.pause();
		if (heard === index) return void (heard = undefined);
		if (player.playing) player.toggle();
		await media.prepare(app.server!).catch(() => {});
		elements[index] ??= new Audio(media.url('audio', songs[index].audio.id));
		const element = elements[index];
		element.onended = () => (heard = undefined);
		const other = elements[1 - index];
		if (other) element.currentTime = other.currentTime;
		heard = index;
		await element.play().catch(() => (heard = undefined));
	}
	import Icon from './Icon.svelte';
</script>

<section class="card" aria-label="Copies of {pair.first.title}">
	<div class="copies">
		{#each songs as song, index (song.recording_id)}
			<div>
				<strong>{song.title}</strong>
				<span>{names(song.artists)}</span>
				<small>{#if song.album.loose}without an album{:else}on <a href="/album/{song.album.id}">{song.album.title}</a>{/if}</small>
				<small>{quality(song.audio)} · {size(song.audio.size)} · {clock(song.audio.duration_ms / 1000)}</small>
				{#if index === suggested}<small class="best">Better quality</small>{/if}
				<div class="row pair">
					<button class="quiet" aria-pressed={heard === index} onclick={() => hear(index)}><Icon name={heard === index ? 'pause' : 'play'} size={18} />{heard === index ? 'Pause' : 'Listen'}</button>
					<button class={{ quiet: index !== suggested || large !== undefined }} disabled={busy} onclick={() => onkeep(song, songs[1 - index])}>Keep this one</button>
				</div>
			</div>
		{/each}
	</div>
	<p><small>
		The one you keep replaces the other on every album and playlist.
		{#if large !== undefined}With both sizes, it is one song that has the FLAC for high quality and an Opus file for normal streaming.{/if}
	</small></p>
	<div class="row">
		{#if large !== undefined}<button disabled={busy} onclick={() => onkeep(songs[large], songs[1 - large], true)}>Keep both sizes</button>{/if}
		<button class="quiet" disabled={busy} onclick={ondismiss}>They are different, keep both</button>
	</div>
</section>

<style>
	section {
		margin-top: 1rem;
	}
	.copies {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: 1.5rem;
	}
	.copies > div {
		display: grid;
		align-content: start;
		gap: 0.15rem;
		min-width: 0;
	}
	.row {
		margin-top: 0.75rem;
	}
	.best {
		color: var(--accent);
	}
</style>
