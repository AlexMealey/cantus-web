import type { Schemas } from '../api/client';

/** A song as lists and the player need it. */
export type QueueItem = {
	recordingId: string;
	audioId: string;
	title: string;
	artists: Schemas['ArtistRef'][];
	/** Empty for a song without an album */
	album: string;
	/** For a song without an album, what the server stores its cover under */
	albumId: string;
	loose?: boolean;
	coverId?: string | null;
	/** Seconds */
	duration: number;
	audio: Schemas['AudioInfo'];
	/** Colour of the playlist it is played from */
	accent?: string | null;
	/** Account ID. Unknown for older downloads. */
	addedBy?: string;
};

type Song = Pick<Schemas['Song'], 'recording_id' | 'title' | 'artists' | 'audio' | 'added_by'>;

const item = (song: Song, album: Schemas['SongAlbum']): QueueItem => ({
	recordingId: song.recording_id,
	audioId: song.audio.id,
	title: song.title,
	artists: song.artists,
	album: album.loose ? '' : album.title,
	albumId: album.id,
	loose: album.loose,
	coverId: album.cover_id,
	duration: song.audio.duration_ms / 1000,
	audio: song.audio,
	addedBy: song.added_by
});

export const fromSongs = (songs: Schemas['Song'][]) => songs.map((song) => item(song, song.album));
export const fromAlbum = ({ release, tracks }: Schemas['ReleaseDetails']) => tracks.map((track) => item(track, release));
