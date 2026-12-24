import { untrack } from 'svelte';
import { goto } from '$app/navigation';
import { page } from '$app/state';

/** Does what `?do=` in the address asks for, once. Menus elsewhere use it to open a page's dialogs. */
export function requested(ready: () => boolean, handlers: Record<string, () => unknown>) {
	$effect(() => {
		const what = page.url.searchParams.get('do');
		if (!what || !ready()) return;
		untrack(() => {
			void goto(page.url.pathname, { replace: true, reset: false }).then(() => handlers[what]?.());
		});
	});
}
