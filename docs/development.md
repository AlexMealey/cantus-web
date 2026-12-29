# Development

A static SvelteKit site that connects to any [cantus-server](https://github.com/AlexMealey/cantus-server). If a server
also serves the app, the app connects to that one by itself.

[Commands](#commands) · [Playing](#playing) · [Offline and updates](#offline-and-updates) · [Together](#together) ·
[Adding music](#adding-music) · [Look](#look) · [Hosting](#hosting)

## Commands

| Command | Purpose |
|---|---|
| `pnpm dev` | Run the app locally |
| `pnpm check` | Type-check the app and service worker |
| `pnpm test` | Unit tests |
| `pnpm build && pnpm test:e2e` | Browser tests against the built site (`pnpm exec playwright install chromium` once) |
| `pnpm build && pnpm showcase` | Redraw the README's pictures, with made-up music (`scripts/demo.ts`) |
| `pnpm icons` | Redraw the installed app's icons after changing the logo |
| `pnpm api:generate` | Regenerate API types after replacing `openapi.json` with the server's copy |

Tests of accounts and the library, and the README's pictures, need a built cantus-server in the neighbouring folder, or
its path in `CANTUS_SERVER_BIN`. The tests are skipped without one, as in CI. `quality.spec.ts` also needs ffmpeg with
libopus, or its path in `CANTUS_TEST_FFMPEG`.

## Playing

- **Quality** (`src/lib/player/quality.svelte.ts`): downloaded files come first. Otherwise the server's smaller file is
  streamed, unless this device should play the original or cannot play Opus.
- **After a reload** (`player/resume.svelte.ts`): the queue and position are in the tab's `sessionStorage`, so the music
  goes on and other tabs stay silent. If the browser wants a click first, any click or key is enough. Parties are not
  joined again.
- **Recently played** (`player/recent.svelte.ts`): the last 20 things this account played on this device, in
  `localStorage`. Whatever calls `player.play` says what the songs belong to; otherwise the song counts by itself.
  Signing out empties the list.
- **Swiping** (`ui/swipe.svelte.ts`): sideways over the floating player or the cover changes the song. Up opens
  `/playing`, and down goes back.
- **Related songs** (`player/related.ts`): "Add more" in a playlist, song radio and Autoplay all ask the server.

## Offline and updates

Downloads are in the browser's private file system, one folder per account, and listed in IndexedDB.
`src/lib/offline/library.ts` answers the screens' questions when the server is out of reach. Smaller files come from the
server, or are made on the device from FLAC with WebCodecs and [Mediabunny](https://mediabunny.dev). Downloading only
continues while the app is open.

The `download_offline` permission only hides downloading. The server cannot tell a download from listening.

The service worker stores new versions in the background. `src/lib/update.svelte.ts` looks for one every hour and
whenever the app comes to the front, then offers "Update". Without that, it starts once the app was closed everywhere.

## Together

- **Listening parties** (`src/lib/party/party.svelte.ts`): estimates the server's clock from the fastest of several
  pings. Small differences are corrected by playing up to 5% faster or slower, large ones by jumping. The browser test
  expects two devices to stay within 200 ms, one of them on a bad connection.
- **Invitations** show on every page. `nearby.svelte.ts` looks for parties and screens every ten seconds.
- **Friends** (`/friends`): asked for every five seconds. `party/presence.ts` reports what this device plays, at every
  change and every half minute. The server drops the reports of people who turned sharing off.
- **Listening along** is a party of the kind `along` that nobody can control. It ends when the friend stops or stops
  sharing, or when this person plays something else (`yields` in the player's `Remote`).
- **Record view** (`/record`): four scenes in `src/lib/record/scenes/`. Each remembers its own details (`settings.ts`);
  colours and effects are shared. The optional PIN only keeps passers-by from changing things.
- **Screens:** "Use as a screen" shares a device, which another one then steers without making a sound. It uses the
  party's connection; `party.role` tells what this device does in it.

## Adding music

- `upload/albums.ts` sorts files into albums by their tags. A file that names no album becomes a song of its own.
- `upload/credits.ts` reads artists: a semicolon separates them, and those after "feat." are guests.
- `upload/uploads.svelte.ts` first asks the server which songs it has, and only sends new and better files
  (`worthReplacing` in `duplicates/better.ts`).
- `albums/form.svelte.ts` compares what someone edits with the library and MusicBrainz. Values from files and people
  always win: only gaps are filled in, only on a certain match, and "Undo" takes that back.
- `albums/refresh.ts` is "Update details". It replaces details on a certain match, and otherwise opens the form. Covers
  are only added.
- Tags come from files, people, or MusicBrainz as suggestions. `/tags` changes many songs at once: the server says which
  (`/tags/match`), and `ui/TagChanges.svelte` lets people leave some out. `/tags?with=<id>` opens it for one tag.
- `/settings/server` is for administrators: online lookups, smaller files and backups.

## Look

- **Logo:** `src/lib/logo/draw.ts` is the only drawing of it. `look.ts` picks its colours from the date, the accent and
  whether the device is light or dark. The installed icon stays the same, because browsers do not update it reliably.
- **See-through controls:** `app.css` defines fills twice: solid, and see-through under `data-glass`. Use `--fill`,
  `--fill-raised`, `--well`, `--accent-fill` and `--glass` for new controls, so that the setting reaches them. Only the
  floating navigation and player blur what is behind them, because that is slow.

## Hosting

Let cantus-server serve `build/`, or upload it to any static host with HTTPS that answers unknown paths with
`index.html`. The host's address must be in the server's list of allowed origins. Serve `service-worker.js` and
`index.html` without long-term caching, or updates will be delayed.
