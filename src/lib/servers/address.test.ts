import { describe, expect, it } from 'vitest';
import { serverOrigin } from './address';

describe('serverOrigin', () => {
	it.each([
		['music.example.com', 'https://music.example.com'],
		['  https://music.example.com/library?x=1 ', 'https://music.example.com'],
		['music.example.com:8443', 'https://music.example.com:8443'],
		['http://localhost:8080', 'http://localhost:8080']
	])('accepts %s', (input, origin) => expect(serverOrigin(input)).toBe(origin));

	it.each(['', 'http://music.example.com', 'ftp://music.example.com', 'https://a:b@example.com', 'not a host'])(
		'rejects "%s"',
		(input) => expect(() => serverOrigin(input)).toThrow()
	);
});
