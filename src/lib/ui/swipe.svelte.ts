import { untrack } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import type { QueueItem } from '../player/items';
import { player } from '../player/player.svelte';

type Options = {
	/** How far the songs are apart, in pixels */
	width: (node: HTMLElement) => number;
	up?: () => void;
	down?: () => void;
};
type Held = { current: QueueItem; last: QueueItem | null | undefined; next: QueueItem | null | undefined };
type Point = { x: number; y: number; time: number };

/** Fingers are never quite still. Below this many pixels it is a tap. */
const SLACK = 10;
/** Up or down, this many pixels are enough. */
const FAR = 60;
/** Pixels per millisecond of a flick, which may be shorter */
const FAST = 0.4;
/** How long a listening party may take to change the song */
const PATIENCE = 1000;

/** Changes the song on phones: left for the next one, right for the one before. */
export class Swipe {
	x = $state(0);
	y = $state(0);
	/** Whether it moves by itself, after the finger has let go */
	settling = $state(false);
	/** What the screen shows from the start of a swipe until its end, although the player is ahead by then */
	private held = $state.raw<Held>();
	private side = $state(0);
	private width = $state(0);
	/** The slide is over, but the player may not have changed the song yet. */
	private arrived = $state(false);
	private timer?: ReturnType<typeof setTimeout>;

	/** The current song, and during a swipe the one that comes into view. */
	songs = $derived.by(() => {
		const current = this.held?.current ?? player.current;
		if (!current) return [];
		const songs: { item: QueueItem; left: number; key: unknown }[] = [{ item: current, left: 0, key: current }];
		const other = this.side > 0 ? this.held?.next : this.side < 0 ? this.held?.last : undefined;
		// As its own key, a song keeps its cover when it moves to the middle.
		if (other) songs.push({ item: other, left: this.side * this.width, key: other === current ? 'again' : other });
		return songs;
	});

	private reset() {
		clearTimeout(this.timer);
		this.held = undefined;
		this.settling = this.arrived = false;
		this.x = this.y = this.side = 0;
	}

	/** Slides to `x`. If the song changes, it stays there until the player has followed. */
	private settle(node: HTMLElement, x: number, changes: boolean) {
		this.settling = true;
		[this.x, this.y] = [x, 0];
		const slide = parseFloat(getComputedStyle(node).getPropertyValue('--slide')) * 1000 || 0;
		this.timer = setTimeout(() => {
			if (!changes) return this.reset();
			this.arrived = true;
			this.timer = setTimeout(() => this.reset(), PATIENCE);
		}, slide);
	}

	private hold(width: number) {
		this.reset();
		this.width = width;
		const allowed = player.canControl;
		this.held = {
			current: player.current!,
			last: allowed ? player.neighbour(true) : undefined,
			next: allowed ? player.neighbour(false) : undefined
		};
	}

	private follow(dx: number) {
		const { last, next } = this.held!;
		if (dx) this.side = dx < 0 ? 1 : -1;
		const leads = (dx < 0 ? next : last) !== undefined;
		this.x = leads ? Math.max(-this.width, Math.min(this.width, dx)) : dx / 5;
	}

	private release(node: HTMLElement, dx: number) {
		const { current, last, next } = this.held!;
		const target = dx < 0 ? next : last;
		// Another song may have started under the finger.
		if (!dx || !player.canControl || player.current !== current) return this.settle(node, 0, false);
		if (target === undefined) {
			if (dx > 0) player.back(); // Starts again.
			return this.settle(node, 0, false);
		}
		if (dx < 0) player.next();
		else player.back();
		this.settle(node, dx < 0 ? -this.width : this.width, target !== current);
	}

	attach = ({ width, up, down }: Options): Attachment<HTMLElement> => (node) => {
		let start: (Point & { id: number }) | undefined;
		let axis: 'x' | 'y' | undefined;
		let recent: Point[] = [];
		let swiped = false;

		const point = (event: PointerEvent): Point => ({ x: event.clientX, y: event.clientY, time: event.timeStamp });

		/** How far the finger went if that was meant, or else 0 */
		function meant(end: Point, way: 'x' | 'y', far: number) {
			const distance = end[way] - start![way];
			const from = recent.find((one) => end.time - one.time < 100) ?? end;
			const speed = ((end[way] - from[way]) / Math.max(end.time - from.time, 1)) * Math.sign(distance);
			// Going back quickly takes it back.
			if (speed < -FAST) return 0;
			return Math.abs(distance) > far || speed > FAST ? distance : 0;
		}

		function onDown(event: PointerEvent) {
			if (!event.isPrimary) return;
			swiped = false;
			start = axis = undefined;
			if (event.pointerType === 'mouse' || !matchMedia('(width < 800px)').matches || !player.current) return;
			start = { ...point(event), id: event.pointerId };
			recent = [start];
		}
		const onMove = (event: PointerEvent) => {
			if (event.pointerId !== start?.id) return;
			const at = point(event);
			const [dx, dy] = [at.x - start.x, at.y - start.y];
			recent = [...recent.filter((one) => at.time - one.time < 100), at];
			if (!axis) {
				if (Math.hypot(dx, dy) < SLACK) return;
				axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
				swiped = true;
				// The cover under the finger may go away before the finger does.
				node.setPointerCapture(event.pointerId);
				this.hold(width(node));
			}
			if (axis === 'x') this.follow(dx);
			else if (down) this.y = Math.max(0, dy) / 3;
		};
		const onUp = (event: PointerEvent) => {
			if (event.pointerId !== start?.id) return;
			const end = point(event);
			if (axis === 'x') this.release(node, meant(end, 'x', this.width * 0.3));
			else if (axis === 'y') {
				const dy = meant(end, 'y', FAR);
				this.settle(node, 0, false);
				if (dy < 0) up?.();
				else if (dy > 0) down?.();
			}
			start = axis = undefined;
		};
		const onCancel = () => {
			if (axis) this.settle(node, 0, false);
			start = axis = undefined;
		};
		/** The end of a swipe is no tap. The keyboard's clicks have no detail. */
		function onClick(event: MouseEvent) {
			if (!swiped || !event.detail) return;
			event.preventDefault();
			event.stopPropagation();
		}

		$effect(() => {
			if (this.arrived && player.current !== this.held?.current) untrack(() => this.reset());
		});
		const stop = new AbortController();
		const { signal } = stop;
		node.addEventListener('pointerdown', onDown, { signal });
		node.addEventListener('pointermove', onMove, { signal });
		node.addEventListener('pointerup', onUp, { signal });
		node.addEventListener('pointercancel', onCancel, { signal });
		node.addEventListener('contextmenu', onCancel, { signal });
		node.addEventListener('click', onClick, { signal, capture: true });
		return () => {
			stop.abort();
			untrack(() => this.reset());
		};
	};
}
