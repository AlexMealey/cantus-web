import { serverOrigin } from '../servers/address';

/** Everything after # stays in the browser, so tokens never reach the web host's logs. */
export const joinLink = (appOrigin: string, server: string, token: string) =>
	`${appOrigin}/join#${new URLSearchParams({ server, token })}`;

export function parseJoinLink(hash: string): { origin: string; token: string } {
	const params = new URLSearchParams(hash.replace(/^#/, ''));
	const token = params.get('token');
	if (!token) throw new Error('This link is incomplete. Ask for it to be sent again.');
	return { origin: serverOrigin(params.get('server') ?? ''), token };
}
