/** The quiet noise of an old record, made up here instead of loaded. */
export class Crackle {
	private context?: AudioContext;
	private gain?: GainNode;

	/** Call it with 0 to be silent. */
	set(loudness: number) {
		if (!this.context) {
			if (!loudness) return;
			this.start();
		}
		void this.context!.resume().catch(() => {});
		this.gain!.gain.setTargetAtTime(loudness, this.context!.currentTime, 0.4);
	}

	private start() {
		const context = (this.context = new AudioContext());
		const { sampleRate } = context;
		// Long enough that nobody hears it repeat
		const buffer = context.createBuffer(1, sampleRate * 11, sampleRate);
		const samples = buffer.getChannelData(0);
		let hiss = 0;
		for (let i = 0; i < samples.length; i++) {
			hiss = hiss * 0.96 + (Math.random() - 0.5) * 0.04;
			samples[i] = hiss * 0.5;
		}
		for (let i = 0; i < 11 * 14; i++) {
			const at = Math.floor(Math.random() * (samples.length - 400));
			const loud = Math.random() ** 4 * 0.9 + 0.05;
			const length = 20 + Math.random() * 120;
			for (let n = 0; n < length * 3; n++) samples[at + n] += loud * (Math.random() - 0.5) * Math.exp(-n / length);
		}
		const source = context.createBufferSource();
		source.buffer = buffer;
		source.loop = true;
		this.gain = context.createGain();
		this.gain.gain.value = 0;
		source.connect(this.gain).connect(context.destination);
		source.start();
	}

	stop() {
		void this.context?.close().catch(() => {});
		this.context = this.gain = undefined;
	}
}
