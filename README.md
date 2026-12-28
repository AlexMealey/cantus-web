# cantus-web

The Cantus web app: a static, installable SvelteKit site that connects to any
[cantus-server](../cantus-server). If a server also serves the app, the app connects to that one by itself.

![Home on a desktop: a grid of albums, with the sidebar and player](docs/images/home-desktop.webp)

<p>
	<img src="docs/images/home-phone.webp" width="300" alt="Home on a phone: albums above the floating navigation">
	<img src="docs/images/album-phone.webp" width="300" alt="An album on a phone, with a song playing">
</p>

The albums, artists and covers shown are made up.

    pnpm install
    pnpm dev

| Command | Purpose |
|---|---|
| `pnpm check` | Type-check the app and service worker |
| `pnpm test` | Unit tests |
| `pnpm build && pnpm test:e2e` | Browser tests against the built site (`pnpm exec playwright install chromium` once) |
| `pnpm icons` | Redraw the installed app's icons after changing the logo |
| `pnpm api:generate` | Regenerate API types after replacing `openapi.json` with the server's copy |

The account and library tests need a built cantus-server in the neighbouring folder, or its path in `CANTUS_SERVER_BIN`.
They are skipped without one, which is currently the case in CI.

The tests of smaller files (`quality.spec.ts`) also need ffmpeg with libopus, or its path in `CANTUS_TEST_FFMPEG`.

## Quality

The server may have a smaller file of a song (`audio.small_size`). `src/lib/player/quality.svelte.ts` decides which one
to stream: the smaller one, unless this device should play the song, its album or everything in high quality, or cannot
play Opus. Downloaded files come before both.

## Downloads

Downloaded songs live in the browser's private file system, one folder per account; what was downloaded is in IndexedDB.
The player opens those files directly, and `src/lib/offline/library.ts` answers the screens' questions when the server is
out of reach. Smaller files come from the server if it has them. Otherwise the device makes them from FLAC with
WebCodecs and [Mediabunny](https://mediabunny.dev). Downloading only continues while the app is open.

The `download_offline` permission hides downloading in this app. The server cannot tell a download from listening, so it
is not protection against someone determined to keep a file.

## Updates

The service worker stores a new version in the background. `src/lib/update.svelte.ts` looks for one whenever the app comes
to the front and every hour. Home and the settings then show "Update", which restarts the app. Without
that, the new version starts once the app was closed everywhere.

## Listening parties

`src/lib/party/party.svelte.ts` connects to a party and takes over the player. It estimates the server's clock from the
fastest of several pings, then keeps the audio element at the right place: small differences by playing up to 5% faster
or slower, large ones by jumping. Pausing without control over the party only pauses that device.
The browser test compares two devices, one with a slow and uneven connection, which must stay within 200 ms.

An invitation shows on every page while the app is open. `nearby.svelte.ts` asks for running parties and screens every
ten seconds.

## Friends

`/friends` shows everyone on the server and what they listen to, asked for every five seconds. `src/lib/party/presence.ts`
reports what this device plays on its own: when a song starts, pauses, jumps or stops, and every half minute. The server
drops these reports if someone turned sharing off.

Listening along uses the same connection and player as a listening party, of the kind `along`. The friend is not in it and
nobody can control it. It ends when the friend stops, when sharing is turned off, or when this person plays something else
(`yields` in the player's `Remote`).

## Record view and screens

`/record` fills the screen with the music, made for a television. `src/lib/record/scenes/` has its four scenes: a
turntable, a close-up of the record, large lyrics and a poster. Each remembers which details it shows (`settings.ts`);
colours and effects are shared. `change.svelte.ts` swaps the record between songs, while the music plays on.
The look and an optional PIN are remembered on the device. The PIN only keeps passers-by from changing things: a browser can always be closed.

"Use as a screen" shares that device. Its owner chooses "Control" on another device, whose player then steers the
screen without making a sound. Invited people can add songs. A screen uses the same connection as a listening party
(`party.role` tells what this device does in it).

## Logo

`src/lib/logo/draw.ts` is the only drawing of the logo: the pages, the tab icon and `pnpm icons` all use it. `look.ts`
picks its colours from the date, the accent and whether the device is light or dark.
The installed icon does not change, because browsers do not update it reliably.

## See-through controls

`app.css` defines the fills of bars, pills and fields twice: solid, and see-through under `data-glass`. Use `--fill`,
`--fill-raised`, `--well`, `--accent-fill` and `--glass` for new controls, so that the switch in the settings reaches them.
Only the floating navigation and player blur what is behind them, because blurring is the slow part.

## Swiping

On phones, a swipe over the floating player or the cover on `/playing` changes the song (`ui/swipe.svelte.ts`). The player
moves on as soon as the finger lets go, and the screen shows the old song until the slide is over.
Up on the floating player opens `/playing`, and down on the cover goes back.

## Adding music

`upload/albums.ts` sorts files into albums by their tags. A file that names no album becomes a song of its own.
`upload/credits.ts` reads artists: a semicolon separates them, and those after "feat." are guests.
`albums/form.svelte.ts` holds what someone is editing and compares it with the library and MusicBrainz. Values from files
and people always win: only gaps are filled in, only on a certain match, and "Undo" takes that back.
Before sending songs, `upload/uploads.svelte.ts` asks the server which ones it has, and only sends new and better files
(`worthReplacing` in `duplicates/better.ts`).
It asks MusicBrainz about one album or song after another. Nothing waits for the answers.

`albums/refresh.ts` is "Update details" in the menus of songs and albums. It replaces what is in the library with what
MusicBrainz has, but only on a certain match. Otherwise it opens the form for a person to decide. Covers are only added.

## Tags and related songs

Tags come from the files (`upload/files.ts`), from people, or as suggestions from MusicBrainz. "Add more" in
a playlist, song radio and Autoplay all ask the server for related songs (`player/related.ts`).

`/tags` changes the tags of many songs at once. The server says which songs would change (`/tags/match`), and
`ui/TagChanges.svelte` shows them by album, so that people can leave some out. The address holds the chosen tags;
`/tags?with=<id>` is how a tag's page opens it.

## Server settings

Administrators have a page of their own, `/settings/server`: online lookups, tags and lyrics for the whole library, smaller
files and backups. The settings link to it. Lookups only use public services that need no API key.

## Hosting

Upload `build/` to any static host that answers unknown paths with `index.html`, or let cantus-server serve it.
The host needs HTTPS, and its address must be in the server's list of allowed origins.
Serve `service-worker.js` and `index.html` without long-term caching, or updates will be delayed.
