/** Where the parts of a record player are, in units of its drawing */
export type Deck = {
	centre: { x: number; y: number };
	record: number;
	label: number;
	pivot: { x: number; y: number };
	arm: number;
	/** The arm's place next to the record, in degrees */
	rest: number;
	/** Whether turning further moves the needle inwards (-1) or outwards (1) */
	side: -1 | 1;
};

/** 1000 by 800 */
export const TURNTABLE: Deck = { centre: { x: 400, y: 400 }, record: 345, label: 128, pivot: { x: 850, y: 130 }, arm: 540, rest: 4, side: -1 };
/** 1000 by 1000, and the arm comes from outside. The needle stays on the left, which every wide screen shows. */
export const CLOSEUP: Deck = { centre: { x: 500, y: 500 }, record: 490, label: 182, pivot: { x: 328, y: -137 }, arm: 563, rest: 37, side: 1 };

/** Degrees that the arm, which hangs straight down at 0, turns to put the needle where the song is. */
export function armAngle(progress: number, { centre, record, label, pivot, arm, side }: Deck = TURNTABLE): number {
	const played = Math.min(1, Math.max(0, progress || 0));
	const outer = record * 0.97;
	const inner = label * 1.17;
	const radius = outer - (outer - inner) * played;
	const [dx, dy] = [pivot.x - centre.x, centre.y - pivot.y];
	const distance = Math.hypot(dx, dy);
	const degrees = 180 / Math.PI;
	const toCentre = Math.atan2(dx, dy) * degrees;
	const beside = Math.acos((distance ** 2 + arm ** 2 - radius ** 2) / (2 * distance * arm)) * degrees;
	return toCentre + side * beside;
}

/** Where the needle is when the arm has turned */
export function needle(angle: number, { pivot, arm }: Deck) {
	const turn = (angle * Math.PI) / 180;
	return { x: pivot.x - arm * Math.sin(turn), y: pivot.y + arm * Math.cos(turn) };
}
