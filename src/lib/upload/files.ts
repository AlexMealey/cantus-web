import { toLrc } from '../lyrics/lrc';
import type { Tags } from './albums';

export const isAudio = (file: File) => /\.(flac|mp3|m4a|m4b|mp4)$/i.test(file.name);

const withoutEnding = (file: File) => (file.webkitRelativePath || file.name).replace(/\.[^.]+$/, '').toLowerCase();

/** Reads the ".lrc" files that lie next to songs of the same name, and says how many there were. */
export async function lyricsFor(audio: File[], files: File[]) {
	const texts = new Map(files.filter((file) => /\.lrc$/i.test(file.name)).map((file) => [withoutEnding(file), file]));
	const found = new Map<File, string>();
	const used = new Set<File>();
	for (const song of audio) {
		const file = texts.get(withoutEnding(song));
		if (!file || file.size > 100_000) continue;
		found.set(song, await file.text());
		used.add(file);
	}
	return { lyrics: found, used: used.size };
}

const COVER_SIZE = 1000;

export async function readTags(file: File): Promise<Tags> {
	// Loaded only when someone adds music.
	const { parseBlob, selectCover } = await import('music-metadata');
	try {
		// Reading the length only where it is easy to find. The server says it later otherwise.
		const { common, format } = await parseBlob(file, { duration: false });
		const picture = selectCover(common.picture);
		// Some files have the lyrics twice, with and without times.
		const timed = common.lyrics?.find((tag) => tag.syncText.some((line) => line.timestamp));
		const list = (many?: string[], one?: string) => (many?.length ? many : one ? [one] : []);
		return {
			title: common.title,
			length: format.duration || undefined,
			audio: {
				format: /\.flac$/i.test(file.name) ? 'flac' : /\.mp3$/i.test(file.name) ? 'mp3' : 'm4a',
				bitrate: Math.round((format.bitrate ?? 0) / 1000),
				bit_depth: format.bitsPerSample,
				sample_rate: format.sampleRate ?? 0
			},
			artists: list(common.artists, common.artist),
			album: common.album,
			albumArtists: list(common.albumArtists, common.albumArtist),
			year: common.originalYear ?? common.year,
			disc: common.discNumber,
			number: common.trackNumber,
			compilation: common.compilation,
			// Some programs write several genres into one field.
			genres: common.genres?.flatMap((genre) => genre.split(';')),
			moods: common.mood?.split(';'),
			lyrics: timed ? toLrc(timed.syncText) : common.lyrics?.find((tag) => tag.text)?.text,
			cover: picture ? new Blob([new Uint8Array(picture.data)], { type: picture.format }) : undefined
		};
	} catch {
		// Unreadable tags are no reason to refuse a file. The server checks the audio.
		return { artists: [], albumArtists: [] };
	}
}

/** Shrinks a picture on this device, since the server does no such work. */
export async function prepareCover(picture: Blob): Promise<Blob> {
	const bitmap = await createImageBitmap(picture).catch(() => {
		throw new Error('This picture cannot be read. Choose a JPEG, PNG or WebP image.');
	});
	const scale = Math.min(1, COVER_SIZE / Math.max(bitmap.width, bitmap.height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(bitmap.width * scale));
	canvas.height = Math.max(1, Math.round(bitmap.height * scale));
	canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	const as = (type: string, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
	// WebP is about a third smaller. Browsers that cannot write it make a large PNG instead.
	const small = await as('image/webp', 0.85);
	const cover = small?.type === 'image/webp' ? small : await as('image/jpeg', 0.88);
	if (!cover) throw new Error('This picture cannot be converted.');
	return cover;
}

/** Lists dropped files, looking inside folders. */
export async function droppedFiles(transfer: DataTransfer): Promise<File[]> {
	// Must be read before the first await, or the browser empties it.
	const entries = [...transfer.items].map((item) => item.webkitGetAsEntry()).filter((entry) => entry !== null);
	const files: File[] = [];
	async function visit(entry: FileSystemEntry) {
		if (entry.isFile) {
			const file = await new Promise<File>((ok, no) => (entry as FileSystemFileEntry).file(ok, no));
			// Dropped files lack the path that files from a folder picker have.
			Object.defineProperty(file, 'webkitRelativePath', { value: entry.fullPath.slice(1) });
			files.push(file);
			return;
		}
		const reader = (entry as FileSystemDirectoryEntry).createReader();
		for (;;) {
			// Each call returns at most 100 entries.
			const batch = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no));
			if (!batch.length) return;
			for (const child of batch) await visit(child);
		}
	}
	for (const entry of entries) await visit(entry);
	return files;
}
