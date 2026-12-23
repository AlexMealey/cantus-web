import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { currentServer, db, forgetServer, saveServer } from './db';

it('keeps one entry per server, even when its address changes', async () => {
	await saveServer({ id: 'a', origin: 'https://old.example.com', name: 'Home' });
	await saveServer({ id: 'a', origin: 'https://new.example.com', name: 'Home' });
	expect(await db.servers.count()).toBe(1);
	expect((await currentServer())?.origin).toBe('https://new.example.com');
	await forgetServer('a');
	expect(await currentServer()).toBeUndefined();
});
