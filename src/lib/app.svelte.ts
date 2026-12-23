import { liveQuery } from 'dexie';
import { messageOf, unwrap } from './api/client';
import { authorizedApi } from './auth/session';
import { currentServer, db, type Account, type SavedServer } from './servers/db';

type Permission = Account['permissions'][number];

/** What the whole app needs to know. It follows the saved data, so all open tabs agree. */
class App {
	ready = $state(false);
	error = $state('');
	server = $state.raw<SavedServer>();
	user = $state.raw<Account>();

	start() {
		const saved = liveQuery(async () => {
			const server = await currentServer();
			return { server, session: server && (await db.sessions.get(server.id)) };
		}).subscribe({
			next: ({ server, session }) => {
				const opened = session && (!this.user || this.server?.id !== server?.id);
				this.server = server;
				this.user = session?.user;
				this.ready = true;
				if (opened) this.reload().catch(() => {}); // Offline: keep the saved account.
			},
			error: (error) => {
				this.error = `This browser is blocking saved data: ${messageOf(error)}`;
				this.ready = true;
			}
		});
		return () => saved.unsubscribe();
	}

	can(permission: Permission) {
		return !!this.user?.permissions.includes(permission);
	}

	/** Client for the current server. Only for screens shown while signed in. */
	get api() {
		if (!this.server) throw new Error('No server is selected.');
		return authorizedApi(this.server);
	}

	/** Picks up a role or permission change made by an administrator. */
	private async reload() {
		const { id } = this.server!;
		await db.sessions.update(id, { user: await unwrap(this.api.GET('/api/v1/me')) });
	}
}

export const app = new App();
