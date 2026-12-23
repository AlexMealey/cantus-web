import Dexie, { type EntityTable } from 'dexie';

/** A Cantus server this device knows. All later tables are keyed by its `id`, never by address. */
export type SavedServer = { id: string; origin: string; name: string; lastUsed: number };

class CantusDb extends Dexie {
	servers!: EntityTable<SavedServer, 'id'>;
	constructor() {
		super('cantus');
		this.version(1).stores({ servers: 'id, lastUsed' });
	}
}

export const db = new CantusDb();
export const saveServer = (server: Omit<SavedServer, 'lastUsed'>) =>
	db.servers.put({ ...server, lastUsed: Date.now() });
export const currentServer = () => db.servers.orderBy('lastUsed').last();
export const forgetServer = (id: string) => db.servers.delete(id);
