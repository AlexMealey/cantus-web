<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { app } from '#lib/app.svelte.js';
	import { signOut } from '#lib/auth/session.js';
	import { media } from '#lib/media.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import Backdrop from '#lib/record/Backdrop.svelte';
	import { Crackle } from '#lib/record/crackle.js';
	import { party } from '#lib/party/party.svelte.js';
	import Share from '#lib/record/Share.svelte';
	import Customise from '#lib/record/Customise.svelte';
	import { lock } from '#lib/record/lock.svelte.js';
	import { look } from '#lib/record/look.svelte.js';
	import CloseUp from '#lib/record/scenes/CloseUp.svelte';
	import LyricsStage from '#lib/record/scenes/LyricsStage.svelte';
	import Poster from '#lib/record/scenes/Poster.svelte';
	import Turntable from '#lib/record/scenes/Turntable.svelte';
	import { sceneNames } from '#lib/record/settings.js';
	import { palette, pixelsOf } from '#lib/theme/colour.js';
	import Icon from '#lib/ui/Icon.svelte';
	import IconButton from '#lib/ui/IconButton.svelte';

	const song = $derived(player.current);
	const settings = $derived(look.now);
	const cover = $derived(song?.coverId ? media.url('images', song.coverId) : '');
	const canSkip = $derived(player.canControl);
	let colours = $state.raw<string[]>([]);
	const vinylColour = $derived(settings.vinyl === 'cover' ? (colours[0] ?? '#15151a') : settings.vinylColour);
	const shown = $derived(look.shown);
	const words = $derived(shown.title || shown.clock || shown.progress || shown.next || shown.lyrics);
	const scenes = { turntable: Turntable, closeup: CloseUp, lyrics: LyricsStage, poster: Poster };
	const Scene = $derived(scenes[settings.scene]);
	const poster = $derived(settings.scene === 'poster');
	/** Told to people who cannot see the change */
	let announced = $state('');

	$effect(() => {
		if (!cover) return void (colours = []);
		let current = true;
		pixelsOf(cover).then((pixels) => current && (colours = palette(pixels, 3)), () => {});
		return () => void (current = false);
	});

	// The controls show while someone is there.
	let awake = $state(true);
	let customising = $state(false);
	let sharing = $state(false);
	let pin = $state('');
	let wrong = $state('');
	let asking = $state<HTMLDialogElement>();
	let sleep: ReturnType<typeof setTimeout>;
	const visible = $derived(awake || customising || sharing || (!song && !lock.on));
	function wake() {
		awake = true;
		clearTimeout(sleep);
		sleep = setTimeout(() => (awake = false), 3000);
	}

	let full = $state(false);
	/** A picture that never moves can leave traces on some screens. */
	let shift = $state({ x: 0, y: 0 });
	const crackle = new Crackle();

	onMount(() => {
		wake();
		party.resumeSharing(app.server!, app.user!);
		let screenLock: WakeLockSentinel | undefined;
		// The browser gives it back whenever the page is hidden.
		const stayOn = async () => {
			if (document.hidden) return;
			screenLock = await navigator.wakeLock?.request('screen').catch(() => undefined);
		};
		void stayOn();
		const size = () => (full = !!document.fullscreenElement);
		size();
		document.addEventListener('visibilitychange', stayOn);
		document.addEventListener('fullscreenchange', size);
		const move = setInterval(() => (shift = { x: Math.random() * 24 - 12, y: Math.random() * 24 - 12 }), 60_000);
		return () => {
			clearTimeout(sleep);
			clearInterval(move);
			document.removeEventListener('visibilitychange', stayOn);
			document.removeEventListener('fullscreenchange', size);
			void screenLock?.release().catch(() => {});
			crackle.stop();
		};
	});
	$effect(() => {
		const audible = settings.crackle && !poster && player.playing && !player.muted;
		crackle.set(audible ? 0.09 * player.volume ** 2 : 0);
	});

	function nextScene() {
		look.nextScene();
		announced = `Scene: ${sceneNames[look.now.scene]}`;
	}

	/** One of the scenes consists of them. */
	function toggleLyrics() {
		if (look.now.scene !== 'lyrics') look.show({ lyrics: !look.shown.lyrics });
	}

	function toggleFull() {
		if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
		else void document.documentElement.requestFullscreen?.().catch(() => {});
	}

	function leave() {
		if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
		void goto(song ? '/playing' : '/');
	}

	const keys: Record<string, () => void> = {
		' ': () => player.toggle(),
		k: () => player.toggle(),
		ArrowRight: () => canSkip && player.seek(Math.min((song?.duration ?? 0) - 1, player.position + 10)),
		ArrowLeft: () => canSkip && player.seek(Math.max(0, player.position - 10)),
		ArrowUp: () => player.setVolume(Math.min(1, player.volume + 0.05)),
		ArrowDown: () => player.setVolume(Math.max(0, player.volume - 0.05)),
		n: () => canSkip && player.next(),
		p: () => canSkip && player.previous(),
		f: toggleFull,
		l: toggleLyrics,
		s: nextScene,
		Escape: () => (customising ? (customising = false) : leave())
	};
	function key(event: KeyboardEvent) {
		wake();
		party.unblock();
		if (asking?.open || sharing || event.ctrlKey || event.metaKey || event.altKey) return;
		if (lock.on) return event.key !== 'Tab' && event.key !== 'Enter' && event.preventDefault();
		const at = event.target as Element;
		if (event.key !== 'Escape' && at.closest('input, select')) return;
		// Space presses the button that has the focus.
		if (event.key === ' ' && at.closest('button, a')) return;
		const action = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key];
		if (!action) return;
		event.preventDefault();
		action();
	}

	function ask() {
		pin = wrong = '';
		asking?.showModal();
	}

	async function answer() {
		if (lock.on) wrong = (await lock.open(pin)) ?? '';
		else {
			await lock.close(pin);
			customising = false;
		}
		pin = '';
		if (!wrong) asking?.close();
	}

	async function forgot() {
		await signOut(app.server!);
		await goto('/');
	}
