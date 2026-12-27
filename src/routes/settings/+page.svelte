<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { messageOf, unwrap, type Schemas } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { size } from '#lib/format.js';
	import { signOut } from '#lib/auth/session.js';
	import { theme, type AccentSource } from '#lib/theme/theme.svelte.js';
	import { install } from '#lib/install.svelte.js';
	import { downloads } from '#lib/offline/downloads.svelte.js';
	import { player } from '#lib/player/player.svelte.js';
	import { quality } from '#lib/player/quality.svelte.js';
	import ColourPicker from '#lib/ui/ColourPicker.svelte';
	import DownloadSettings from '#lib/ui/DownloadSettings.svelte';
	import People from '#lib/ui/People.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import IconButton from '#lib/ui/IconButton.svelte';
	import LogoSettings from '#lib/ui/LogoSettings.svelte';
	import LyricsSettings from '#lib/ui/LyricsSettings.svelte';
	import SmallFiles from '#lib/ui/SmallFiles.svelte';
	import TagSettings from '#lib/ui/TagSettings.svelte';
	import Password from '#lib/ui/Password.svelte';
	import UpdateButton from '#lib/ui/UpdateButton.svelte';
	import { update } from '#lib/update.svelte.js';
	import { uploads } from '#lib/upload/uploads.svelte.js';

	let devices = $state.raw<Schemas['Device'][]>([]);
	let current = $state('');
	let next = $state('');
	let busy = $state(false);
	let error = $state('');
	let leaving = $state<HTMLDialogElement>();
	let status = $state('');
	/** Nothing until it is loaded */
	let contact = $state<string>();
	let backup = $state.raw<Schemas['BackupStatus']>();

	const load = async () => (devices = await unwrap(app.api.GET('/api/v1/me/devices')));
	onMount(() =>
		run(async () => {
			await load();
			if (app.user?.role === 'admin') {
				contact = (await unwrap(app.api.GET('/api/v1/settings/lookup'))).contact ?? '';
				backup = await unwrap(app.api.GET('/api/v1/settings/backup'));
			}
		})
	);

	const saveContact = () =>
		run(async () => {
			const saved = await unwrap(app.api.PUT('/api/v1/settings/lookup', { body: { contact } }));
			contact = saved.contact ?? '';
			status = contact ? 'Online lookups are on.' : 'Online lookups are off.';
		});


	async function run(work: () => Promise<unknown>) {
		busy = true;
		error = status = '';
		try {
			await work();
		} catch (e) {
			error = messageOf(e);
		}
		busy = false;
	}

	const changePassword = () =>
		run(async () => {
			await unwrap(app.api.PUT('/api/v1/me/password', { body: { current_password: current, new_password: next } }));
			current = next = '';
			status = 'Password changed. Your other devices were signed out.';
			await load();
		});

	const remove = (id: string) =>
		run(async () => {
			await unwrap(app.api.DELETE('/api/v1/me/devices/{id}', { params: { path: { id } } }));
			await load();
		});

	/** Whoever uses this device next should not find someone else's music. */
	const leave = () =>
		run(async () => {
			leaving?.close();
			await downloads.clear();
			await signOut(app.server!);
			await goto('/');
		});

	const date = (seconds: number) => new Date(seconds * 1000).toLocaleDateString(undefined, { dateStyle: 'medium' });

	type Tab = 'general' | 'music' | 'people' | 'server' | 'account';
	const tabs = $derived<{ id: Tab; label: string }[]>([
		{ id: 'general', label: 'General' },
		...(quality.supported || downloads.supported ? [{ id: 'music', label: 'Music' } as const] : []),
		...(app.can('manage_users') ? [{ id: 'people', label: 'People' } as const] : []),
		...(app.user?.role === 'admin' ? [{ id: 'server', label: 'Server' } as const] : []),
		{ id: 'account', label: 'Account' }
	]);
	// In the address, so that a reload or going back returns to the same one.
	const tab = $derived(tabs.find(({ id }) => id === page.url.searchParams.get('tab'))?.id ?? 'general');

	// Phones have the account on a screen of its own, which leads to the other settings.
	const phone = new MediaQuery('width < 800px');
	const alone = $derived(phone.current && tab === 'account');
	const shown = $derived(phone.current ? tabs.filter(({ id }) => id !== 'account') : tabs);

	function choose(id: Tab) {
		error = status = '';
		return goto(`/settings?tab=${id}`, { replace: true, reset: false });
	}

	/** Arrow keys move between tabs, like in other apps. */
	function keys(event: KeyboardEvent) {
		const now = shown.findIndex(({ id }) => id === tab);
		const to = { ArrowRight: now + 1, ArrowLeft: now - 1, Home: 0, End: shown.length - 1 }[event.key];
		if (to === undefined) return;
		event.preventDefault();
		const { id } = shown[(to + shown.length) % shown.length];
		document.getElementById(`tab-${id}`)?.focus();
		void choose(id);
	}
