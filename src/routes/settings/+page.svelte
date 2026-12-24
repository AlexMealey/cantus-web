<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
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
	import LogoSettings from '#lib/ui/LogoSettings.svelte';
	import SmallFiles from '#lib/ui/SmallFiles.svelte';
	import TagSettings from '#lib/ui/TagSettings.svelte';
	import Password from '#lib/ui/Password.svelte';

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
	import Icon from '#lib/ui/Icon.svelte';
</script>

<main>
	<h1>Settings</h1>
	<p class="muted">Signed in as {app.user?.username} on {app.server?.origin}</p>
	<p class="error" role="alert">{error}</p>
	<p role="status">{status}</p>

	<nav class="row" aria-label="Library">
		<a class="button quiet" href="/party"><Icon name="party" size={20} />Listen together</a>
		{#if downloads.supported}<a class="button quiet" href="/downloads"><Icon name="download" size={20} />Downloads</a>{/if}
		{#if app.can('upload') || app.can('edit_any')}<a class="button quiet" href="/history"><Icon name="history" size={20} />History and undo</a>{/if}
		{#if app.can('merge')}<a class="button quiet" href="/duplicates"><Icon name="copy" size={20} />Duplicates</a>{/if}
	</nav>

	{#if app.can('manage_users')}<p class="people"><a class="button quiet" href="/people"><Icon name="people" size={20} />Manage people</a></p>{/if}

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

	{#if install.possible}
		<section>
			<h2>App</h2>
			<p>Install Cantus to open it like any other app, with its own window and icon.</p>
			<button onclick={() => install.start()}><Icon name="download" size={20} />Install</button>
		</section>
	{/if}

	{#if downloads.supported}
		<section>
			<h2>Downloads</h2>
			<DownloadSettings />
		</section>
	{/if}

	{#if app.user?.role === 'admin'}
		<section>
			<h2>Online lookups</h2>
			<form onsubmit={(e) => (e.preventDefault(), saveContact())}>
				<div class="field">
					<label for="contact">Contact address</label>
					<input id="contact" bind:value={contact} disabled={contact === undefined} placeholder="Email or web address" autocomplete="off" aria-describedby="contact-hint" />
					<small id="contact-hint">MusicBrainz, the Cover Art Archive and LRCLIB want to know whom to contact about an app's requests. Your server sends them this address, with the titles and artists it looks up. Lookups are off while this is empty.</small>
				</div>
				<button disabled={busy}>Save address</button>
			</form>
		</section>
		<section>
			<h2>Tags</h2>
			<TagSettings />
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
	{/if}

	<section>
		<h2>Devices</h2>
		<ul class="list">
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
		<h2>Password</h2>
		<form onsubmit={(e) => (e.preventDefault(), changePassword())}>
			<input type="text" hidden autocomplete="username" value={app.user?.username} />
			<Password id="current" label="Current password" bind:value={current} />
			<Password id="next" label="New password" bind:value={next} isNew />
			<button disabled={busy}>Change password</button>
		</form>
	</section>
	<dialog bind:this={leaving} aria-labelledby="leave-title">
		<h2 id="leave-title">Sign out and remove downloads?</h2>
		<p>Your downloads are deleted from this device. The library on the server stays as it is.</p>
		<div class="row">
			<button class="danger" disabled={busy} onclick={leave}>Sign out</button>
			<button class="quiet" onclick={() => leaving?.close()}>Stay signed in</button>
		</div>
	</dialog>
</main>

<style>
	.field {
		max-width: 26rem;
		margin-bottom: 1.25rem;
	}
	@media (width >= 800px) {
		.people {
			display: none; /* The sidebar links to it. */
		}
	}
</style>
