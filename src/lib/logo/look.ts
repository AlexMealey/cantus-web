import { darkened, mix } from '../theme/colour';
import { DUSK, PAPER, type Colours } from './draw';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type LogoLook = 'auto' | 'dusk' | 'paper' | Season;

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
/** The second colour on Dusk and on Paper */
const TINTS: Record<Season, [string, string]> = {
	spring: ['#ff9fbd', '#c74b78'],
	summer: ['#ffc447', '#e9a23b'],
	autumn: ['#d9572f', '#8f3a1f'],
	winter: ['#7fb4f0', '#3f5fa8']
};
/** Seasons start on the first of March, June, September and December. */
export function season(date: Date, south = false): Season {
	const north = Math.floor(((date.getMonth() + 10) % 12) / 3);
	return SEASONS[(north + (south ? 2 : 0)) % 4];
}

type Situation = {
	look: LogoLook;
	/** Whether this device prefers light colours */
	light: boolean;
	/** Nothing for the logo's own main colour */
	accent?: string;
	date: Date;
	south: boolean;
};

export function colours({ look, light, accent, date, south }: Situation): Colours {
	const paper = look === 'paper' || (look !== 'dusk' && light);
	const base = paper ? PAPER : DUSK;
	const main = accent && (paper ? darkened(accent, base.tile) : accent);
	const tint = look === 'auto' ? season(date, south) : look === 'dusk' || look === 'paper' ? undefined : look;
	return {
		...base,
		...(main && { main, glow: mix(main, '#ffffff', paper ? 0.4 : 0.8) }),
		...(tint && { second: TINTS[tint][paper ? 1 : 0] })
	};
}
