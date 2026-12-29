<div align="center">

<img src="static/icon-192.png" width="88" alt="">

# Cantus

**Your own music, for you and the people you invite.**<br>
A self-hosted web app for phones, desktops and televisions.

[Install](#install) · [Features](#features) · [Development](#development) · [Server](https://github.com/AlexMealey/cantus-server) · [VPS guide](https://github.com/AlexMealey/cantus-server/blob/main/deploy/README.md)

<img src="docs/images/showcase.webp" alt="Cantus on five phones: Home, an album, the player, a playlist, and what friends are listening to">

</div>

## Features

- **Offline:** download songs and albums, and keep listening without a connection
- **Listening parties:** everyone hears the same moment, each on their own device
- **Friends:** see what others are playing, and listen along
- **Record view:** a turntable, large lyrics or a poster on your television, steered from your phone
- **Lyrics** that follow the song
- **Your colours:** choose an accent, or take it from the album art

<p>
	<img src="docs/images/home-desktop.webp" width="49%" alt="Home on a desktop: recently played, genres and albums">
	<img src="docs/images/playing-desktop.webp" width="49%" alt="The player on a desktop, with lyrics next to the cover">
</p>

<sub>The music, people and covers shown are made up.</sub>

## Install

Cantus runs in one container on your own server. You need Docker, git, nginx and a domain.

```sh
git clone https://github.com/AlexMealey/cantus-server.git
git clone https://github.com/AlexMealey/cantus-web.git
cantus-server/deploy/setup.sh
```

Then [put nginx in front of it](https://github.com/AlexMealey/cantus-server#2-put-nginx-in-front-of-it) and create your account.

**On your devices:** open your server's address and choose "Install" in the app or in the browser's menu.

## Development

```sh
pnpm install
pnpm dev
```

Commands, tests and how everything works: [docs/development.md](docs/development.md)
