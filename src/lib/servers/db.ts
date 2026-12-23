import Dexie, { type EntityTable } from 'dexie';
import type { components } from '../api/schema';

export type Account = components['schemas']['Account'];

/** A Cantus server this device knows. All later tables are keyed by its `id`, never by address. */
export type SavedServer = { id: string; origin: string; name: string; lastUsed: number };

/** This device's sign-in on one server. `user` allows opening the app offline. */
export type Session = {
	serverId: string;
	access: string;
	accessExpiresAt: number;
	refresh: string;
	user: Account;
};

class CantusDb extends Dexie {
	servers!: EntityTable<SavedServer, 'id'>;
	sessions!: EntityTable<Session, 'serverId'>;
	constructor() {
		super('cantus');
		this.version(1).stores({ servers: 'id, lastUsed' });
		this.version(2).stores({ sessions: 'serverId' });
	}
}

export const db = new CantusDb();
export const saveServer = (server: Omit<SavedServer, 'lastUsed'>) =>
	db.servers.put({ ...server, lastUsed: Date.now() });
export const currentServer = () => db.servers.orderBy('lastUsed').last();
export const forgetServer = (id: string) =>
	db.transaction('rw', db.servers, db.sessions, async () => {
		await db.sessions.delete(id);
		await db.servers.delete(id);
	});
