import { BlobSource, BufferTarget, Conversion, FLAC, Input, OggOutputFormat, Output } from 'mediabunny';

/** Makes a smaller Opus file from a FLAC one. */
self.onmessage = async ({ data }: MessageEvent<{ file: Blob; bitrate: number }>) => {
	try {
		const input = new Input({ formats: [FLAC], source: new BlobSource(data.file) });
		const target = new BufferTarget();
		const conversion = await Conversion.init({
			input,
			output: new Output({ format: new OggOutputFormat(), target }),
			audio: { codec: 'opus', bitrate: data.bitrate, sampleRate: 48_000 },
			video: { discard: true },
			// Titles and covers are kept elsewhere.
			tags: {}
		});
		if (!conversion.isValid) throw new Error(conversion.discardedTracks.map((track) => track.reason).join(', '));
		conversion.onProgress = (progress) => self.postMessage({ progress });
		await conversion.execute();
		self.postMessage({ result: new Blob([target.buffer!], { type: 'audio/ogg' }) });
	} catch (error) {
		self.postMessage({ error: String(error) });
	}
};
