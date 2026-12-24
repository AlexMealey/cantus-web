import { deviceName } from '../auth/device';
import { load, save } from '../preferences';

const KEY = 'cantus.screen';
type Remembered = { name: string; id: string; user: string };
const read = () => load<Remembered>(KEY, { name: '', id: '', user: '' });

/** What this device is called when it is a screen */
export const screenName = () => read().name || deviceName();

/** So that a screen carries on after its page has loaded again */
export const rememberScreen = (screen: Partial<Remembered>) => save(KEY, { ...read(), ...screen });

export function rememberedScreen(user: string) {
	const { id, user: owner } = read();
	return owner === user && id ? id : undefined;
}
