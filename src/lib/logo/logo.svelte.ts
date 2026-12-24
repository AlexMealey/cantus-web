import { MediaQuery } from 'svelte/reactivity';
import { load, save } from '../preferences';
import { DEFAULT_ACCENT, theme } from '../theme/theme.svelte';
import { draw, type Shape } from './draw';
import { colours, type LogoLook } from './look';

const defaults = { shape: 'record' as Shape, look: 'auto' as LogoLook, south: false };
const KEY = 'cantus.logo';
const HOUR = 3_600_000;

/** How the logo looks on this device, today. */
class Logo {
	private saved = $state.raw(load(KEY, defaults));
	private light = new MediaQuery('prefers-color-scheme: light');
	private today = $state.raw(new Date());

	get now() {
		return this.saved;
	}

	set(change: Partial<typeof defaults>) {
		this.saved = { ...this.saved, ...change };
		save(KEY, this.saved);
	}

	/** `id` makes names inside the drawing unique on the page. */
	svg(id: string, plain = false): string {
		const { shape, look, south } = this.saved;
		// The default accent has its own shade on each background.
		const accent = theme.accent === DEFAULT_ACCENT ? undefined : theme.accent;
		const drawn = colours({ look, light: this.light.current, accent, date: this.today, south });
		return draw(shape, drawn, { id, plain });
	}

	/** Call from one component; keeps the date and the browser tab's icon up to date. */
	follow() {
		$effect(() => {
			const refresh = () => (this.today = new Date());
			const timer = setInterval(refresh, HOUR);
			document.addEventListener('visibilitychange', refresh);
			return () => {
				clearInterval(timer);
				document.removeEventListener('visibilitychange', refresh);
			};
		});
		const icon = $derived(this.svg('tab', true));
		$effect(() => {
			const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
			if (!link) return;
			link.type = 'image/svg+xml';
			link.href = `data:image/svg+xml,${encodeURIComponent(icon)}`;
		});
	}
}

export const logo = new Logo();
