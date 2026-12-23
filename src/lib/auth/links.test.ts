import { expect, it } from 'vitest';
import { joinLink, parseJoinLink } from './links';

it('round-trips a join link and keeps the token out of the path', () => {
	const url = new URL(joinLink('https://app.example.com', 'https://music.example.com:8443', 'abc'));
	expect(url.pathname + url.search).toBe('/join');
	expect(parseJoinLink(url.hash)).toEqual({ origin: 'https://music.example.com:8443', token: 'abc' });
});

it.each(['', '#token=a', '#server=https%3A%2F%2Fa.example', '#server=http%3A%2F%2Fa.example&token=a'])(
	'rejects "%s"',
	(hash) => expect(() => parseJoinLink(hash)).toThrow()
);
