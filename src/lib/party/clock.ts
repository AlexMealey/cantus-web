/** Estimates the server's clock from the time that messages take there and back. */
export class Clock {
	private samples: { offset: number; trip: number }[] = [];

	constructor(private readonly local = () => performance.now()) {}

	reset() {
		this.samples = [];
	}

	/** `sent` is this device's time when it asked, `time` the server's answer. */
	add(sent: number, time: number) {
		const now = this.local();
		const trip = now - sent;
		this.samples = [...this.samples.slice(-9), { offset: time + trip / 2 - now, trip }];
	}

	get known() {
		return this.samples.length > 0;
	}

	/** The server's time in milliseconds. The fastest trip leaves the least room for error. */
	now() {
		const best = this.samples.reduce((a, b) => (b.trip <= a.trip ? b : a));
		return this.local() + best.offset;
	}
}
