<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { app } from '#lib/app.svelte.js';
	import { signOut } from '#lib/auth/session.js';
	import { clock, names } from '#lib/format.js';
	import { media } from '#lib/media.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import Backdrop from '#lib/record/Backdrop.svelte';
	import { Crackle } from '#lib/record/crackle.js';
	import { party } from '#lib/party/party.svelte.js';
	import Share from '#lib/record/Share.svelte';
	import Customise from '#lib/record/Customise.svelte';
	import Lines from '#lib/record/Lines.svelte';
	import { lock } from '#lib/record/lock.svelte.js';
	import { look } from '#lib/record/look.svelte.js';
	import Turntable from '#lib/record/Turntable.svelte';
	import { palette, pixelsOf } from '#lib/theme/colour.js';
	import Icon from '#lib/ui/Icon.svelte';
	import IconButton from '#lib/ui/IconButton.svelte';

	const song = $derived(player.current);
	const settings = $derived(look.now);
	const cover = $derived(song?.coverId ? media.url('images', song.coverId) : '');
	const next = $derived(player.queue.items[player.queue.index + 1]);
	const canSkip = $derived(player.canControl);
	let colours = $state.raw<string[]>([]);
	const vinylColour = $derived(settings.vinyl === 'cover' ? (colours[0] ?? '#15151a') : settings.vinylColour);
	const withText = $derived(settings.title || settings.clock || settings.progress || settings.next || settings.lyrics);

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
	let now = $state(new Date());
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
		const time = setInterval(() => (now = new Date()), 5000);
		const move = setInterval(() => (shift = { x: Math.random() * 24 - 12, y: Math.random() * 24 - 12 }), 60_000);
		return () => {
			clearTimeout(sleep);
			clearInterval(time);
			clearInterval(move);
			document.removeEventListener('visibilitychange', stayOn);
			document.removeEventListener('fullscreenchange', size);
			void screenLock?.release().catch(() => {});
			crackle.stop();
		};
	});
	$effect(() => {
		const audible = settings.crackle && player.playing && !player.muted;
		crackle.set(audible ? 0.09 * player.volume ** 2 : 0);
	});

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
		l: () => look.set({ lyrics: !look.now.lyrics }),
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
	<Backdrop {settings} {cover} {colours} />
	<div class={['stage', withText && 'split']} style:translate="{shift.x}px {shift.y}px">
		<div class="deck">
			<Turntable {song} {cover} playing={player.playing} progress={song ? player.position / song.duration : 0}
				vinyl={settings.vinyl} colour={vinylColour} rpm={settings.rpm} />
		</div>
		{#if withText}
			<div class="text">
				{#if settings.clock}<p class="clock">{now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</p>{/if}
				{#if song}
					{#if settings.title}
						<h1>{song.title}</h1>
						<p class="by">{names(song.artists)}</p>
						{#if song.album}<p class="album">{song.album}</p>{/if}
					{/if}
					{#if player.error}<p class="error" role="alert">{player.error}</p>{/if}
					{#if settings.progress}
						<div class="progress"><div style:width="{Math.min(100, (player.position / song.duration) * 100)}%"></div></div>
						<p class="times"><span>{clock(player.position)}</span><span>{clock(song.duration)}</span></p>
					{/if}
					{#if settings.lyrics}<Lines id={song.recordingId} />{/if}
					{#if settings.next && next}<p class="next">Next: {next.title} · {names(next.artists)}</p>{/if}
				{:else}
					<h1>Nothing is playing</h1>
					{#if !lock.on}<p><a href="/">Choose some music</a></p>{/if}
				{/if}
			</div>
		{/if}
	</div>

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
				<IconButton label="Lyrics" icon="lyrics" class={['bare', settings.lyrics && 'on']} aria-pressed={settings.lyrics} onclick={() => look.set({ lyrics: !settings.lyrics })} />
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
		display: grid;
		place-items: center;
		padding: 5vmin 5vmin 14vmin;
		transition: translate 8s ease-in-out;
	}
	.deck {
		width: min(100%, 92vh);
	}
	.split {
		align-content: center;
		gap: 4vmin;
	}
	.split .deck {
		width: min(100%, 58vh);
	}
	.text {
		width: 100%;
		max-width: 60rem;
		text-align: center;
	}
	h1 {
		margin: 0;
		font-size: clamp(1.7rem, 5.6vmin, 5rem);
		font-weight: 600;
	}
	.by {
		margin: 0.2em 0 0;
		font-size: clamp(1.1rem, 3.3vmin, 2.8rem);
	}
	.album,
	.next,
	.times {
		margin: 0.3em 0 0;
		color: #ffffffbf;
		font-size: clamp(0.95rem, 2.2vmin, 1.8rem);
	}
	.next {
		margin-top: 1.4em;
	}
	.clock {
		margin: 0 0 0.3em;
		font-size: clamp(1.5rem, 6vmin, 5rem);
		font-weight: 300;
		font-variant-numeric: tabular-nums;
	}
	.progress {
		height: max(4px, 0.6vmin);
		margin-top: 3vmin;
		overflow: hidden;
		border-radius: 9px;
		background: #ffffff33;
	}
	.progress div {
		height: 100%;
		border-radius: 9px;
		background: #fff;
	}
	.times {
		display: flex;
		justify-content: space-between;
		margin-bottom: 1.4em;
		font-variant-numeric: tabular-nums;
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
	@media (orientation: landscape) {
		.split {
			grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
			gap: 5vw;
			padding-inline: 5vw;
		}
		.split .deck {
			width: min(100%, 100vh);
		}
		.split .text {
			text-align: left;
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
