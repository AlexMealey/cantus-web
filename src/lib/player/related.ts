import { unwrap, type Schemas } from '../api/client';
import { authorizedApi } from '../auth/session';
import type { SavedServer } from '../servers/db';
import { fromSongs } from './items';

/** Finds songs that go with others. The server takes a limited number of them. */
export async function findRelated(server: SavedServer, { songs, exclude, ...rest }: Schemas['RelatedQuery']) {
	const body = { songs: songs.slice(-3000), exclude: exclude?.slice(-6000), ...rest };
	return fromSongs(await unwrap(authorizedApi(server).POST('/api/v1/related', { body })));
}
