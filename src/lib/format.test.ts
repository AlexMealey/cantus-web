import { expect, it } from 'vitest';
import { fewNames, names } from './format';

const artists = (...all: string[]) => all.map((name) => ({ name: name.replace('+', ''), guest: name.startsWith('+') }));

it('names guests after the main artists', () => {
	expect(names(artists('Ana', 'Ben', '+Cleo', '+Dan'))).toBe('Ana, Ben feat. Cleo, Dan');
	expect(names([{ name: 'Ana' }, { name: 'Ben' }])).toBe('Ana, Ben');
	expect(names([])).toBe('');
});

it('shortens long lists', () => {
	expect(fewNames(artists('Ana', 'Ben', 'Cleo'))).toBe('Ana, Ben, Cleo');
	expect(fewNames(artists('Ana', 'Ben', 'Cleo', 'Dan', 'Eve'))).toBe('Ana, Ben and 3 more');
});
