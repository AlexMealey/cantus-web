<script lang="ts">
	import type { QueueItem } from '#lib/player/items.js';
	import type { Action } from './menu.svelte.js';
	import SongRow from './SongRow.svelte';

	type Props = {
		items: QueueItem[];
		onplay: (index: number) => void;
		/** Allows reordering, by dragging or from each song's menu. */
		onmove?: (from: number, to: number) => void;
		onremove?: (index: number) => void;
		removeLabel?: string;
		/** Position of the current song, for lists that can hold it twice */
		current?: number;
	};
	let { items, onplay, onmove, onremove, removeLabel = 'Remove', current }: Props = $props();
	/** A long press opens the menu on touch screens, so only a mouse can drag. */
	const mouse = matchMedia('(pointer: fine)').matches;
	let dragged = $state<number>();
	let over = $state<number>();

	function actions(index: number): Action[] {
		const list: Action[] = [];
		if (onmove && index > 0) {
			list.push({ label: 'Move up', icon: 'up', run: () => onmove(index, index - 1) });
			list.push({ label: 'Move to top', icon: 'top', run: () => onmove(index, 0) });
		}
		if (onmove && index + 1 < items.length) list.push({ label: 'Move down', icon: 'down', run: () => onmove(index, index + 1) });
		if (onremove && index !== current) list.push({ label: removeLabel, icon: 'remove', run: () => onremove(index) });
		return list;
	}

	function drop(event: DragEvent, index: number) {
		event.preventDefault();
		if (dragged !== undefined && dragged !== index) onmove?.(dragged, index);
		dragged = over = undefined;
	}
</script>

<ol>
	{#each items as item, index (item)}
		<!-- Dragging is an extra; the menu offers the same moves. -->
		<li
			class={{ over: over === index && dragged !== index, dragged: dragged === index }}
			draggable={!!onmove && mouse}
			ondragstart={() => (dragged = index)}
			ondragover={(e) => dragged !== undefined && (e.preventDefault(), (over = index))}
			ondragend={() => (dragged = over = undefined)}
			ondrop={(e) => drop(e, index)}
		>
			<SongRow {item} onplay={() => onplay(index)} actions={actions(index)}
				current={current === undefined ? undefined : current === index} />
		</li>
	{/each}
</ol>

<style>
	ol {
		list-style: none;
		margin: 0 0 1.5rem;
		padding: 0;
	}
	li {
		border-radius: 16px;
	}
	.over {
		outline: 2px solid var(--accent);
	}
	.dragged {
		opacity: 0.5;
	}
</style>
