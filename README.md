# cantus-web

The Cantus web app: a static, installable SvelteKit site that connects to any
[cantus-server](../cantus-server).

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
| `pnpm api:generate` | Regenerate API types after replacing `openapi.json` with the server's copy |

The account and library tests need a built cantus-server in the neighbouring folder, or its path in `CANTUS_SERVER_BIN`.
They are skipped without one, which is currently the case in CI.

## Hosting

Upload `build/` to any static host that answers unknown paths with `index.html`, or let cantus-server serve it.
The host needs HTTPS, and its address must be in the server's list of allowed origins.
Serve `service-worker.js` and `index.html` without long-term caching, or updates will be delayed.
