/** Songs are kept in the browser's private file system, in one folder per account. */
const root = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('music', { create: true });
const folder = async (owner: string) => (await root()).getDirectoryHandle(owner, { create: true });

export const supported = () =>
	!!navigator.storage?.getDirectory && 'locks' in navigator &&
	typeof FileSystemFileHandle !== 'undefined' && 'createWritable' in FileSystemFileHandle.prototype;

export const readFile = async (owner: string, name: string) => (await (await folder(owner)).getFileHandle(name)).getFile();

/** The file only appears once all of it has arrived. */
export async function writeFile(owner: string, name: string, data: ReadableStream<Uint8Array<ArrayBuffer>>, signal?: AbortSignal) {
	const handle = await (await folder(owner)).getFileHandle(name, { create: true });
	try {
		await data.pipeTo(await handle.createWritable(), { signal });
	} catch (error) {
		await deleteFile(owner, name);
		throw error;
	}
	return (await handle.getFile()).size;
}

export const deleteFile = async (owner: string, name: string) =>
	(await folder(owner)).removeEntry(name).catch(() => {}); // It may be gone already.

/** Removes what an interruption, or an account that is no longer here, left behind. */
export async function deleteOthers(owners: Set<string>, owner: string, names: Set<string>) {
	const music = await root();
	for await (const name of music.keys()) {
		if (!owners.has(name) && name !== owner) await music.removeEntry(name, { recursive: true }).catch(() => {});
	}
	const mine = await folder(owner);
	for await (const name of mine.keys()) if (!names.has(name)) await deleteFile(owner, name);
}
