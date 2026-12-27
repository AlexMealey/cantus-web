import { expect, it } from 'vitest';
import { confirmedSplit, creditsOf, formatCredits, parseCredits, renamed, splitTitle } from './credits';

it('separates guests from main artists', () => {
	for (const name of ['Tristam feat. Braken', 'Tristam ft Braken', 'Tristam Featuring Braken', 'Tristam (feat. Braken)', 'Tristam [ft. Braken]']) {
		expect(creditsOf([name]), name).toEqual({ artists: ['Tristam'], guests: ['Braken'] });
	}
	expect(creditsOf(['A feat. B', 'C', 'b'])).toEqual({ artists: ['A', 'C', 'b'], guests: [] });
	expect(creditsOf(['A feat. B feat. C'])).toEqual({ artists: ['A'], guests: ['B', 'C'] });
});

it('leaves names alone that only look like it', () => {
	for (const name of ['Little Feat', 'Ft. Worth', 'Earth, Wind & Fire', 'Crafts', 'Soft Cell', 'Swift Wind']) {
		expect(creditsOf([name]), name).toEqual({ artists: [name], guests: [] });
	}
});

it('reads back what it writes', () => {
	const credits = { artists: ['Tristam', 'Third'], guests: ['Braken', 'C'] };
	expect(formatCredits(credits)).toBe('Tristam; Third feat. Braken; C');
	expect(parseCredits(formatCredits(credits))).toEqual(credits);
	expect(parseCredits(' ; Ana ;')).toEqual({ artists: ['Ana'], guests: [] });
	expect(parseCredits('')).toEqual({ artists: [], guests: [] });
});

it('takes guests out of titles', () => {
	const titles = {
		'Song (feat. Braken)': ['Song', 'Braken'],
		'Song [ft. Braken] (Remix)': ['Song (Remix)', 'Braken'],
		'Song feat. Braken (Remix)': ['Song (Remix)', 'Braken'],
		'Song - feat. Braken - Live': ['Song - Live', 'Braken'],
		'Song featuring Braken': ['Song', 'Braken']
	};
	for (const [from, [title, guest]] of Object.entries(titles)) expect(splitTitle(from), from).toEqual({ title, guests: [guest] });
	for (const title of ['No Small Feat', 'A Feat of Strength', '(feat. Braken)', 'Song (Live)']) {
		expect(splitTitle(title), title).toEqual({ title, guests: [] });
	}
});

it('changes a joint name into several', () => {
	const names = new Map([['A & B', ['A', 'B']]]);
	expect(renamed({ artists: ['A & B'], guests: ['B', 'C'] }, names)).toEqual({ artists: ['A', 'B'], guests: ['C'] });
});

it('splits joint names only if every artist is listed', () => {
	expect(confirmedSplit('Ána & Ben', ['ana', 'Ben'])).toEqual(['ana', 'Ben']);
	expect(confirmedSplit('Earth, Wind & Fire x Ana', ['Ana', 'Earth, Wind & Fire'])).toEqual(['Earth, Wind & Fire', 'Ana']);
	expect(confirmedSplit('Earth, Wind & Fire', ['Earth, Wind & Fire'])).toBeUndefined();
	expect(confirmedSplit('Ana & Ben', ['Ana'])).toBeUndefined();
	expect(confirmedSplit('Ana', ['Ben'])).toBeUndefined();
});