</script>

<svelte:head><title>{song ? `${song.title} · Cantus` : 'Cantus'}</title></svelte:head>
<svelte:window onkeydown={key} onpointermove={wake} onpointerdown={() => (wake(), party.unblock())} oncontextmenu={(e) => lock.on && e.preventDefault()} />

<main class={{ idle: !visible }}>
	{#if !poster}<Backdrop {settings} {cover} {colours} />{/if}
	<div class="stage" style:translate="{shift.x}px {shift.y}px">
		<Scene {song} pressing={{ id: song?.recordingId ?? '', cover, colour: vinylColour }} colour={colours[0]} playing={player.playing}
			progress={song ? player.position / song.duration : 0} {settings} {shown} {words} />
	</div>
	<p class="visually-hidden" role="status">{announced}</p>

	{#if party.blocked}<p class="blocked" role="status">The browser paused the music. Click anywhere to go on.</p>{/if}
	{#if visible}
		{#if lock.on}
			<div class="controls"><IconButton label="Unlock" icon="lock" words onclick={ask} /></div>
		{:else}
			<div class="controls" role="group" aria-label="Controls">
				<IconButton label="Back" icon="back" class="bare" onclick={leave} />
				<IconButton label="Previous" icon="previous" class="bare" disabled={!canSkip || !song} onclick={() => player.previous()} />
				<IconButton label={player.playing ? 'Pause' : 'Play'} icon={player.playing ? 'pause' : 'play'} class="main" disabled={!song} onclick={() => player.toggle()} />
				<IconButton label="Next" icon="next" class="bare" disabled={!canSkip || !player.hasNext} onclick={() => player.next()} />
				{#if settings.scene !== 'lyrics'}<IconButton label="Lyrics" icon="lyrics" class={['bare', shown.lyrics && 'on']} aria-pressed={shown.lyrics} onclick={toggleLyrics} />{/if}
				<IconButton label="Scene: {sceneNames[settings.scene]}" icon="scene" class="bare" onclick={nextScene} />
				<IconButton label="Customise" icon="customise" class="bare" aria-expanded={customising} onclick={() => (customising = !customising)} />
				<IconButton label="Use as a screen" icon="screen" class={['bare', party.role === 'speaker' && 'on']} onclick={() => (sharing = true)} />
				{#if lock.possible}<IconButton label="Lock" icon="unlock" class="bare" onclick={ask} />{/if}
				<IconButton label={full ? 'Leave full screen' : 'Full screen'} icon="fullscreen" class={['bare', full && 'on']} onclick={toggleFull} />
			</div>
			{#if customising}<Customise onclose={() => (customising = false)} />{/if}
		{/if}
	{/if}
</main>

{#if sharing}<Share onclose={() => (sharing = false)} />{/if}

<dialog bind:this={asking} aria-labelledby="pin-title">
	<h2 id="pin-title">{lock.on ? 'Unlock' : 'Lock this screen'}</h2>
	{#if !lock.on}<p>Clicks and keys do nothing until someone enters the PIN. It protects this app, not the browser or computer around it.</p>{/if}
	<form onsubmit={(e) => (e.preventDefault(), answer())}>
		<div class="field">
			<label for="pin">{lock.on ? 'PIN' : 'Choose a PIN of 4 to 8 digits'}</label>
			<input id="pin" type="password" inputmode="numeric" pattern="[0-9]{'{4,8}'}" title="4 to 8 digits" maxlength="8" autocomplete="off" required bind:value={pin} />
		</div>
		<p class="error" role="alert">{wrong}</p>
		<div class="row pair">
			<button>{lock.on ? 'Unlock' : 'Lock'}</button>
			<button type="button" class="quiet" onclick={() => asking?.close()}>Cancel</button>
		</div>
		{#if lock.on}<small>Forgot it? <button type="button" class="link" onclick={forgot}>Sign out</button> to remove the lock.</small>{/if}
	</form>
</dialog>

<style>
	main {
		/* Below it are the controls. On narrow screens they need two rows. */
		--floor: max(14vmin, 6rem);
		position: fixed;
		inset: 0;
		max-width: none;
		padding: 0;
		overflow: hidden;
		color: #fff;
		text-shadow: 0 1px 12px #000000a6;
	}
	.idle {
		cursor: none;
	}
	.stage {
		position: absolute;
		inset: 0;
		transition: translate 8s ease-in-out;
	}
	.blocked {
		position: absolute;
		inset: 1.25rem 0 auto;
		width: fit-content;
		max-width: calc(100% - 2rem);
		margin: 0 auto;
		padding: 0.6rem 1.25rem;
		border-radius: var(--radius);
		background: #fff;
		color: var(--bg);
		text-shadow: none;
	}
	.controls {
		position: absolute;
		inset: auto 0 max(1.25rem, env(safe-area-inset-bottom));
		width: fit-content;
		max-width: calc(100% - 1rem);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		margin: 0 auto;
		padding: 0.4rem 0.6rem;
		border: 1px solid var(--glass-line);
		border-radius: 36px;
		background: var(--glass-moving);
		text-shadow: none;
	}
	.controls :global(.on) {
		color: var(--accent);
	}
	dialog input {
		background: var(--well);
	}
	@media (width < 480px) {
		main {
			--floor: 9rem;
		}
	}
	@media (width < 420px) {
		.controls {
			gap: 0;
			padding-inline: 0.2rem;
		}
		.controls :global(button) {
			width: 42px;
		}
	}
</style>
