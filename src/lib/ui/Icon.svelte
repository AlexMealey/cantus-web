<script module lang="ts">
	// Outlines on a 24 by 24 grid.
	const paths = {
		home: 'M4 10.5 12 4l8 6.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM9.5 20v-4a2.5 2.5 0 0 1 5 0v4',
		search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13M15.3 15.3 20 20',
		playlist: 'M4 6h12M4 11h8M4 16h6M14.5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M17 17.5V10l3.5 1.5',
		shuffle: 'M3 7h3.5c1.5 0 2.7.7 3.5 2l4 6c.8 1.3 2 2 3.5 2H21M3 17h3.5c1.5 0 2.7-.7 3.5-2M14 9c.8-1.3 2-2 3.5-2H21M18.5 4.5 21 7l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5',
		loop: 'M17 3l3 3-3 3M20 6H8a4 4 0 0 0-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 0 0 4-4v-1',
		loopOne: 'M17 3l3 3-3 3M20 6H8a4 4 0 0 0-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 0 0 4-4v-1M11 10.5l1.5-1v5',
		volume: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
		muted: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
		add: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 8v8M8 12h8',
		lyrics: 'M4 6h16M4 11h10M4 16h7M16.5 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18.5 18v-6.5l2.5 1',
		download: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14',
		remove: 'M6 6l12 12M18 6 6 18',
		party: 'M4 15v-2.5a8 8 0 0 1 16 0V15M4 15.5a1.5 1.5 0 0 1 1.5-1.5H7v6H5.5A1.5 1.5 0 0 1 4 18.5zM20 15.5a1.5 1.5 0 0 0-1.5-1.5H17v6h1.5a1.5 1.5 0 0 0 1.5-1.5z',
		people: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 19.5c0-3 2.9-5 6.5-5s6.5 2 6.5 5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.9c2.1.7 3.5 2.4 3.5 4.6',
		settings: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M8 20a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
		show: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
		hide: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M4 4l16 16'
	};
	// Filled shapes
	const solid = {
		play: 'M7 4v16l13-8z',
		pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
		next: 'M5 4v16l10-8zM17 4h3v16h-3z',
		previous: 'M19 4v16L9 12zM4 4h3v16H4z',
		more: 'M5 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4M19 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4'
	};
	export type IconName = keyof typeof paths | keyof typeof solid;
</script>

<script lang="ts">
	let { name }: { name: IconName } = $props();
</script>

{#if name in solid}
	<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
		<path d={solid[name as keyof typeof solid]} />
	</svg>
{:else}
	<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d={paths[name as keyof typeof paths]} />
	</svg>
{/if}
