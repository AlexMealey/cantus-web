const BITRATE = 128_000;

export async function canConvert(): Promise<boolean> {
	if (typeof AudioEncoder === 'undefined' || typeof AudioDecoder === 'undefined') return false;
	const options = { codec: 'opus', sampleRate: 48_000, numberOfChannels: 2, bitrate: BITRATE };
	return AudioEncoder.isConfigSupported(options).then(({ supported }) => !!supported, () => false);
}

export function convert(file: Blob, onprogress: (part: number) => void, signal: AbortSignal): Promise<Blob> {
	const worker = new Worker(new URL('./convert.worker.ts', import.meta.url), { type: 'module' });
	return new Promise<Blob>((resolve, reject) => {
		signal.addEventListener('abort', () => reject(signal.reason), { once: true });
		worker.onerror = (event) => reject(new Error(event.message || 'The converter could not start.'));
		worker.onmessage = ({ data }: MessageEvent<{ progress?: number; result?: Blob; error?: string }>) => {
			if (data.progress !== undefined) onprogress(data.progress);
			else if (data.result) resolve(data.result);
			else reject(new Error(data.error));
		};
		worker.postMessage({ file, bitrate: BITRATE });
	}).finally(() => worker.terminate());
}
