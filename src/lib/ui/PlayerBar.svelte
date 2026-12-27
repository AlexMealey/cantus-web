<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { clock, names } from '#lib/format.js';
	import { player } from '#lib/player/player.svelte.js';
	import { contextMenu } from './contextMenu.js';
	import { dock } from './dock.svelte.js';
	import Controls from './Controls.svelte';
	import { openRecord } from '#lib/record/open.js';
	import IconButton from './IconButton.svelte';
	import Cover from './Cover.svelte';
	import Seek from './Seek.svelte';
	import { Swipe } from './swipe.svelte.js';
	import { playingTarget } from './targets.js';
	import Volume from './Volume.svelte';

	const song = $derived(player.current);
	const swipe = new Swipe();
	/** Not under the title of the song before, which a swipe still shows */
	const error = $derived(swipe.songs[0]?.item === song ? player.error : '');
	const swiping = swipe.attach({
		width: (bar) => bar.querySelector('.song')!.clientWidth,
		up: () => void goto('/playing')
	});

	async function show() {
		dock.open = false;
		await tick();
		dock.button?.focus();
	}
</script>

{#if song}
	<section aria-label="Player" class={{ small: dock.open, failed: player.error }} {@attach contextMenu(() => playingTarget(song))}>
		<div class="seek"><Seek /></div>
		<div class="disc">
			<button type="button" class="bare" aria-label="Show player" onclick={show}><Cover id={song.coverId} /></button>
			{#if dock.open && player.error}<span class="visually-hidden" role="alert">{player.error}</span>{/if}
		</div>
		<div class="bar" {@attach swiping}>
			<a class="song" href="/playing" aria-label="Now playing: {song.title}">
				<span class={['strip', swipe.settling && 'settling']} style:translate={swipe.x ? `${swipe.x}px` : undefined}>
					{#each swipe.songs as { item, left, key } (key)}
						<span class={['spot', left && 'beside', !left && error && 'wrong']} style:left={left ? `${left}px` : undefined} aria-hidden={left ? true : undefined}>
							<span class="art"><Cover id={item.coverId} /></span>
							<span class="text">
								<strong>{item.title}</strong>
								{#if !left && error}
									<span class="error" role="alert">{error}</span>
								{:else}
									<span class="faint">{names(item.artists)}</span>
								{/if}
							</span>
						</span>
					{/each}
				</span>
			</a>
			<Controls compact />
			<div class="side">
				<span class="faint">{clock(player.position)} / {clock(song.duration)}</span>
				<Volume />
				<IconButton label="Record view" icon="record" class="bare" onclick={openRecord} />
			</div>
		</div>
		<div class="line" role="progressbar" aria-label="Position" aria-valuemin="0" aria-valuemax={song.duration}
			aria-valuenow={Math.floor(player.position)} aria-valuetext="{clock(player.position)} of {clock(song.duration)}">
			<div style:width="{song.duration ? Math.min(player.position / song.duration, 1) * 100 : 0}%"></div>
		</div>
	</section>
{/if}

<style>
	section {
		position: fixed;
		z-index: 1;
		margin: 0;
		border: 1px solid var(--glass-line);
		background: var(--glass);
		backdrop-filter: var(--blur);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.song {
		flex: 1;
		min-width: 0;
		border-radius: 14px;
		color: inherit;
		text-decoration: none;
	}
	.strip {
		position: relative;
		display: block;
	}
	.settling {
		transition: translate var(--slide);
	}
	.spot {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	/* The song that a swipe leads to */
	.beside {
		position: absolute;
		inset-block: 0;
		width: 100%;
	}
	.art {
		width: 48px;
		flex-shrink: 0;
	}
	.text {
		min-width: 0;
		display: grid;
		font-size: 0.95rem;
	}
	.text > * {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	strong {
		font-weight: 500;
	}
	/* Grey text is too faint over glass. */
	.faint {
		color: #d0d0d8;
		font-size: 0.875rem;
		font-variant-numeric: tabular-nums;
	}
	@media (width < 800px) {
		/* Next to the button for the navigation, or a disc at the other end once that is open. */
		section {
			inset: auto 16px calc(16px + env(safe-area-inset-bottom)) calc(24px + var(--dock));
			height: var(--dock);
			border-radius: var(--pill);
			overflow: hidden;
			transition: left var(--slide), translate var(--slide);
			@starting-style {
				translate: calc(100% + 16px);
			}
		}
		.small {
			left: calc(100% - 16px - var(--dock));
		}
		.bar {
			height: 100%;
			padding: 0 0.5rem 0 0.55rem;
			/* Swipes are the player's own. */
			touch-action: none;
		}
		.song {
			overflow: hidden;
		}
		.art {
			width: 42px;
			--cover-radius: 50%;
		}
		.seek,
		.side,
		.wrong strong {
			display: none;
		}
		/* Errors need more than one line. */
		.text .error {
			font-size: 0.8rem;
			line-height: 1.2;
			white-space: normal;
		}
		.disc button {
			position: absolute;
			inset: 0 0 0 auto;
			/* Without the border around it */
			width: calc(var(--dock) - 2px);
			padding: 6px;
			outline-offset: -3px;
			--cover-radius: 50%;
		}
		.small.failed {
			border-color: var(--danger);
			box-shadow: inset 0 0 0 2px var(--danger);
		}
		.line {
			position: absolute;
			inset: auto 2.25rem 0;
			height: 3px;
			border-radius: 3px;
			background: var(--glass-line);
		}
		.line div {
			height: 100%;
			border-radius: inherit;
			background: var(--accent);
		}
		/* What appears can be focused at once; what goes fades first. */
		.bar,
		.line,
		.disc button {
			transition: opacity var(--slide), visibility 0s;
		}
		.small .bar,
		.small .line,
		section:not(.small) .disc button {
			opacity: 0;
			visibility: hidden;
			pointer-events: none;
			transition: opacity var(--slide), visibility 0s 0.3s;
		}
	}
	@media (width >= 800px) {
		section {
			inset: auto 1rem 1rem var(--nav-width);
			padding: 0.25rem 0.75rem 0.6rem;
			border-radius: var(--radius);
		}
		.art {
			--cover-radius: 14px;
		}
		.disc,
		.line {
			display: none;
		}
		.side {
			flex: 1;
			min-width: 0;
			display: flex;
			align-items: center;
			justify-content: flex-end;
			gap: 0.5rem;
			white-space: nowrap;
		}
	}
</style>
