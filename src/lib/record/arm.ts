// The turntable's measurements, in units of its drawing (1000 by 800).
export const CENTRE = { x: 400, y: 400 };
export const RECORD = 345;
export const LABEL = 128;
export const PIVOT = { x: 850, y: 130 };
export const ARM = 540;
/** Next to the record */
export const REST = 4;

const OUTER = RECORD - 10;
const INNER = LABEL + 22;

/** Degrees that the arm, which hangs straight down at 0, turns to put the needle where the song is. */
export function armAngle(progress: number): number {
	const played = Math.min(1, Math.max(0, progress || 0));
	const radius = OUTER - (OUTER - INNER) * played;
	const [dx, dy] = [PIVOT.x - CENTRE.x, CENTRE.y - PIVOT.y];
	const distance = Math.hypot(dx, dy);
	const degrees = 180 / Math.PI;
	const toCentre = Math.atan2(dx, dy) * degrees;
	const beside = Math.acos((distance ** 2 + ARM ** 2 - radius ** 2) / (2 * distance * ARM)) * degrees;
	return toCentre - beside;
}
