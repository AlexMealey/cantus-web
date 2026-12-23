// The content security policy in vite.config.ts allows plain http for the same two names.
const isLocal = (host: string) => host === 'localhost' || host === '127.0.0.1';

/** Turns what someone types ("music.example.com") into an origin, or throws a message to show them. */
export function serverOrigin(input: string): string {
	const text = input.trim();
	if (!text) throw new Error('Enter your server address.');
	let url: URL;
	try {
		url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`);
	} catch {
		throw new Error('That address is not valid. Try something like music.example.com.');
	}
	if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocal(url.hostname))) {
		throw new Error('The server address must use https://.');
	}
	if (url.username || url.password) throw new Error('Leave usernames and passwords out of the address.');
	return url.origin;
}
