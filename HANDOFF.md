# Hi-Fi45 handoff

Written 2026-12-17 for the next Claude taking over. Current version: **Alpha 1.9.53** (guide rewrite in `HOWTO_TOPICS`, pushed 2026-12-23). The version before it was **1.9.52** (1.9.51 was released by another Claude after this doc was written: Tesla art timing, a silent MediaSession nudge, and pause-cause logging; see CHANGELOG), live at https://sugarbizmusic.github.io/mymusic/. The matching code is in the same zip as this file.

Hi-Fi45 is Jimmy's personal and band music player. It is a Progressive Web App made of static files on GitHub Pages, with no backend. It streams audio from a private Google Drive folder. Jimmy uses it on an iPhone (installed to the home screen), in a Tesla over Bluetooth, and in desktop Chrome on a Mac.

## 1. Working agreement with Jimmy

- **Model-level rule (standing, from the start of the engagement):** if a task is not covered by a handoff, say *before doing it* when it could be done by a lesser model (for example Sonnet or Haiku), so he can switch and save usage. Dual-audio, MediaSession and queue work has been recommended for Opus. Simple UI work, packaging and copy changes do not need Opus.
- He tests in the real world (car, phone, laptop) and reports by pasting the in-app **Event log** (section 8) and sometimes photos. Logs are the main evidence. Ask for one whenever a bug is not reproducible.
- He installs each release himself by replacing files (section 4). Every release is delivered as a zip with `SendUserFile` and a short plain-language note on what changed and what to watch for.
- He prefers short answers, no jargon, and honest statements of what is and is not confirmed.
- Timezone America/New_York. Log timestamps are local time.

## 2. How the app is built

All files sit at the top level of the repo (`sugarbizmusic/mymusic`). There is no build step.

| File | What it does |
|---|---|
| `index.html` | Markup for everything: welcome/connect screen, library, player (home and expanded), Browse folders modal, libraries modal, how-it-works modal, event log panel, the `#shuffleMenu`, the `#appMenu`. Loads Google Identity Services (`accounts.google.com/gsi/client`) and `app.js?v=<version>`. Two audio elements: `#audio` and `#audio2`. |
| `app.js` (~1,230 lines, ~110 KB) | All logic. Dense, mostly one statement per line. The first-line comment describes the latest release. Details in section 3. |
| `styles.css` (~1,220 lines) | All styling. 70s-funk dark palette, Space Grotesk headings, hardware-style buttons and knob, the expanded and pop-out layouts, menus. Some later features append their own block at the end. It still references `knob-back.png` and `knob-cap.png`, which are leftovers (see section 7). |
| `sw.js` | Service worker. Caches the app shell under `mymusic-shell-v1-9-NN` (network first, cache fallback). Serves cover art for the lock screen and car from a second cache, `hifi45-art`, at `./__art/...`. The activate step deletes every cache except these two. |
| `manifest.webmanifest` | PWA manifest. Name Hi-Fi45, standalone, `#140915`, icons `logo-192.png` and `logo-512.png`. |
| `logo-192.png`, `logo-512.png`, `apple-touch-icon.png` | App icon (the "45" record). |
| `vinyl-overlay.jpg`, `no-art.jpg` | Sleeve texture over cover art and the placeholder cover. |
| `btn-on.webp`, `btn-off.webp`, `btn-press-on.webp`, `btn-press-off.webp`, `knob.png`, `vu-meter.png` | Skeuomorphic transport buttons, volume knob and VU meter. |
| `knob-back.png`, `knob-cap.png` | Unused leftovers (replaced by `knob.png` in 1.9.14). Not cached by `sw.js`. |
| `CHANGELOG.md` | Per-release notes, newest first. |
| `SETUP.md` | Per-release install notes, oldest first. |
| `HANDOFF.md` | This file. |

### 3. Inside app.js

Search for the function names below. Line numbers drift.

