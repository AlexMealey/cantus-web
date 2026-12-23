<script lang="ts">
	import { app } from '#lib/app.svelte.js';
</script>

<main>
	<h1>Library</h1>
	<p class="muted">Signed in as {app.user?.username}. Music will appear here once uploading is built.</p>
</main>
