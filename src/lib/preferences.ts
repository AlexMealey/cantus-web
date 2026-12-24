/** Small settings of this device. Losing them is harmless, so storage problems are ignored. */
export function load<T extends object>(key: string, defaults: T): T {
	try {
		return { ...defaults, ...JSON.parse(localStorage.getItem(key) ?? '{}') };
	} catch {
		return defaults;
	}
}

export function save(key: string, value: object) {
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Private browsing, or storage is full.
	}
}
