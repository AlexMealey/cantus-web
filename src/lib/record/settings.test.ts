import { expect, it } from 'vitest';
import { defaults, scenes, upgrade } from './settings';

it('starts like the turntable always did', () => {
	expect(upgrade({})).toEqual(defaults);
	expect(defaults.scene).toBe('turntable');
	for (const scene of scenes) expect(defaults.shown[scene]).toMatchObject({ title: true, progress: true, lyrics: false });
});

it('gives details saved before there were scenes to the turntable', () => {
	const now = upgrade({ title: false, clock: true, lyrics: true, vinyl: 'clear', rpm: 45 });
	expect(now.shown.turntable).toEqual({ title: false, clock: true, progress: true, next: false, lyrics: true });
	expect(now.shown.poster).toEqual(defaults.shown.poster);
	expect(now).toMatchObject({ vinyl: 'clear', rpm: 45, background: 'cover' });
	expect(now).not.toHaveProperty('clock');
	expect(upgrade(now)).toEqual(now);
});

it('completes what is missing or unknown', () => {
	const now = upgrade({ scene: 'gone' as never, shown: { poster: { clock: true } } as never });
	expect(now.scene).toBe('turntable');
	expect(now.shown.poster).toEqual({ ...defaults.shown.poster, clock: true });
	expect(now.shown.closeup).toEqual(defaults.shown.closeup);
});