</script>

{#snippet password()}
	<form onsubmit={(e) => (e.preventDefault(), changePassword())}>
		<input type="text" hidden autocomplete="username" value={app.user?.username} />
		<Password id="current" label="Current password" bind:value={current} />
		<Password id="next" label="New password" bind:value={next} isNew />
		<button disabled={busy}>Change password</button>
	</form>
{/snippet}

<main>
	<div class="top">
		{#if alone}
			<IconButton label="Home" icon="back" href="/" />
			<h1>Account</h1>
			<IconButton label="Settings" icon="settings" href="/settings" />
		{:else}
			{#if phone.current}<IconButton label="Account" icon="back" href="/settings?tab=account" />{/if}
			<h1>Settings</h1>
		{/if}
	</div>
	<p class="muted">Signed in as {app.user?.username} on {app.server?.origin}</p>
	<p class="error" role="alert">{error}</p>
	<p role="status">{status}</p>

	{#if (alone || !phone.current) && (downloads.supported || app.can('upload') || app.can('edit_any') || app.can('merge'))}
		<nav class={alone ? 'links rows' : 'row'} aria-label="Library">
			{#if downloads.supported}<a class="button quiet" href="/downloads"><Icon name="download" size={20} />Downloads</a>{/if}
			{#if app.can('upload') || app.can('edit_any')}<a class="button quiet" href="/history"><Icon name="history" size={20} />History and undo</a>{/if}
			{#if app.can('merge')}<a class="button quiet" href="/duplicates"><Icon name="copy" size={20} />Duplicates</a>{/if}
		</nav>
	{/if}

	{#if !alone}<div class="tabs" role="tablist" aria-label="Settings">
		{#each shown as { id, label } (id)}
			<button type="button" role="tab" id="tab-{id}" class={{ quiet: id !== tab }} aria-selected={id === tab} aria-controls="panel"
				tabindex={id === tab ? 0 : -1} onclick={() => choose(id)} onkeydown={keys}>{label}</button>
		{/each}
	</div>{/if}

	<div class="panel" role={alone ? undefined : 'tabpanel'} id="panel" aria-labelledby={alone ? undefined : `tab-${tab}`}>
		{#if tab === 'general'}
			<section>
				<h2>Look</h2>
				<div class="field">
					<label for="source">Accent colour comes from</label>
					<select id="source" bind:value={() => theme.source, (source: AccentSource) => theme.set({ source })}>
						<option value="colour">My colour</option>
						<option value="artwork">The cover of the current song</option>
						<option value="playlist">The current playlist</option>
					</select>
				</div>
				<div class="field">
					<ColourPicker label="My colour" bind:value={() => theme.colour, (colour) => theme.set({ colour })}
						hint="Also used when a cover or playlist has no colour. Dark colours are lightened so that text stays readable." />
				</div>
				<label class="check glass">
					<input type="checkbox" role="switch" aria-describedby="glass-hint" bind:checked={() => theme.glass, (glass) => theme.set({ glass })} />
					See-through buttons and bars
				</label>
				<small id="glass-hint">Turn this off if scrolling is not smooth, or to save battery.</small>
				<LogoSettings />
			</section>

			{#if install.possible || update.supported}
				<section>
					<h2>App</h2>
					{#if update.ready}
						<p>{uploads.unfinished ? 'A new version is ready. You can update once your music is added.' : 'A new version is ready. Updating restarts the app.'}</p>
						<UpdateButton />
					{:else if update.supported}
						<button class="quiet" disabled={update.checking} onclick={() => update.check()}>
							<Icon name="refresh" size={20} />{update.checking ? 'Checking…' : 'Check for updates'}
						</button>
						<p role="status">{update.result}</p>
					{/if}
					{#if install.possible}
						<p>Install Cantus to open it like any other app, with its own window and icon.</p>
						<button onclick={() => install.start()}><Icon name="download" size={20} />Install</button>
					{/if}
				</section>
			{/if}
		{:else if tab === 'music'}
			{#if quality.supported}
				<section>
					<h2>Sound</h2>
					<label class="check">
						<input type="checkbox" role="switch" aria-describedby="original-hint"
							bind:checked={() => quality.always, (always) => (quality.setAlways(always), void player.applyQuality())} />
						Always play originals
					</label>
					<small id="original-hint">Otherwise this device streams smaller files where the server has them. You can also choose high quality for single songs and albums in their menus.</small>
				</section>
			{/if}

			{#if downloads.supported}
				<section>
					<h2>Downloads</h2>
					<DownloadSettings />
				</section>
			{/if}
		{:else if tab === 'people'}
			<section>
				<h2>People</h2>
				<People />
			</section>
		{:else if tab === 'server'}
			<section>
				<h2>Online lookups</h2>
				<form onsubmit={(e) => (e.preventDefault(), saveContact())}>
					<div class="field">
						<label for="contact">Contact address</label>
						<input id="contact" bind:value={contact} disabled={contact === undefined} placeholder="Email or web address" autocomplete="off" aria-describedby="contact-hint" />
						<small id="contact-hint">MusicBrainz, the Cover Art Archive and LRCLIB want to know whom to contact about an app's requests. Your server sends them this address, and the titles, artists and lengths of all music that anyone adds, to find details, covers and lyrics. Nothing is sent while this is empty.</small>
					</div>
					<button disabled={busy}>Save address</button>
				</form>
			</section>
			<section>
				<h2>Tags</h2>
				<TagSettings />
			</section>
			<section>
				<h2>Lyrics</h2>
				<LyricsSettings />
			</section>
			<section>
				<h2>Smaller files</h2>
				<SmallFiles />
			</section>
			{#if backup}
				<section>
					<h2>Backups</h2>
					{#if backup.last}
						<p class={{ error: backup.overdue }}>
							{backup.overdue ? 'Nightly backups have stopped. The server’s log says why. The last one is from' : 'The database was last backed up on'}
							{date(backup.last.created_at)} ({size(backup.last.size)}).
						</p>
					{:else}
						<p>The server backs up its database every night. The first backup is still to come.</p>
					{/if}
					<p class="muted">These copies are on the server’s own disk. Copy them and the music to another place regularly.</p>
				</section>
			{/if}
		{:else}
			<section>
				<h2>Devices</h2>
				<ul class="list rows">
					{#each devices as device (device.id)}
						<li>
							<div>
								{device.device_name}
								<small>{device.current ? 'This device' : `Last used ${date(device.last_used_at)}`}</small>
							</div>
							{#if !device.current}
								<button class="quiet" disabled={busy} aria-label="Sign out {device.device_name}" onclick={() => remove(device.id)}>Sign out</button>
							{/if}
						</li>
					{/each}
				</ul>
				<button class="quiet" disabled={busy} onclick={() => (downloads.collections.length ? leaving?.showModal() : leave())}><Icon name="leave" size={20} />Sign out of this device</button>
			</section>

			<section>
				{#if alone}
					<details class="rows">
						<summary>Change password</summary>
						{@render password()}
					</details>
				{:else}
					<h2>Password</h2>
					{@render password()}
				{/if}
			</section>
		{/if}
	</div>

	<dialog bind:this={leaving} aria-labelledby="leave-title">
		<h2 id="leave-title">Sign out and remove downloads?</h2>
		<p>Your downloads are deleted from this device. The library on the server stays as it is.</p>
		<div class="row pair">
			<button class="danger" disabled={busy} onclick={leave}>Sign out</button>
			<button class="quiet" onclick={() => leaving?.close()}>Stay signed in</button>
		</div>
	</dialog>
</main>

<style>
	.top {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		margin-bottom: 1rem;
	}
	.top h1 {
		flex: 1;
		min-width: 0;
		margin: 0;
	}
	.links {
		display: grid;
		margin-top: 1rem;
	}
	/* Rows that lead to other pages */
	.links a {
		--chevron: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%23a9a9b6' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 4 4 4-4 4'/%3E%3C/svg%3E");
		justify-content: flex-start;
		padding-inline: 0;
		border-radius: 0;
		background: var(--chevron) no-repeat right center;
		box-shadow: none;
	}
	details form {
		padding: 0.25rem 0 14px;
		border: 0;
	}
	details summary {
		display: flex;
		align-items: center;
	}
	.tabs {
		display: flex;
		gap: 0.4rem;
		margin-top: 1.5rem;
		/* Room for the focus ring */
		padding: 5px;
		margin-inline: -5px;
		overflow-x: auto;
	}
	.tabs button {
		flex-shrink: 0;
	}
	.panel > :global(section:first-child) {
		margin-top: 1.5rem;
	}
	@media (width < 480px) {
		.tabs {
			gap: 0.25rem;
		}
		.tabs button {
			flex: 1 0 auto;
			padding-inline: 0.65rem;
			font-size: 0.9rem;
		}
	}
	.field {
		max-width: 26rem;
		margin-bottom: 1.25rem;
	}
</style>
