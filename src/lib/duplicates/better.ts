type Audio = { format: string; bitrate: number; bit_depth?: number | null; sample_rate: number };

/** 0 or 1, whichever copy is worth keeping: lossless first, then the one with more detail. */
export function better(a: Audio, b: Audio): 0 | 1 {
	const lossless = (audio: Audio) => Number(audio.format === 'flac');
	const depth = (audio: Audio) => (lossless(audio) ? (audio.bit_depth ?? 0) * audio.sample_rate : audio.bitrate);
	return (lossless(b) - lossless(a) || depth(b) - depth(a)) > 0 ? 1 : 0;
}
