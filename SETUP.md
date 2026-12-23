# MyMusic Alpha 1.9

Replace the existing app files in the GitHub repository with the files in this folder:
`index.html`, `app.js`, `styles.css`, `manifest.webmanifest`, and `sw.js`.

Keep the repository's GitHub Pages configuration unchanged. The configured Google OAuth Client ID and private MyMusic Drive root folder ID are retained in `app.js`.

The app requires the Google account used for OAuth to have access to the restricted MyMusic Drive folder. If Google authorization expires or is revoked, use Reconnect Drive.


### Alpha 1.9.2 cache refresh
After replacing the five app files, reload the page once. The updated service worker uses a new cache namespace and refreshes app assets from the network.


### Alpha 1.9.3
Replace all five app files. Confirm the player shows ALPHA 1.9.3 after reload. In Chrome Console, `MyMusicApp.getNavigationState()` reports navigation controls and library state.


### Alpha 1.9.4
Replace all five app files and reload once. Confirm the player shows ALPHA 1.9.4. Connect once; after that, reloads within the hour need no sign-in, and later visits need one tap.


### Alpha 1.9.5
Replace all five app files and reload once. Confirm the player shows ALPHA 1.9.5. Test expanding the player to full screen (`⤢`), browsing Drive folders from the expanded view, and resuming playback with one tap if a token expires during autoplay.


### Alpha 1.9.6
Replace all five app files and reload once. Confirm the player shows ALPHA 1.9.6. Test clicking "Browse folders" from inside the expanded full-screen player, verify edge-to-edge cover art with bottom gradient text overlay, and test the new Level and Crossfade toggles.


### Alpha 1.9.7
Upload all app files including the three PNG logo assets (`logo-192.png`, `logo-512.png`, `apple-touch-icon.png`) and reload once. Confirm the player shows ALPHA 1.9.7, your vinyl/ribbon emblem appears in the header and default player art, and the dark 70s funk color palette and Fraunces/Plus Jakarta Sans typography load cleanly.


### Alpha 1.9.8
Upload all app files including the updated PNG logo assets (`logo-192.png`, `logo-512.png`, `apple-touch-icon.png`) and `vinyl-overlay.jpg`, then reload once. Confirm the player shows ALPHA 1.9.8, headlines use Space Grotesk sans-serif, cover art scales cleanly inside the viewport on mobile/desktop without clipping, and the distressed vinyl sleeve texture blends over the artwork.


### Alpha 1.9.9
Upload ALL files in this package (including the PNG logos and vinyl-overlay.jpg), replacing everything in the repo, then hard reload. Confirm the player shows ALPHA 1.9.9.


### Alpha 1.9.10
Replace all files, close and reopen the app, confirm ALPHA 1.9.10. Test: play a song, lock the phone, and confirm it keeps playing into the next song.


### Alpha 1.9.11
Replace all files, close and reopen the app, confirm ALPHA 1.9.11. Crossfade is gone; Level remains.


### Alpha 1.9.12
Replace all files, close and reopen the app, confirm ALPHA 1.9.12.


### Alpha 1.9.13
Replace all files — there are 7 new image files (buttons, knob, VU meter), 18 files total. Close and reopen the app, confirm ALPHA 1.9.13.


### Alpha 1.9.14
Replace all files and delete knob-back.png and knob-cap.png from the repo (replaced by knob.png). Close and reopen the app, confirm ALPHA 1.9.14.


