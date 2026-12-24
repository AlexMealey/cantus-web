/** One line of lyrics; `time` is in seconds. */
export type Line = { time: number; text: string };

const TIME = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

/** Lines in order of time, or nothing if the lyrics have no times. */
export function parseLrc(text: string): Line[] | undefined {
	const offset = Number(/^\s*\[offset:\s*([+-]?\d+)\s*\]/im.exec(text)?.[1] ?? 0) / 1000;
	const lines: Line[] = [];
	for (const line of text.split('\n')) {
		const times = [...line.matchAll(TIME)];
		if (!times.length || line.trimStart()[0] !== '[') continue;
		// Some files also time each word, as in "<00:12.30>".
		const words = line.replace(TIME, '').replace(/<\d+:\d+(\.\d+)?>/g, '').replace(/\s+/g, ' ').trim();
		for (const [, minutes, seconds, fraction] of times) {
			const time = Number(minutes) * 60 + Number(seconds) + Number(`0.${fraction ?? 0}`) - offset;
			lines.push({ time: Math.max(0, time), text: words });
		}
	}
	return lines.length ? lines.sort((a, b) => a.time - b.time) : undefined;
}

/** Index of the line being sung, or -1 before the first one. */
export const lineAt = (lines: Line[], seconds: number) => lines.findLastIndex((line) => line.time <= seconds + 0.15);

/** Without notes such as "[ar: Name]", for lyrics that have no times. */
export const plainText = (text: string) => text.replace(/^\s*\[[a-z#]+:.*\]\s*$/gim, '').trim();

/** Writes times that a file's tags give in milliseconds. */
export function toLrc(lines: { text: string; timestamp?: number }[]): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	return lines
		.map(({ text, timestamp = 0 }) => {
			const hundredths = Math.round(timestamp / 10);
			return `[${pad(Math.floor(hundredths / 6000))}:${pad(Math.floor(hundredths / 100) % 60)}.${pad(hundredths % 100)}]${text.trim()}`;
		})
		.join('\n');
}
