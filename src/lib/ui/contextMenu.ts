import type { Attachment } from 'svelte/attachments';
import { menu, type Target } from './menu.svelte';

const RIGHT = 2;

/**
 * Opens the app's menu on a right click, a long press or the keyboard's menu
 * key. Shift, text fields and selected text get the browser's own menu.
 */
export const contextMenu =
	(find: () => Target | undefined): Attachment<HTMLElement> =>
	(node) => {
		function open(event: MouseEvent) {
			const at = event.target as Element;
			// Shift and F10 is the keyboard's way to ask for this menu.
			if (event.defaultPrevented || (event.shiftKey && event.button === RIGHT)) return;
			if (at.closest('input, textarea, select, dialog')) return;
			const selection = getSelection();
			if (selection && !selection.isCollapsed && selection.containsNode(at, true)) return;
			const target = find();
			if (!target) return;
			event.preventDefault();
			const box = at.getBoundingClientRect();
			const mouse = event.button === RIGHT || event.clientX || event.clientY;
			menu.open(target, mouse ? { x: event.clientX, y: event.clientY } : { x: box.left + 16, y: box.top + 16 });
		}
		node.addEventListener('contextmenu', open);
		return () => node.removeEventListener('contextmenu', open);
	};
