<script lang="ts">
	import { unwrap } from '#lib/api/client.js';
	import { app } from '#lib/app.svelte.js';
	import { fetched } from '#lib/fetched.svelte.js';
	import { size } from '#lib/format.js';
	import IconButton from '#lib/ui/IconButton.svelte';
	import LookupSettings from '#lib/ui/LookupSettings.svelte';
	import LyricsSettings from '#lib/ui/LyricsSettings.svelte';
	import SmallFiles from '#lib/ui/SmallFiles.svelte';
	import TagSettings from '#lib/ui/TagSettings.svelte';

	const admin = $derived(app.user?.role === 'admin');
	const backup = fetched(async () => (admin ? unwrap(app.api.GET('/api/v1/settings/backup')) : undefined));
	const date = (seconds: number) => new Date(seconds * 1000).toLocaleDateString(undefined, { dateStyle: 'medium' });
</script>

<main>
	<div class="top">
		<IconButton label="Settings" icon="back" href="/settings" />
		<h1>Server settings</h1>
	</div>
	{#if !admin}
		<p>Only administrators can change these settings.</p>
	{:else}
		<p class="muted">For everyone on {app.server?.name}</p>
		<section>
			<h2>Online lookups</h2>
			<LookupSettings />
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
		<section>
			<h2>Backups</h2>
			<p class="error" role="alert">{backup.error}</p>
			{#if backup.data}
				{#if backup.data.last}
					<p class={{ error: backup.data.overdue }}>
						{backup.data.overdue ? 'Nightly backups have stopped. The server’s log says why. The last one is from' : 'The database was last backed up on'}
						{date(backup.data.last.created_at)} ({size(backup.data.last.size)}).
					</p>
				{:else}
					<p>The server backs up its database every night. The first backup is still to come.</p>
				{/if}
				<p class="muted">These copies are on the server’s own disk. Copy them and the music to another place regularly.</p>
			{/if}
		</section>
	{/if}
</main>

<style>
	.top {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		margin-bottom: 1rem;
	}
	h1 {
		margin: 0;
	}
</style>
