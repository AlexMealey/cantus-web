export type Background = 'cover' | 'lamp' | 'drift' | 'plain';
export type Vinyl = 'black' | 'cover' | 'coloured' | 'clear';
export type Scene = 'turntable' | 'closeup' | 'lyrics' | 'poster';

export const sceneNames: Record<Scene, string> = { turntable: 'Turntable', closeup: 'Close-up', lyrics: 'Lyrics stage', poster: 'Poster' };
export const scenes = Object.keys(sceneNames) as Scene[];

const shown = { title: true, clock: false, progress: true, next: false, lyrics: false };
/** The details that a scene shows. Every scene has its own. */
export type Shown = typeof shown;

export const defaults = {
	scene: 'turntable' as Scene,
	shown: Object.fromEntries(scenes.map((scene) => [scene, shown])) as Record<Scene, Shown>,
	background: 'cover' as Background,
	backgroundColour: '#2a1c16',
	vinyl: 'black' as Vinyl,
	vinylColour: '#b0413e',
	rpm: 33 as 33 | 45,
	grain: true,
	dust: true,
	flicker: false,
	crackle: false
};
export type Settings = typeof defaults;

/** What a device saved, completed. Before there were scenes, the details belonged to the turntable alone. */
export function upgrade(saved: Partial<Settings> & Partial<Shown>): Settings {
	const { title, clock, progress, next, lyrics, ...rest } = saved;
	const old = Object.fromEntries(Object.entries({ title, clock, progress, next, lyrics }).filter(([, value]) => value !== undefined));
	const full = { ...defaults, ...rest };
	full.scene = scenes.includes(full.scene) ? full.scene : defaults.scene;
	full.shown = Object.fromEntries(
		scenes.map((scene) => [scene, { ...shown, ...(scene === 'turntable' && old), ...rest.shown?.[scene] }])
	) as Settings['shown'];
	return full;
}
