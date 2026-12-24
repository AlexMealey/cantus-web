import type { components } from '../api/schema';

type Schemas = components['schemas'];
export type Quality = 'original' | 'opus';

/** Something that someone chose to download, as the server described it last. */
export type Content =
	| { kind: 'album'; details: Schemas['ReleaseDetails'] }
	| { kind: 'playlist'; details: Schemas['PlaylistDetails'] }
	| { kind: 'song'; details: Schemas['Song'] };
export type Kind = Content['kind'];

/** `owner` is a server and an account, because people who share a device may see different things. */
export type SavedCollection = Content & {
	key: string;
	owner: string;
	id: string;
	quality: Quality;
	addedAt: number;
	checkedAt: number;
};

export type SavedSong = {
	key: string;
	owner: string;
	audioId: string;
	song: Schemas['Song'];
	wanted: Quality;
	state: 'waiting' | 'ready' | 'failed';
	/** The file on this device. It can still be the original while a smaller one is wanted. */
	file?: { name: string; quality: Quality; size: number };
	/** Converting did not work, so the original stays. */
	keepOriginal?: boolean;
	error?: string;
	lyrics?: string;
};

export type SavedPicture = { key: string; owner: string; id: string; blob: Blob };
