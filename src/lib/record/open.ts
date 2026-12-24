import { goto } from '$app/navigation';

/** Shows the record view on the whole screen. Browsers allow that only right after a click. */
export function openRecord() {
	// Not possible everywhere, such as on iPhones. The view fills the window then.
	void document.documentElement.requestFullscreen?.().catch(() => {});
	return goto('/record');
}
