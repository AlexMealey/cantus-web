<script module lang="ts">
	// Phosphor icons (MIT). Only the ones named here become part of the app.
	import homeSvg from '@phosphor-icons/core/regular/house.svg?raw';
	import searchSvg from '@phosphor-icons/core/regular/magnifying-glass.svg?raw';
	import playlistSvg from '@phosphor-icons/core/regular/playlist.svg?raw';
	import shuffleSvg from '@phosphor-icons/core/regular/shuffle.svg?raw';
	import loopSvg from '@phosphor-icons/core/regular/repeat.svg?raw';
	import loopOneSvg from '@phosphor-icons/core/regular/repeat-once.svg?raw';
	import volumeSvg from '@phosphor-icons/core/regular/speaker-high.svg?raw';
	import mutedSvg from '@phosphor-icons/core/regular/speaker-slash.svg?raw';
	import addSvg from '@phosphor-icons/core/regular/plus.svg?raw';
	import lyricsSvg from '@phosphor-icons/core/regular/microphone-stage.svg?raw';
	import downloadSvg from '@phosphor-icons/core/regular/download-simple.svg?raw';
	import downloadedSvg from '@phosphor-icons/core/regular/check-circle.svg?raw';
	import removeSvg from '@phosphor-icons/core/regular/x.svg?raw';
	import headphonesSvg from '@phosphor-icons/core/regular/headphones.svg?raw';
	import peopleSvg from '@phosphor-icons/core/regular/users-three.svg?raw';
	import settingsSvg from '@phosphor-icons/core/regular/gear-six.svg?raw';
	import showSvg from '@phosphor-icons/core/regular/eye.svg?raw';
	import hideSvg from '@phosphor-icons/core/regular/eye-slash.svg?raw';
	import moreSvg from '@phosphor-icons/core/regular/dots-three.svg?raw';
	import shareSvg from '@phosphor-icons/core/regular/share-network.svg?raw';
	import editSvg from '@phosphor-icons/core/regular/pencil-simple.svg?raw';
	import deleteSvg from '@phosphor-icons/core/regular/trash.svg?raw';
	import leaveSvg from '@phosphor-icons/core/regular/sign-out.svg?raw';
	import backSvg from '@phosphor-icons/core/regular/arrow-left.svg?raw';
	import refreshSvg from '@phosphor-icons/core/regular/arrows-clockwise.svg?raw';
	import undoSvg from '@phosphor-icons/core/regular/arrow-counter-clockwise.svg?raw';
	import combineSvg from '@phosphor-icons/core/regular/arrows-merge.svg?raw';
	import findSvg from '@phosphor-icons/core/regular/magic-wand.svg?raw';
	import queueSvg from '@phosphor-icons/core/regular/queue.svg?raw';
	import playNextSvg from '@phosphor-icons/core/regular/list-plus.svg?raw';
	import recordSvg from '@phosphor-icons/core/regular/vinyl-record.svg?raw';
	import artistSvg from '@phosphor-icons/core/regular/user.svg?raw';
	import radioSvg from '@phosphor-icons/core/regular/radio.svg?raw';
	import tagSvg from '@phosphor-icons/core/regular/tag.svg?raw';
	import saveSvg from '@phosphor-icons/core/regular/floppy-disk.svg?raw';
	import checkSvg from '@phosphor-icons/core/regular/check.svg?raw';
	import folderSvg from '@phosphor-icons/core/regular/folder-open.svg?raw';
	import fileSvg from '@phosphor-icons/core/regular/file-plus.svg?raw';
	import pictureSvg from '@phosphor-icons/core/regular/image.svg?raw';
	import copySvg from '@phosphor-icons/core/regular/copy.svg?raw';
	import inviteSvg from '@phosphor-icons/core/regular/user-plus.svg?raw';
	import upSvg from '@phosphor-icons/core/regular/arrow-up.svg?raw';
	import downSvg from '@phosphor-icons/core/regular/arrow-down.svg?raw';
	import collapseSvg from '@phosphor-icons/core/regular/caret-down.svg?raw';
	import topSvg from '@phosphor-icons/core/regular/arrow-line-up.svg?raw';
	import autoplaySvg from '@phosphor-icons/core/regular/infinity.svg?raw';
	import stopSvg from '@phosphor-icons/core/regular/stop.svg?raw';
	import numberSvg from '@phosphor-icons/core/regular/list-numbers.svg?raw';
	import screenSvg from '@phosphor-icons/core/regular/television.svg?raw';
	import lockSvg from '@phosphor-icons/core/regular/lock.svg?raw';
	import unlockSvg from '@phosphor-icons/core/regular/lock-open.svg?raw';
	import fullscreenSvg from '@phosphor-icons/core/regular/corners-out.svg?raw';
	import customiseSvg from '@phosphor-icons/core/regular/sliders-horizontal.svg?raw';
	import sceneSvg from '@phosphor-icons/core/regular/slideshow.svg?raw';
	import historySvg from '@phosphor-icons/core/regular/clock-counter-clockwise.svg?raw';
	import albumSvg from '@phosphor-icons/core/regular/music-notes.svg?raw';
	import qualitySvg from '@phosphor-icons/core/regular/waveform.svg?raw';
	import menuSvg from '@phosphor-icons/core/regular/list.svg?raw';
	import playSvg from '@phosphor-icons/core/fill/play-fill.svg?raw';
	import pauseSvg from '@phosphor-icons/core/fill/pause-fill.svg?raw';
	import nextSvg from '@phosphor-icons/core/fill/skip-forward-fill.svg?raw';
	import previousSvg from '@phosphor-icons/core/fill/skip-back-fill.svg?raw';
	import homeSolidSvg from '@phosphor-icons/core/fill/house-fill.svg?raw';
	import searchSolidSvg from '@phosphor-icons/core/fill/magnifying-glass-fill.svg?raw';
	import playlistSolidSvg from '@phosphor-icons/core/fill/playlist-fill.svg?raw';
	import peopleSolidSvg from '@phosphor-icons/core/fill/users-three-fill.svg?raw';

	const files = {
		home: homeSvg,
		search: searchSvg,
		playlist: playlistSvg,
		shuffle: shuffleSvg,
		loop: loopSvg,
		loopOne: loopOneSvg,
		volume: volumeSvg,
		muted: mutedSvg,
		add: addSvg,
		lyrics: lyricsSvg,
		download: downloadSvg,
		downloaded: downloadedSvg,
		remove: removeSvg,
		party: peopleSvg,
		headphones: headphonesSvg,
		settings: settingsSvg,
		show: showSvg,
		hide: hideSvg,
		more: moreSvg,
		share: shareSvg,
		edit: editSvg,
		delete: deleteSvg,
		leave: leaveSvg,
		back: backSvg,
		refresh: refreshSvg,
		undo: undoSvg,
		combine: combineSvg,
		find: findSvg,
		queue: queueSvg,
		playNext: playNextSvg,
		record: recordSvg,
		artist: artistSvg,
		radio: radioSvg,
		tag: tagSvg,
		save: saveSvg,
		check: checkSvg,
		folder: folderSvg,
		file: fileSvg,
		picture: pictureSvg,
		copy: copySvg,
		invite: inviteSvg,
		up: upSvg,
		down: downSvg,
		collapse: collapseSvg,
		top: topSvg,
		autoplay: autoplaySvg,
		stop: stopSvg,
		number: numberSvg,
		screen: screenSvg,
		lock: lockSvg,
		unlock: unlockSvg,
		fullscreen: fullscreenSvg,
		customise: customiseSvg,
		scene: sceneSvg,
		history: historySvg,
		album: albumSvg,
		quality: qualitySvg,
		menu: menuSvg,
		play: playSvg,
		pause: pauseSvg,
		next: nextSvg,
		previous: previousSvg,
		homeSolid: homeSolidSvg,
		searchSolid: searchSolidSvg,
		playlistSolid: playlistSolidSvg,
		partySolid: peopleSolidSvg
	};
	export type IconName = keyof typeof files;
	const shape = (svg: string) => svg.replace(/^<svg[^>]*>|<\/svg>\s*$/g, '');
</script>

<script lang="ts">
	let { name, size = 24 }: { name: IconName; size?: number } = $props();
</script>

<svg viewBox="0 0 256 256" width={size} height={size} fill="currentColor" aria-hidden="true">
	<!-- From the package above, never from people. -->
	{@html shape(files[name])}
</svg>

<style>
	svg {
		flex-shrink: 0;
	}
</style>