### Alpha 1.9.15
Replace all files (if you haven't already, delete knob-back.png and knob-cap.png). Confirm ALPHA 1.9.15.


### Alpha 1.9.16
Replace all files. Confirm ALPHA 1.9.16. In desktop Chrome the pop-out button appears next to Expand.


### Alpha 1.9.17
Replace all files. Confirm ALPHA 1.9.17.


### Alpha 1.9.18
Replace all files. Confirm ALPHA 1.9.18.


### Alpha 1.9.19
Replace all files. Confirm ALPHA 1.9.19. If the pop-out remembers an old size, resize it once.


### Alpha 1.9.20
Replace all files. From now on, every release bumps the ?v= number on styles.css and app.js in index.html.


### Alpha 1.9.21
Replace all files. Confirm ALPHA 1.9.21.


### Alpha 1.9.22
Replace all files. Confirm the header says Drive45 and ALPHA 1.9.22. If you've added the app to your iPhone home screen, remove and re-add it to pick up the new name.


### Alpha 1.9.23
Replace all files (new: no-art.jpg; updated: logo-192.png, logo-512.png, apple-touch-icon.png). Confirm Hi-Fi45 and ALPHA 1.9.23. Re-add the app to your iPhone home screen to get the new icon and name.


### Alpha 1.9.24 — sharing a library with bandmates
1. In Google Drive, share the folder (e.g. Sugar Business) with each bandmate's Google account as Viewer (or Editor).
2. In Google Cloud Console → Google Auth Platform (APIs & Services → OAuth consent screen) → Audience → Test users → Add users: add each bandmate's Gmail address. (Testing mode allows up to 100.)
3. In Hi-Fi45, open Browse folders, go into the folder, tap Share, and send them the copied link.
4. They open the link, tap Connect Drive, sign in, and accept Google's "unverified app" notice and the read-only Drive permission. About once a week Google asks them to approve again.


### Alpha 1.9.25
Replace all files. Then remove the Hi-Fi45 icon from your iPhone Home Screen and add it again from Safari (Share → Add to Home Screen), because iOS only reads the status bar setting when the app is added. Confirm ALPHA 1.9.25.


### Alpha 1.9.26 — custom order
Replace all files. The first time you reorder and tap Done, Google asks you to allow Hi-Fi45 to edit your Drive files (needed to save hifi45-order.json). Because the app is in Testing mode, Google may show its "unverified app" notice again; continue. The order file appears in the top folder of each library you reorder.


### Alpha 1.9.27 — event log
Replace all app files (index.html, app.js, styles.css, sw.js; the rest are unchanged), reload once and confirm the player shows ALPHA 1.9.27. To read the log, tap the version label 5 times, then Share or Copy. Before a car test: open the log, tap Clear, then drive. Afterwards open the log and Share it.


### Alpha 1.9.28 — ⋯ menu
Replace index.html, app.js, styles.css and sw.js (the rest are unchanged), reload once and confirm the player shows ALPHA 1.9.28. The ⋯ button (top right) opens Libraries, Rescan this library and Event log. Before a car test: ⋯ → Event log → Clear → Close, then drive. Afterwards ⋯ → Event log → Share.


### Alpha 1.9.29 — Connect button position
Replace index.html, app.js, styles.css and sw.js (the rest are unchanged), reload once and confirm the player shows ALPHA 1.9.29. Connect / Reconnect Drive is now beside "Your library".


### Alpha 1.9.30 — Level readout
Replace index.html, app.js, styles.css and sw.js (the rest are unchanged), reload once and confirm the player shows ALPHA 1.9.30. Under the LEVEL button you should see OFF, or the dB change for the current song when Level is on.


### Alpha 1.9.31 — button logging, next/previous on the lock screen, no error alert on autostart refusal
Replace index.html, app.js, styles.css and sw.js (the rest are unchanged), reload once and confirm the player shows ALPHA 1.9.31. Before a car test: ⋯ → Event log → Clear → Close. Afterwards share the log; "media-button" lines show what the car or lock screen sent.


### Alpha 1.9.32 — spare player for locked track changes
Replace index.html, app.js, styles.css and sw.js (the rest are unchanged), reload once and confirm the player shows ALPHA 1.9.32. Note index.html now contains a second <audio> element (id="audio2"); both must be present.
Test: ⋯ → Event log → Clear → Close, play a folder, lock the phone and leave it through 3 or 4 song changes, then share the log. Success looks like a "track-swap" line for each change and no "audio-stalled" lines.


### Alpha 1.9.33 — instant next/previous mid-song, car cover art, play/pause + scrubber sync
Replace index.html, app.js, styles.css and sw.js (the rest are unchanged), reload once and confirm the player shows ALPHA 1.9.33.
Test in the car: press next/previous partway through a song (not just near the end) and confirm it's instant; check that cover art now shows on the car screen; check that the car's play/pause button and scrubber match what's actually playing.


### Alpha 1.9.34 — REW only restarts the track, with a 4 s cooldown
Replace index.html, app.js, styles.css and sw.js (the rest are unchanged), reload once and confirm the player shows ALPHA 1.9.34. REW never jumps to a different song now; it restarts the current one and grays out for 4 seconds.


### Alpha 1.9.35 — How to use guide
Replace index.html, app.js, styles.css and sw.js (the rest are unchanged), reload once and confirm the player shows ALPHA 1.9.35. ⋯ → How to use opens a short guide for new users.


### Alpha 1.9.36 — "How it works" split into topics
Replace index.html, app.js, styles.css and sw.js (the rest are unchanged), reload once and confirm the player shows ALPHA 1.9.36. ⋯ → How it works now opens a topic list.


### Alpha 1.9.37 — cover-art note added to the guide
Text-only change to the "How it works" guide. Replace index.html, app.js, styles.css and sw.js, reload once, confirm ALPHA 1.9.37.


### Alpha 1.9.38 — copy link to a song
Replace index.html, app.js, styles.css and sw.js, reload once, confirm ALPHA 1.9.38. New share icons appear on track rows and the Now Playing screen; links look like ?lib=<folderId>&play=<songId>.


### Alpha 1.9.39 — cover art resized for the car
Replace index.html, app.js, styles.css and sw.js, reload once, confirm ALPHA 1.9.39.


### Alpha 1.9.40 — Shuffle
Replace index.html, app.js, styles.css and sw.js, reload once, confirm ALPHA 1.9.40. A Shuffle button now sits next to Edit order in Browse folders.


### Alpha 1.9.41 — fixes the "Failed to fetch" / every-song-fails bug
Replace index.html, app.js, styles.css and sw.js, reload once, confirm ALPHA 1.9.41. A track download that drops at the network level now retries once before giving up; if it keeps failing, the alert now says it looks like a connection problem instead of a generic error.


### Alpha 1.9.42 — Shuffle moved to the Now Playing panel
Replace index.html, app.js, styles.css and sw.js, reload once, confirm ALPHA 1.9.42. Shuffle is no longer in Browse folders at all — it's a lit icon on the Now Playing panel, left of the copy-link icon.


### Alpha 1.9.43 — real fix for "Failed to fetch" (mid-download drops)
Replace index.html, app.js, styles.css and sw.js, reload once, confirm ALPHA 1.9.43. The 1.9.41 retry only covered a failed connect; the event log showed the actual failure was a connection dropping partway through the download. The whole download now retries as one unit (up to 3 attempts) so a mid-transfer drop is recovered too.


### Alpha 1.9.44 — downloads resume instead of restarting on a drop
Replace index.html, app.js, styles.css and sw.js, reload once, confirm ALPHA 1.9.44. Failures only ever hit the two biggest files in the library, since a brief hiccup is more likely to land during a long transfer. A dropped download now resumes with an HTTP Range request from the last byte received (up to 5 attempts) instead of restarting from zero each time.


### Alpha 1.9.45 — car fixes (double song, play icon, art, dead player)
Replace index.html, app.js, styles.css and sw.js, reload twice (the second load lets the new service worker take over, which the cover-art fix needs), confirm ALPHA 1.9.45.


### Alpha 1.9.46 — shuffle the whole library or a folder + subfolders; opens on shuffle-all
Replace index.html, app.js, styles.css and sw.js, reload twice, confirm ALPHA 1.9.46.


### Alpha 1.9.47 — car skip snap-back fix; play-icon nudge on start
Replace index.html, app.js, styles.css and sw.js, reload twice, confirm ALPHA 1.9.47. (Includes 1.9.46's shuffle scopes.)



### Alpha 1.9.48 — Shuffle folder button in Browse folders
Replace index.html, app.js, styles.css and sw.js, reload twice, confirm ALPHA 1.9.48.


### Alpha 1.9.49 — cover art in three sizes, track-change play-state fixes
Replace index.html, app.js, styles.css and sw.js, reload twice, confirm ALPHA 1.9.49.


### Alpha 1.9.50 — blip after a skip removed
Replace index.html, app.js, styles.css and sw.js, reload twice, confirm ALPHA 1.9.50.


### Alpha 1.9.51 — Tesla cover art timing, silent play-state nudge, pause-cause logging (current)
Replace index.html, app.js, styles.css and sw.js, reload twice, confirm ALPHA 1.9.51.


### Alpha 1.9.52 — hearts
Replace index.html, app.js, styles.css and sw.js, reload twice, confirm ALPHA 1.9.52. Hearts you save are stored in the browser on that device, so a different device or a cleared browser starts with none.

### Alpha 1.9.53 — full How it works guide
Replace index.html, app.js, styles.css and sw.js, reload twice, confirm ALPHA 1.9.53.
