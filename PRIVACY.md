# Privacy policy: T3 Code for glasses

_Last updated: 2026-12-28_

T3 Code for glasses is an unofficial client for [T3 Code](https://github.com/pingdotgg/t3code) servers that you run yourself. It has no backend of its own, no accounts, no analytics and no tracking.

## What the app connects to

- **Your T3 Code servers**, at the addresses you enter or approve. A T3 Connect address passes through T3's tunnel. When a computer has two addresses, the app checks which one answers and switches by itself.
- **Deepgram**, only if you add your own Deepgram key. See [Voice recordings](#voice-recordings).

Nothing else. The people who make this app receive nothing. The Help page has links to this project and to Thread Lens on GitHub, which open only when you tap them.

**What it reads from your servers:** your threads, the pictures in them when you look at a thread, the next message T3 suggests (if you turned that on in T3), the models on offer and the names of linked computers. For the Dashboard and Usage pages it also reads the computer's CPU and memory, usage limits for each account a server reports (including accounts behind a usage-limit proxy, shown by email), scheduled tasks and token spend. If the pairing allows it, the phone asks a computer for its own T3 Connect address so it can offer it. It shows all this on your glasses and phone. What it keeps is listed under [Stored on your phone](#stored-on-your-phone).

**What it sends, when you ask:** messages, answers and approvals, starting or stopping a thread, pinning, settling or snoozing one, running or pausing a scheduled task, and spending a reset credit.

**Staying signed in:** when it starts and once an hour while it is open, the app looks for pairings that were last renewed more than a day ago, and contacts those computers to renew them. This includes second addresses you are not using and computers you switched off in the app, so they don't have to be paired again. Only removing a computer stops this.

## Permissions

| Permission | What it is used for |
|---|---|
| **Network** | Talking to your T3 servers, and to Deepgram if you add a key. The app can reach only the addresses in the table below. |
| **Glasses microphone** | Recording a voice message, only after you start one on the glasses. |

These are all the addresses the app may reach (`app.json`):

| Address | Used for |
|---|---|
| `https://*.ts.net` and `wss://*.ts.net` | Your own computers over Tailscale |
| `https://*.t3coderelay.com` and `wss://*.t3coderelay.com` | Your own computers over T3 Connect |
| `https://api.deepgram.com` and `wss://api.deepgram.com` | Turning your voice into text, only with your own Deepgram key |

The first two cover many addresses because everyone's computers have their own. The app contacts only the ones you pair, or add from a computer you paired. A build you make yourself can list more addresses.

### Access to files on your computer

Pairing asks T3 for permission to read files (`filesystem:read`), because T3 has no permission for pictures alone. That permission covers every file T3 can read on that computer. The app uses it only to open picture files that your agent's replies and tools point at. You can turn off **Show image files** before you pair. Pictures are loaded to your phone to be shown and are not saved there.

### Finding linked computers

**Find my other computers** is off by default. When you turn it on, the pairing also allows managing that computer's pairings and sessions (`access:read` and `access:write`). The app uses it only to list linked computers and to make a pairing code for one you add.

## Voice recordings

**With your own Deepgram key**, and **Show words while I speak** on:

- Your voice goes from your phone straight to Deepgram while you speak, starting as soon as you record. Cancelling a message keeps it out of your thread. It cannot take back what Deepgram has already heard. This includes recordings that turn out to be silent or very short.
- If part of a recording was missed, the whole recording is sent to Deepgram again.
- With it go the language you chose and up to 40 names that may come up: project names, words from thread titles that look like names, and a few common ones.
- Every request carries `mip_opt_out=true`, which asks Deepgram to leave it out of its model improvement program. Deepgram [says](https://developers.deepgram.com/docs/the-deepgram-model-improvement-partnership-program) it keeps the data of such requests only as long as needed to handle them. Your use of Deepgram falls under your own agreement with Deepgram.
- Testing the key sends about a second of silence.

**Without a key, or when Deepgram cannot be reached,** the recording goes to the T3 server of the thread's computer, which turns it into text with its own speech model. This can start during the countdown before a message is sent, so cancelling then keeps the message out of the thread but not the recording from T3. Empty, very short or silent recordings are discarded on the phone.

If neither can write it down, the recording is attached to the thread as a WAV file and your agent transcribes it on that computer.

What you say in demo mode stays on your phone, even with a Deepgram key set.

## Reading replies aloud

This is off until you turn it on. When a reply is read, its text goes to your paired T3 server, which returns the audio. With a local voice model it stays on that machine. If you choose a cloud voice (Grok, OpenRouter or ElevenLabs), your T3 server sends the text to that provider with the key you saved in T3. The app never contacts the provider or sees the key.

If you also review voice messages before sending, you can have your own message read back the same way. The recording is turned into text at that moment, as described above, before you decide to send it, and the words go to the voice you chose. The spoken version the T3 voice makes of your message is kept in memory while you review it, so hearing it again does not make it again. It is never saved on the phone, and is dropped once you send or discard the message.

## Dashboard widget and glasses pop-ups

Only builds you make yourself with your own widget bridge have these. The Even Realities app on your phone polls your bridge directly for the widget and for pop-ups about once a minute, and delivers pop-ups to the glasses over Bluetooth. Pop-up text does not pass through Even's servers. Each widget request sends the widget key, your pop-up choices, daily budget and time zone, and an ID that Even assigns to your phone. Your bridge stores that ID with your choices and the IDs of the pop-ups it already showed, so it knows where a pop-up may go and does not repeat one. When a run finishes or fails, the bridge reads that thread's latest reply, for the summary. A pop-up carries the thread's name, and a short summary of its question or reply if you ask for one.

## Stored on your phone

- Each paired address, its session ID when available, and its access token (issued by your server, revocable there at any time with `t3 auth session revoke`).
- With T3 0.1.18 or newer, a key made for that pairing. Only its public half is sent to your server. The token is worth nothing without the key.
- Your Deepgram key, if you added one. It is sent only to Deepgram, and the app never shows it again except for its last four characters.
- Your settings, and which threads you have already seen.
- With reading aloud on, the replies read aloud, also those you stopped partway: their text, the server's address, the audio and its word timings, at most 5 replies and 50 MB, so hearing one again does not make it again. Each is removed an hour after it was kept, the next time the app opens or reads aloud; turning reading aloud off removes them all at once.

The app uses both Even Hub storage and the embedded browser’s local storage on your phone. Neither is a special vault for secrets, so anyone who can get into your unlocked phone or its app data may be able to use them.

Removing a computer deletes its tokens and keys from the phone. To end the access on the server too, run the commands shown after removal, or revoke **T3 Code for glasses** in T3 under **Settings → Sharing & access**. **Remove** on the Voice page deletes the Deepgram key from the phone. To cancel it, delete it at Deepgram.

## Contact

Questions or problems: open an [issue in this repository](https://github.com/Skytuhua/Even-T3/issues). Don't include keys, pairing links or private addresses. Report security problems [privately](SECURITY.md).
