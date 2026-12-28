# Foreman build plan

**Goal:** Even Realities G2 app that follows and steers T3 Code threads on every computer, shows the
images in them, and takes voice through Deepgram.

**Architecture:** A fork of Thread Lens 1.2.4 with its history kept. New features live in their own
modules (`src/images/`, `src/voice/`) and touch `controller.ts` only where a screen or gesture needs
them, so upstream fixes keep merging. The phone talks straight to each T3 server and to Deepgram;
nothing sits in between.

**Design:** `docs/DESIGN.md` (the approved plan). Pairing: one link for each computer.

## Constraints

- SDK 0.0.16, Even app 2.2.10+. Name of 20 characters or fewer, without "Even". Unofficial, own branding.
- At most 4 image containers, each 20–288 × 20–144. Image sends run one at a time.
- At most 8 text containers, 10 menu items, 31 bytes per label.
- No key, token, machine name or address in the package or the repository.
- Whitelist: `*.ts.net`, `*.t3coderelay.com`, `api.deepgram.com`, each as `https` and `wss`.
- Deepgram requests always carry `mip_opt_out=true`.
- Approvals are always a tap, never a spoken word.

## Tasks

1. **Name and package.** Package id, app name, storage-safe label, credits, whitelist, `npm run check` green.
2. **Real server harness** (`test/live/`). Starts a real `t3` server with a stand-in ACP agent that
   returns text, a tool image, an image file and an approval. Nothing here needs an account.
3. **Finding images** (`src/images/find.ts`, `src/t3/ids.ts`). `imagesIn(live)` gives message
   attachments, viewed files, markdown images and tool results, newest first, without duplicates.
   Ids in compact snapshots are expanded, so a live update replaces its message instead of repeating it.
4. **Loading images** (`src/t3/assets.ts`). `assets.createUrl` → signed URL on the paired origin only →
   bytes through XMLHttpRequest. Clear errors for a missing permission, a deleted file and a file that is too big.
5. **Drawing images** (`src/images/raster.ts`). Fit or 2× zoom, 16 greys, dithering for photos, automatic
   inversion of bright pages, four tiles; blank tiles are skipped.
6. **Viewer on the glasses** (`src/images/viewer.ts`, controller). Tap: zoom. Swipe: next, or move when
   zoomed. Double tap: back. A newer picture cancels the one being sent.
7. **Pictures on the phone.** The same images in colour, and the "Show image files" permission when pairing.
8. **Deepgram** (`src/voice/deepgram.ts`, `src/voice/liveWords.ts`). Live socket with key terms, audio held
   until it opens, keep-alive while paused, final words on release.
9. **Voice on the glasses and phone.** Live words under the chat, review before sending on by default, key page with a
   test button, fallback to the T3 server's model and then to the recording.
10. **Pair several computers at once.** Paste any number of links; each is paired in turn with its own result.
11. **Docs, install guide, hardware checklist, CI** with a nightly run against the newest T3.

## What would bite a person, and the test that pins it

- A bad or cancelled Deepgram key while recording → the same recording goes to the T3 model (task 9).
- The first words said before the socket opens → they are sent, in order (task 8).
- An image arrives after you left the viewer → it is never drawn over another screen (task 6).
- A 6000 × 4000 photo or a 10-pixel icon → both fit the container limits (task 5).
- A pairing made without the file permission → the viewer says what to do, and other images still show (task 4).
