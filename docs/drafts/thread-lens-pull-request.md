# Draft, not sent: pull requests to Thread Lens

Two pull requests, because Thread Lens asks for one change in each. Send the fix first: it is small and does not depend on the pictures.

Before sending:

- Make each branch from the current Thread Lens `main`, not from this repository. The commit `4c84267` holds both changes and a few others, so split it.
- Leave out this app's name, package id, icon, Deepgram code and screenshots.
- Run `npm run check` and `npm run coverage:diff -- upstream/main` on each branch, and fill in the blanks.
- Try the pictures on real glasses first, and say what you saw.

---

## 1. Show a changed reply once after its thread was opened

**What changes for someone using Thread Lens?**

If a reply was still being written when you opened its thread, the finished reply could appear below the half-written one, so you saw it twice. Now the finished one replaces it.

**Why it happened**

`fetchThread` asks for `compactIds=1`. T3 then sends each id once, in an `ids` table, and a number wherever the id is used. Live updates carry the full ids. Thread Lens put back only `requestId`, so a message in the snapshot had the id `1` and its update had `message:…`. `upsertMessage` found no match and added the update as a new message. The same applied to turn items, so a step could be listed twice.

**The fix**

`src/t3/ids.ts` puts all ids in a snapshot back before anything reads it. It follows the same rule as T3's own `orchestrationV2IdTable.ts`: fields named `id` or ending in `Id`, lists ending in `Ids`, and the same inside `item`. It replaces `resolveRequestId`. A snapshot from an older server without an `ids` table is left as it is.

**How I tested it**

- Unit tests: ids are put back where T3 shortens them and nowhere else, and a live update replaces the reply it changes.
- Against a real T3 0.1.18 server with a stand-in agent: open a thread again, send another message, and check that no id or reply is there twice.
- `npm run check`: [result on the branch]
- On G2 glasses: [not tested yet]

**What reviewers should know**

No new permissions, network access or stored data.

---

## 2. Show pictures from threads on the glasses

**What changes for someone using Thread Lens?**

You can look at the pictures in a thread on the glasses:

- images attached to a message,
- pictures a tool returned, such as a browser screenshot,
- image files the agent looked at, or that a reply shows or links to.

They open full screen, newest first. You can go through them and zoom in to read small text. Bright pages are shown with light and dark swapped so they don't glare, which can be turned off. While a picture is open, the phone page shows it in colour.

**How it works**

- `src/images/find.ts` finds the pictures. Pictures on websites are left out, because the app talks only to paired servers.
- `src/t3/assets.ts` asks T3 for a short-lived address (`assets.createUrl`), checks that it is on the paired origin and loads the picture. It refuses pictures over 25 MB.
- `src/images/raster.ts` turns the picture into 16 shades, matched to the light levels of the display, and cuts it into four tiles of 288 × 130. Empty tiles are not sent on a new page.
- `src/images/viewer.ts` holds the viewer. A picture that arrives after you moved on is never drawn over a newer screen.
- `controller.ts` changes only where it opens the viewer and draws the tiles.

**A new permission**

Pictures attached to messages or returned by tools need nothing new. Image files on the computer need `filesystem:read`. T3 has nothing narrower, so the permission covers every file T3 can read there. The app only opens pictures with it.

In this app it is on by default as **Show image files** when pairing, and can be turned off. For Thread Lens you may prefer it off by default. Without it, attached and returned pictures still work, and the viewer says what to do for the others.

**How I tested it**

- Unit tests for finding, loading, drawing and the viewer, and tests that go through the glasses screens.
- Against a real T3 0.1.18 server: pictures returned by a tool, a picture file, a deleted file and a pairing without the permission.
- In the Even Hub simulator.
- `npm run check`: [result on the branch]
- On G2 glasses: [not tested yet. To check: whether four tiles arrive reliably over Bluetooth, and how bright the shades look]

**What reviewers should know**

The whitelist does not change. Pictures are kept in memory while the viewer is open and never saved. If this is more than you want to maintain, I am happy to split it further or keep it in my own version.