- **Config and constants:** `CONFIG` (OAuth client ID and root folder ID), `SUPPORTED` (mp3, wav, m4a, aac, flac, mp4), `APP_VERSION`.
- **Event log:** `hlog(tag,msg,key)` writes to a 400-entry ring buffer in `localStorage` (`hifi45_log_v1`). Repeated lines collapse as `(xN until time)`. Each line is prefixed `V` (page visible) or `H` (hidden).
- **Libraries:** a "library" is a Drive folder. `curLib()`, `ROOT()` (current library's root id), `libraries` saved in `hifi45_libraries_v1`. Users can add more libraries by pasting a Drive folder link. Share links look like `?lib=<folderId>` and song links like `?lib=<id>&play=<songId>` (`shareUrl`, `songShareUrl`, `tryPendingShare`).
- **Library scan and cache:** `scanLibrary`, `walkFolder` (recursive, builds `path` and `pathIds` per track), `driveList`, `driveGet`. The track list is cached per library in `localStorage` (`libCacheKey`).
- **Custom order:** `hifi45-order.json` is stored in the library's top Drive folder, so everyone sees the same order. Writing it needs the wider `drive` scope, requested only when "Edit order" is first used. Related functions: `orderSort`, `allSongsSort`, `refreshOrder`, `applyOrderEverywhere`, and `hifi45_order_*` cache keys.
- **Auth:** section 3a.
- **Downloading:** `downloadFile(id,kind,signal)` streams `files.get?alt=media` through `fetch` with a Bearer token and a `getReader()` loop. When the connection drops mid-stream it resumes with an HTTP `Range: bytes=<received>-` request, up to 5 attempts with backoff. 401 and other non-OK statuses are not retried. Aborts are logged as `dl-cancelled`. This was needed because the largest files (about 20 MB or more) kept failing over cell service.
- **Level (loudness normalization):** `levelBlob` measures each song offline with `OfflineAudioContext`, then renders a gain-adjusted, limited WAV so it plays through a plain `<audio>` element (works with the screen off). Songs over 15 minutes are skipped (`level-skip`).
- **Dual-audio player (the delicate part):** `audioA` and `audioB` are assigned to `audio` (active) and `otherAudio()` (spare). The next song is prefetched, leveled and loaded into the spare ("standby", `standbyTrackId`). At track end, or on Next when the next song is ready, `swapToStandby` plays the spare element immediately (no download), which is what makes background and screen-off track changes work. `_playTrackById` is the normal load path. `playGen` is a generation counter and `playAbort` and `prefetchAbort` are `AbortController`s, so a newer choice cancels an older in-flight load. `swapToStandby` must bump `playGen`, abort `playAbort` and call `cancelCarNudge()` before reassigning `audio` (a 1.9.47 fix for the skip snap-back).
- **MediaSession (lock screen and car):** `updateMediaSession` sets metadata and action handlers (play, pause, previous, next; the ±15 s seek actions were deliberately removed). `setMediaSessionState` sets `playbackState` and `setPositionState` (and uses the `swapPlaying` flag so the car is never told "paused" mid-swap). `republishNowPlaying` and `scheduleNowPlayingKicks` re-send metadata and state at 1.5, 4 and 9 s after play. Hardware-button handlers are wrapped in `act()`, which logs `media-button` lines.
- **Ghost player guard:** `stopGhost(el,why)`. iOS sometimes starts the spare element on its own (double audio, and a play triangle in the car). The guard stops it, resets its time, and logs `ghost-play`.
- **Cover art for lock screen and car:** `loadArtwork` finds the first image in the song's folder, `makeMediaSessionArtDataUrl` resizes it to 512, 256 and 128 JPEGs, `serveArtFromSite` puts each in Cache Storage `hifi45-art` under `./__art/a<stamp>-<size>.jpg`, and `sw.js` answers those URLs. A `data:` URL is only the fallback when the service worker is not controlling the page. `artList()` builds the MediaMetadata artwork array. `pruneArtCache` removes older art.
- **Car nudge:** `maybeScheduleCarNudge`, `runCarNudge`, `cancelCarNudge`. On a fresh start (first real song since opening, or after a pause of 20 s or more) with the page visible, one quick pause and play about 2.5 s in (about 0.4 s blip) to make the car refresh its play icon and timeline. Logged as `car-nudge`. State: `carNudging, carNudgeTimer, everPlayed, pausedSince`. Event handlers return early while `carNudging`.
- **Unload and resume:** the `pagehide` handler saves a resume point (`hifi45_resume_v1`), clears MediaSession metadata, and sets playbackState to none. `offerRelaunchResume` offers "pick up where you left off" only if iOS cut the app off mid-song, within 2 h, in the same library. Otherwise `startShuffleOnOpen` runs. These state variables are declared near the top of the file on purpose: the cached-token boot path runs at load, so declaring them later causes a TDZ crash.
- **Shuffle:** `shuffleScope = null | {type:"all"|"folder", id, name, auto}`. Helpers: `canonicalTrack`, `inScope`, `scopeTracks`, `shuffledScopeQueue`, `setShuffleScope`, `setQueueForFolder`, `setQueueForList`, `chooseShuffleScope(scope,{restart})`, `turnShuffleOff`, `startShuffleOnOpen` (auto whole-library shuffle on open, ends at the first user pick), `shuffleMenuOptions`, `openShuffleMenu`, `updateShuffleBtn`, `folderShuffleScope`, `updateFolderShuffleBtn`. Two entry points: the Now Playing shuffle icon `#shuffleBtn` (menu: Whole library, each ancestor folder with "includes subfolders", Shuffle off) and the Browse folders **Shuffle folder** button `#folderShuffleBtn` ("Shuffle all" at the top level). A user-chosen scope persists while picking songs inside it and ends when picking outside it.
- **Browse and UI:** `renderFolderContents`, `_renderFolderContents`, `enterFolder`, `navigateTo`, `closeFolderModal`, `renderBreadcrumbs`, expanded player and desktop pop-out window (`pipWin`), VU meter and knob, history strip (Last played / Up next), libraries modal, how-to topics.
- **Test hook:** `window.HiFi45App` (also `MyMusicApp`, `Drive45App`) is a frozen object exposing, among others, `getLog()`, `getQueue()`, `getShuffle()`, `closeFolderModal`, `currentFolderId`.
- **localStorage keys:** `mymusic_token_v1`, `mymusic_drive_authorized`, `hifi45_libraries_v1`, `hifi45_current_library`, `hifi45_library_*` (track caches), `hifi45_order_*`, `hifi45_order_local_*`, `hifi45_log_v1`, `hifi45_resume_v1`, `mymusic_history_v1`, `mymusic_level_v1`, `mymusic_volume_v1`, `mymusic_xfade_v1` (crossfade was removed in 1.9.11), `mymusic_pip_size`, `mymusic_library_v1`, `hifi45_hearts_<libraryId>`.

### 3a. Google sign-in and Drive access

- **Flow:** Google Identity Services **token client** (OAuth 2 implicit flow, `google.accounts.oauth2.initTokenClient`). No refresh tokens and no backend. The OAuth Client ID is in `CONFIG.CLIENT_ID` in `app.js` (a public value): `249160747385-th1vq4sp43pjk40vle5jrnojd965morb.apps.googleusercontent.com`. The default library root is `CONFIG.ROOT_FOLDER_ID` (`1cdOpz-ziw1JcrtHaQupqnDMRZzviUiCJ`, the Drive folder named "MyMusic").
- **Scope:** `https://www.googleapis.com/auth/drive.readonly` for everything. The full `https://www.googleapis.com/auth/drive` scope is requested only when the user first edits the custom order (it writes `hifi45-order.json`). `hasWriteScope()` and `scopeWaiter` handle that upgrade.
- **Tokens:** an access token lasts about 60 minutes and is saved in `localStorage` (`mymusic_token_v1`, with expiry and granted scopes). `loadToken` reuses it on reload. `withToken(fn)` runs `fn` with a valid token or queues it and calls `requestToken(false)` (a silent re-grant with `prompt:""`; the first time uses `prompt:"consent"`). The popup can be blocked or closed (`token-popup-failed popup_closed` in the log is common). When the token has expired the app shows a "tap a track or Reconnect" state and re-requests on the next tap. Tracks already loaded in memory keep playing with no sign-in.
- **Access control:** the app never uses a service account. Whoever is signed in sees only what their Google account can open. The MyMusic folder is private, so the signed-in Google account must have access to it. Bandmates sign in with their own Google accounts and see only folders shared with them in Drive. Share links (`?lib=`) just tell the app which folder id to add as a library.
- **Drive calls:** REST v3 through `fetch`: `files.list` (`'<parent>' in parents and trashed=false`, `supportsAllDrives`, `includeItemsFromAllDrives`), `files.get` for metadata, `files.get?alt=media` for audio and art. Shortcuts to folders are followed.
- **Google Cloud Console:** I never saw the console in this engagement, so I cannot say how the OAuth consent screen is configured (testing vs published, test users). The client must have `https://sugarbizmusic.github.io` as an authorized JavaScript origin. If sign-in ever breaks for everyone, check that first, then the consent screen status.
- **Hosting:** GitHub Pages serves the repo root. The repo's only commit so far is a web upload ("Add files via upload"). Do not change the Pages configuration.

## 4. How to install a new version

Jimmy installs by hand:

1. Replace these four files in the GitHub repo (`sugarbizmusic/mymusic`) with the ones from the zip: `index.html`, `app.js`, `styles.css`, `sw.js`. (Replace image files, `manifest.webmanifest` or the docs only when a release says so. He cannot update just `index.html`: version strings and the cache name live in all four.)
2. Open the app and **reload twice**. The first load installs the new service worker. The second load lets it take over (the cover-art fix needs that).
3. Confirm the version label at the bottom of the player reads `ALPHA <version>`.

## 5. Release procedure used each time

1. Make the change in the working copy.
2. Bump the version everywhere: `sed -i 's/1\.9\.OLD/1.9.NEW/g; s/mymusic-shell-v1-9-OLD/mymusic-shell-v1-9-NEW/g' index.html styles.css sw.js app.js`. That covers the `ALPHA` label, `?v=` query strings, `APP_VERSION`, and the cache name. Rewrite the first-line comment of `app.js`.
3. `node --check app.js` and `node --check sw.js`. Check no file is empty (`wc -c`).
4. Run the regression scripts (section 9).
5. Add entries to `CHANGELOG.md` (top) and `SETUP.md` (bottom).
6. Zip `index.html app.js styles.css sw.js` (and any changed assets or docs), send with `SendUserFile`, and tell him what changed and what to watch.

Pitfalls seen: `Edit` failed once because of an invisible character in `old_string`; a scripted string replace once removed a whole function because the start and end anchors spanned more than intended (`loadArtwork` was deleted and every song failed to load, caught by the art test). Always rerun the tests after scripted edits.

## 6. Version history (short)

- **1.9.1 to 1.9.9:** artwork tile fix, service worker refresh, quick Reconnect sign-in, expanded full-screen player, new look (70s funk palette, logo, vinyl overlay), Last played / Up next strip.
- **1.9.10 to 1.9.15:** Level (offline loudness) moved to background pre-processing so it works with the screen off; crossfade removed; next song prefetched in the last 25 s; search in the picker; skeuomorphic buttons, knob, VU meter.
- **1.9.16 to 1.9.23:** desktop pop-out window and large-screen layout, new icon.
- **1.9.24 to 1.9.28:** add libraries by pasting a Drive link, custom order saved to `hifi45-order.json`, event log (open by tapping the version label 5 times), ⋯ menu.
- **1.9.29 to 1.9.34:** lock screen and car controls moved to previous/next (no ±15 s), next song held in memory so a swap needs no network, cover art as a plain image, restart-button lockout, spare-player background track changes.
- **1.9.35 to 1.9.40:** multi-library and share-by-link guides, song share links (`&play=`), copy-link icon, shuffle (first version).
- **1.9.41 to 1.9.44:** "Failed to fetch" on large files fixed: retries, then Range-resume downloads (5 attempts).
- **1.9.45:** car fixes: ghost-player guard, MediaSession re-sends, resume-after-unload, cover art served as a site URL (lock screen art confirmed working).
- **1.9.46:** shuffle scopes (whole library, a folder and subfolders), app opens on shuffle-all with a random song queued (confirmed working).
- **1.9.47:** skip snap-back fix (`swapToStandby` cancels in-flight loads) and the fresh-start play-icon nudge.
- **1.9.48:** "Shuffle folder" button in Browse folders ("Shuffle all" at the top level).
- **1.9.49:** art in 512, 256 and 128 sizes with an album name on every song; `swapPlaying` guard and state re-sends on track changes; open-time play no longer counts as a fresh start. (A nudge after track changes was added here and removed again in 1.9.50.)
- **1.9.50:** removed the audible pause/play blip after a skip. The nudge now runs only on a fresh start.
- **1.9.51:** Tesla cover art timing (the new song's Now Playing card goes out once it is really playing, with its own art), a silent MediaSession-only nudge 2.5 s and 8 s after each song starts, and event-log lines for every pause with its cause.
- **1.9.52 (current):** hearts. `heartBtn` on Now Playing, `.track-heart-btn` on rows, a `heartsBtn` ("♥ N") in the toolbar opening the picker in `hearts` mode (`PICKER_TITLES.hearts`, `pickerSongs()`), a `heartsBar` with Play all and a two-tap Clear all hearts. State: `getHearts`, `toggleHeart`, `clearHearts`, `heartedTracks`, `playHearted`, `refreshHearts`; stored per library in `localStorage` key `hifi45_hearts_<libraryId>` as an ordered array of track ids; local to the device. Test hook: `HiFi45App.getHearts()`. Log tags `heart-on`, `heart-off`, `hearts-cleared`.

Full per-release detail is in `CHANGELOG.md`. Note that the changelog in the repo before this zip stopped at 1.9.47; 1.9.48 to 1.9.50 entries were added in this zip.

## 7. Open issues

All three are unresolved and need real-world feedback from Jimmy.

### 7a. Car phantom play button (Tesla over Bluetooth)

- **Symptom:** the Tesla screen shows a play triangle (and no progress line) while the phone is playing. Tapping it flips the icon to pause and the timeline appears, but the music is unaffected (the log shows `media-button play | was playing`). He has photos: first shows the triangle, second shows pause after the tap. It appears at fresh starts and also after automatic track changes.
- **Evidence:** the 12:02 log (1.9.48) showed the nudge had not run for the first song (the open-time play counted as "already played") and that the photographed song started through a track swap, which the nudge did not cover.
- **What has been tried:** re-sending Now Playing at 1.5, 4 and 9 s (1.9.45 and 1.9.49), the car nudge on a fresh start (1.9.47), `swapPlaying` so the car is never told "paused" mid-swap (1.9.49), a nudge after track changes (1.9.49, removed in 1.9.50 because the blip was audible). 1.9.50 still has the fresh-start nudge only.
- **Not yet confirmed on a real drive:** whether 1.9.50 leaves the triangle after track changes. Jimmy is going to test and report. Ask for the Event log from the drive: look at `car-nudge` lines (V or H shows whether the screen was on). The nudge only runs with the page visible, and iOS may refuse a pause/play while hidden, so a screen-off drive may never get it.
- **Ideas if it persists:** a quieter way to make the car notice a state change (for example a very short `setPositionState` or playbackState sequence with the element kept playing), or accept it as an iOS or Tesla limit.

### 7b. Cover art in the car

- **Status:** lock screen shows the art (confirmed after 1.9.45). The Tesla still showed the grey music-note placeholder in his photos (with "Secret Room / Sugar Business" text).
- **Fact gathered:** Spotify's iPhone app shows cover art in this Tesla over Bluetooth, and Apple Music shows it "in most cases but not all". So the car can display art, but may request it only once, early, and give up if it is not ready yet.
- **Tried (1.9.49):** three sizes (512, 256, 128) as real site URLs, an album name on every song, and re-sends after play starts. No Tesla result yet.
- **Honest possibility:** iOS may forward only title, artist and album over Bluetooth for web apps. If 1.9.49 and 1.9.50 do not show art in the car, it is probably an iOS or Tesla limit and the chase can stop.

### 7c. Laptop playback stopping (desktop Chrome on a Mac)

- **Symptom:** after a few songs the play state stops.
- **Log analysis (1.9.49, ~14:16 to 16:38):** automatic track changes in a background tab worked many times. Two stops were seen: (1) 15:23:37, a `media-button pause` arrived from the system while the tab was hidden (media key, headphones or Bluetooth change, or another app taking audio); the app obeyed it. (2) 16:34:30, the player was paused at 2:19 with no logged cause; the song had started at 16:34:14, so the position implies a timeline drag, and a `car-nudge` had run at 16:34:16. Jimmy says this one stopped on its own.
- **Suspect:** the track-change nudge from 1.9.49. During the nudge `onpause` returns early without logging (`carNudging` is true), and `cancelCarNudge` during the 0.4 s window leaves the player paused. 1.9.50 removed the track-change nudge. A short-song test (7 s songs, 14 auto-advances, page visible) could not reproduce any stop.
- **Next step if it recurs on 1.9.50:** add a log line for every pause, including those suppressed during the nudge, and which code path caused it (offered to Jimmy, not yet built). Ask what he was doing (another app or tab, Bluetooth change, lid or sleep).

## 8. How Jimmy sends logs

Tap the version label at the bottom of the player 5 times quickly (or ⋯ menu, then Event log). Buttons: Share, Copy, Clear, Close. The log header shows the version and user agent. Tags to know: `track-play`, `track-swap`, `track-load`, `track-cancelled`, `track-superseded`, `dl-start/ok/cancelled/retry/fail`, `prefetch-*`, `level-*`, `standby-*`, `audio-play/pause/waiting`, `media-button`, `media-session buttons`, `ghost-play`, `car-nudge`, `player-state`, `unload-state`, `resume-offered`, `shuffle-on/off`, `art-resized`, `token-*`, `visibility`, `pagehide`, `boot`.

## 9. Test notes

**The test scripts were not saved to the repo and are lost.** They lived only in the previous Claude's workspace, which was reset. The harness is easy to recreate:

- Playwright (Python) driving `/usr/bin/google-chrome` with `--no-sandbox --autoplay-policy=no-user-gesture-required`, a phone-sized viewport (390×844, touch), and a local `python -m http.server` serving the repo folder.
- Mock Google sign-in: `ctx.route('https://accounts.google.com/gsi/client', ...)` returns a script that defines `window.google.accounts.oauth2.initTokenClient` whose `requestAccessToken` calls the callback with `{access_token:'fake', expires_in:3600, scope:'https://www.googleapis.com/auth/drive.readonly'}`.
- Mock Drive: `ctx.route('https://www.googleapis.com/**', handler)`. For `alt=media` return a short generated WAV (stdlib `wave`; 7 to 30 s of a sine tone). For list queries parse `'<id>' in parents` from the URL (decode with `urllib.parse.unquote_plus`, because `+` encodes spaces) and return `{"files":[...]}` from a small nested tree (a root folder with a band folder, two subfolders and loose songs). For `files/<id>` metadata return `{id,name}`. Include a `cover.jpg` file in a folder to test art.
- Click `#welcomeConnectBtn`, wait about 3 s for the scan, then drive the UI with taps or `page.evaluate`. Read state from the DOM (`#trackTitle`, `#playBtn` class, `#status`), `navigator.mediaSession.playbackState`, and `HiFi45App.getLog()` / `getQueue()`.
- Test the service-worker art path by loading the page, reloading once (so the worker controls the page), then checking `navigator.mediaSession.metadata.artwork` contains `http://127.0.0.1:<port>/__art/...` URLs that fetch as `image/jpeg`.
- To simulate a mid-stream download drop, stub `window.fetch` with a `ReadableStream` that errors partway (a wrong `Content-Length` does not produce a real drop).
- Harmless noise: the network proxy blocks `accounts.google.com`, `fonts.googleapis.com` and a few Google update hosts in the test environment. Use a different local port per script if you run them in parallel (a clash caused one spurious timeout).

**Coverage the old scripts gave (rebuild these as regression checks):**

1. Base playback: next, previous, track-end swap, spare-player swap timing (no stalled lines), Drive down after a preload still plays the next song, pause/play, menu items, no leaked blob URLs.
2. Download retry, outage, cancel, and Range-resume after a dropped stream.
3. Car fixes: art served as a site URL, ghost-play guard (force the spare element to start and confirm it is stopped and standby stays usable), resume-after-unload, repeated Next spam (never more than one element playing), skip snap-back (a skip during a slow load must not let the older song finish and replace it).
4. Shuffle scopes with a nested tree: whole-library shuffle on open, play tap starts the queued song, picking inside a chosen scope keeps shuffle and plays the pick first, picking outside turns it off, menu options, Shuffle off restores folder order, and the Browse header button (label "Shuffle all" at the root and "Shuffle folder" inside a folder, lit state, closes Browse, a parent folder includes subfolders).
5. Car nudge: runs on a fresh start, not after a track change (as of 1.9.50 the expected count after a track change is unchanged), not on a short pause and resume (under 20 s), and a tap during the blip leaves the player paused.
6. Soak: 14 short songs auto-advancing with the page visible keep `playing`, icon and `playbackState` consistent.

**What cannot be tested here:** the Tesla, the iOS lock screen and real Bluetooth behavior. Those only come from Jimmy's drives and his Event logs.

## 10. Where things stand

- 1.9.50 is deployed. Jimmy installed it on 2026-12-11 and was going to test it on the laptop and in the car. No report back yet at the time of writing.
- Confirmed working by him: download resume on big files, shuffle-library on open, lock-screen cover art, Shuffle folder button (his 12:02 log shows it ran: `shuffle-on Demos + subfolders`).
- Waiting on him: Tesla art result, whether the phantom play triangle returns after track changes now that the track-change nudge is gone, whether the laptop stops recur on 1.9.50.
