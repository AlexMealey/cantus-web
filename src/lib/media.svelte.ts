import { unwrap, type Schemas } from './api/client';
import { authorizedApi } from './auth/session';
import type { SavedServer } from './servers/db';

/** Builds addresses for covers and songs. They carry a token, because media elements cannot send headers. */
class Media {
	private current = $state.raw<{ server: SavedServer; token: Schemas['MediaToken'] }>();
	private loading?: Promise<void>;

	/** Makes sure that a token exists which lasts at least another hour. */
	async prepare(server: SavedServer, force = false) {
		const usable = this.current?.server.id === server.id && this.current.token.expires_at * 1000 > Date.now() + 3_600_000;
		if (usable && !force) return;
		this.loading ??= unwrap(authorizedApi(server).GET('/api/v1/me/media-token'))
			.then((token) => void (this.current = { server, token }))
			.finally(() => (this.loading = undefined));
		await this.loading;
	}

	/** Empty until `prepare` has finished. */
	url(kind: 'audio' | 'images', id: string): string {
		if (!this.current) return '';
		const { server, token } = this.current;
		return `${server.origin}/api/v1/media/${kind}/${id}?token=${encodeURIComponent(token.token)}`;
	}

	reset() {
		this.current = undefined;
	}
}

export const media = new Media();
