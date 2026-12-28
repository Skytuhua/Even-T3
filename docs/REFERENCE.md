# T3 Remote reference

[Quick start](guide/Install-and-pair.md) · [Guide](guide/README.md) · [Contributing](../CONTRIBUTING.md) · [Credits](../NOTICE)

## On the glasses

What each gesture does, screen by screen, is in [Glasses controls](guide/Glasses-controls.md). This part has the details.

Every screen has the same three parts: a heading, a box with what you act on and what comes next under it, and a bottom line that says what you can do. The heading counts the threads that need you and the ones at work. It is drawn in Barlow and sent as a picture, because the glasses have one built-in font that apps cannot change. Turn that off with **Drawn headings** (under **Display** on the phone) if headings arrive late; they are then plain text.

The glasses have pages. Tap, then hold, to open the menu and switch. A double tap goes back to the page they open on. Choose which pages to show, and which one to open on, on the phone.

- **Threads**: the page the glasses open on. See List below.
- **Dashboard**: a stack of cards, one at a time; swipe to move through them. **Needs you** comes first while something is waiting, then **All machines** (with more than one), then a card per machine: its threads, CPU and memory, its own accounts' limits and next scheduled run. Tap a machine to see only its threads and start new ones there. The heading has today's spend.
- **Usage**: every provider's limits, pooled across all its accounts. With a usage-limit source (a proxy holding several Claude and Codex subscriptions) it shows, per provider, how many accounts are free, which account frees up first, and what is left in each window (session, weekly, per model) as a meter. Tap a provider to list its accounts with each window's use and time to reset: free ones first, then blocked ones by when they come back. Tap an account that has a reset credit, then tap again, to spend it. The last item is spend and tokens for today and the last 7 days, and the most expensive models. An account reported by several machines is counted once. Machines signed in to the same provider with different accounts stay separate, named by machine, and each machine's dashboard card shows its own limits. A limit alert says which machine it is about.
- **Scheduled tasks**: your T3 scheduled tasks and when each runs next; tap, then tap again, to run one now; **Pause or resume** is in the menu.
- **Your own pages**: a page is a thread whose latest reply is the page. Say what you want ("my open PRs and CI") with **New page by voice** in the menu, or on the phone, and a thread builds it and keeps it current: on a timer, when something happens (a webhook it sets up), or only when you ask (**Update this page** in the menu). Hold to talk on the page to change it. If the reply includes a small inline `<svg>` (light strokes on a transparent background), the glasses draw it as a picture beside the text.
- **Alerts**: a short message in the bottom line for a few seconds when a thread needs you, finishes or fails, when a page of yours is rewritten, or when a usage limit passes the percentage you set. Accounts behind a proxy are judged together; an account signed in on a machine by itself. While it shows, the menu has an item to open the thread (or the Usage page). The heading shows today's spend once it reaches your daily budget. All of it is optional.
- **Answer from the dashboard**: the **Needs you** card says what each thread is waiting on. If there are several, tap, then swipe to one. Tap an approval, then tap again, to allow it. One that is too long for the card opens instead, so that you never allow what you have not seen. Allow and Deny are in the menu after you choose a thread, or after the first tap when only one is waiting. If the request is answered somewhere else first, nothing is sent. A question opens its thread.
- **Threads waiting on you**: in a thread, the heading still counts every thread that needs you, and the menu opens the first of the others, ready to answer. After you answer one and go back, the next is in the box. With **Open on what needs me** on (under **Alerts** on the phone; off by default), the app goes straight to that question when it opens, or when you come back after 30 seconds away. For a moment after it does, taps are ignored, so a tap meant for something else cannot answer.
- **Thread actions**: with a thread in the box, the menu settles it, snoozes it until 8 a.m. tomorrow, or pins or unpins it. In the open thread you can also stop a running turn. The menu offers Undo settle for six seconds. Changes apply to T3 on all devices.
- **Menu order**: under **Display** on the phone, move the items of each menu up or down (thread list, open thread, dashboard, Usage, Scheduled tasks, your pages). **Last pick first**, off by default, puts the item you picked last on that kind of screen at the top until the app closes; Stop is never moved up. While the page stays the same, the glasses open the menu where you left it, so the item moves up only when the page is next redrawn. An alert, Allow and Deny, Undo settle, and a recording or send in progress always stay above the rest.
- **Quick replies**: in a thread, the menu has canned replies ("Continue", "Ship it", …) that you set on the phone; one pick sends it.
- **Suggested reply**: with **Suggest next prompt** on in T3 (**Settings → Labs**), T3 predicts your next message when a Claude or Codex thread finishes. It shows in the bottom line of the thread and first among the quick replies as **Send: …**. Suggestions too long for that line are left out, and nothing is sent if it changed while the menu was open. Needs permission to send. Reopen the app after changing the setting.
- **Repeated swipes**: a second report of a swipe the same way within 220 ms counts as the same swipe, except when a thread scrolls by lines. **Help → Swipe check** on the phone lists the latest reports.

- **List**: the thread that needs you most is in the box, with what it asks or what it last said (choose what the box shows with **On the highlighted thread**, under **Display** on the phone). Under it are the threads that come next, each with how it stands: `needs you`, `working 3m`, `new reply 2m`, `done 2h`, `failed 5h`. Threads that need you come first, then the ones at work, then pinned ones, then the rest, the newest first. Settled and snoozed threads are left out. Subagents, side chats and workflow steps are left out too, as in T3, until one needs you: then it has a row of its own next to its thread, named `Subagent: …` or `Side chat: …`, and counts as needing you. A subagent's question is left to its thread while that is at work, because T3 lets the thread answer it. A sign-in between T3 and the agent does not count. A thread that waits for its own work is shown as working. **New thread** is above the first one: one swipe up. Until you swipe, a thread that starts to need you goes into the box by itself; after that, the box stays on what you chose, and a tap acts on what you saw, even if the list moved a moment before.
- **Groups**: threads you grouped in T3 share one row with the group's name, and how many of them need you, or how many there are. Tap it to open the group in place; tap it again, or double tap inside it, to close it. When agents started threads in the group, the one you started comes first in it, marked `coordinator`, and a hold on the group talks to it. Pinned threads stay on their own, and a group with one thread left shows as that thread. Turn this off with **Show T3 groups** (under **Display** on the phone). With **Group by project** on, threads that need you come first, then pinned threads, then the rest under a heading for each project; the phone's list follows it too.
- **New thread**: hold on **New thread** in the list to start one where you last did, or tap it to choose. There, swipe to change what is in the box and tap for the next thing: the machine if you have several, the project ("No project" included), and the model if you starred any on a machine's card under **Machines** on the phone. Or start with the project's name: "In storefront, add dark mode" goes to storefront.
- **Thread**: the latest messages, newest at the bottom, your own dimmer than the replies. The bottom line says what the agent is doing (`Working 3 min · Running pnpm test`), or how the thread stands. Markdown is shown as plain text, code stays as it was written, and a sign the glasses' font lacks is swapped for one that means the same (✅ shows as √) or left out.
- **Scrolling** follows new output. Swipe up to read back; it stops following and the bottom line shows `▼ 3 new · tap: latest`. Tap, or swipe back to the bottom, to resume. To move faster, set **Each swipe scrolls** to **A whole screen** on the phone (under **Display**): each swipe then turns a page, in threads and in your own pages.
- **Pictures**: a thread's screenshots, attachments and picture files. Tap to see them, the newest first; swipe for the others, tap to zoom, double tap to go back. **Swap light and dark** in the menu turns a glaring white page dark, or back. T3 finds the files, so a computer paired without **Show image files** shows only attachments.
- **Questions and approvals**: a tap on a thread that needs you opens its question, one at a time. Swipe to an answer and tap it (or tick several, then **Done**), or hold to say it. When the question or its answers do not fit, **Read all of it** is the last choice. A question that offers no answers is answered by voice. Approvals (run a command, change files) work the same way with the agent's own options; a hold there talks to the thread instead. The menu opens with a tap and then a hold, and the glasses send that tap to the app. So an answer goes out only when no hold has followed the tap for 0.7 seconds; if one does, the choice is taken back. The same holds for the second tap that allows an approval on the dashboard, runs a task or spends a reset credit. An option T3 has a warning about shows the warning while it is in the box, and the dashboard opens such a request instead of allowing it. The menu here is the thread list's, with **Record hands-free**. A spoken answer has the same wait before it goes as a message. If the question is answered on another device while you speak, the recording waits: tap to send it to the thread as a message, double tap to discard it.
- **Messages from other agents** show as a single line: `From sending thread: message`.
- **Voice**: hold, speak, let go to send: in a thread, on a thread in the list, on **New thread**, on a question, on the dashboard or on a page of yours. With a Deepgram key your words appear while you speak; see [Voice](guide/Voice.md). The message steers the running turn if there is one. Empty, too-short or silent recordings are never sent. A recording stops and sends at the **Longest message** set on the phone (3 minutes by default, 1 to 10). After you release there is a short wait (3 seconds by default, set on the phone, or none): the bottom line counts down, a swipe sends straight away, and tap, then hold cancels it (so does **Cancel voice send** in the menu). A tap stops the countdown, so the message waits until you swipe to send or hold to cancel; with neither for a minute it is discarded. A queued message keeps its original destination: a reply goes to the thread you recorded it in, and a new thread or page starts on the machine and project chosen when you recorded it, even if you open another thread or change those settings while it waits. Before that, while a recording is being made, paused or in review, you stay on its thread or page: other pages, threads and **New page by voice** leave the menu, and the glasses say **Send or discard the recording first.** If its page was removed or its machine unpaired by then, the message is discarded; if its thread was deleted, the send fails and says so. Tap, then hold, opens the glasses menu: **Record hands-free** keeps recording after you let go (tap sends, double tap pauses). A double tap mid-recording (for example to dismiss a notification) pauses it: hold to continue, tap to send, swipe to discard. A message that can't be sent stays, with the reason: swipe to try again, hold to discard. It goes out with the same ID, so T3 never shows it twice. With **Review before sending** on (under **Voice** on the phone; off by default), letting go, a tap hands-free, or reaching the longest message stops the recording for review: tap to send, double tap to discard, hold to add more, and swipes still scroll the thread instead of discarding. With **Read replies aloud** on as well, a swipe reads it back instead: the voice says what your T3 server heard, and those words are what is sent. Without speech to text you hear the recording itself. A double tap stops the voice (yours, or a reply still being read), and the next one discards the recording and leaves the review. The review menu always has **Send recording** and **Discard recording**. A reading that breaks off part way says so.
- **Read aloud**: off until you turn on **Voice → Read replies aloud** on the phone. It needs T3 server 0.1.15 or later, with a voice set up in T3 (see [Read aloud](#read-aloud) under Setup). The T3 server makes the voice and the phone plays it, so it comes out of your Bluetooth headphones or the car; the glasses have no speaker. In a thread, tap then hold for **Read latest reply** or **Read from here** (from the top of the screen to the end of the thread); on your own pages, **Read this page**. The screen scrolls along and lights up the line being read, until you swipe. While it reads, a tap in a thread or on your own pages pauses or resumes, unless a question or approval waits: then it opens the answer. On the list it opens the thread as usual. A double tap stops. A question or approval waiting in the thread is read after the reply. When you talk, the reading pauses until your message is done. With **Auto-read** on, a reply is read when its thread finishes: the open thread's, or every pinned thread's, one after the other. Code blocks are skipped unless you ask for them.

## On the phone

The app's page in the Even Realities app holds everything the glasses don't. While a picture is open on the glasses, it shows it in colour. Its home screen lists your threads (tap one to open it on the glasses; a yellow star needs you; the pin beside it pins or unpins it), under a tile for each group of settings, and **Help** with the gestures and common problems:

| Pages | Display | Alerts | Voice | Machines |
|---|---|---|---|---|
| Turn pages on or off, pick the page to open on, make pages from a description, set how each updates | Density, scroll by lines or whole screens, the clock, drawn headings, what the box in the list shows, grouping, the order of the glasses menu, pictures, and whether per-model limits (like Fable) show on Usage | What to be alerted about, whether to open on what needs you, the limit warning level, the daily budget | Your Deepgram key and the language you speak, review before sending, time to cancel, longest message, read aloud (per machine), quick replies, voice instructions | Paired machines, pairing (several links at once), which machine new threads start on, connection test; tap a machine for its new-thread project, model and permissions, to turn it off (its threads, stats and alerts are hidden, it stays paired) or remove it |

<table>
  <tr><td width="25%"><b>Pages</b><br><img src="../assets/screenshots/phone-pages.png" width="100%" alt="Pages"></td><td width="25%"><b>Display</b><br><img src="../assets/screenshots/phone-display.png" width="100%" alt="Display"></td><td width="25%"><b>Alerts</b><br><img src="../assets/screenshots/phone-alerts.png" width="100%" alt="Alerts"></td><td width="25%"><b>Voice</b><br><img src="../assets/screenshots/phone-voice.png" width="100%" alt="Voice"></td></tr>
</table>

**Try it without a server:** tap on the glasses' first screen, or "Try the demo" on the phone.

## Setup

The [install guide](guide/Install-and-pair.md) has the short version, step by step.

1. Give each computer an HTTPS address your phone can reach. Live updates need a secure WebSocket, so a `100.x` or home network address does not work. Either kind will do:

   **Tailscale**, with [Tailscale](https://tailscale.com) on the phone and the computer. In T3, turn on **Settings → Sharing & access → Tailscale HTTPS**, or in a terminal:
   ```sh
   t3 serve --tailscale-serve     # or, for a running server: t3 pair --tailscale
   ```
   The address looks like `https://<machine>.<tailnet>.ts.net`.

   **T3 Connect.** In T3, open **Settings → Sharing & access**, sign in and turn on **T3 Connect**, or run `t3 up --connect`. The computer gets a public address that ends in `.t3coderelay.com`. `t3 connect status` checks that others can reach it. Treat the address as public: keep codes short-lived (the default is 5 minutes) and revoke sessions you no longer use. T3 removes the tunnel of a computer that is offline and makes it again when the computer returns.
2. Make a pairing link on each computer. In T3, open **Settings → Sharing & access** and choose **Create link** for that address. In a terminal, `t3 pair` prints a link and `t3 auth pairing create` prints a code. Each works once, for 5 minutes.
3. Open this app in the Even Realities app, paste the links, all at once if you like, and tap **Connect**. The computers are paired one after another, each with its own result. The link of one that fails stays in the box.

The app reads links to the computer itself, links through T3's own site and links for the T3 app. To type an address and a code, choose **Use an address and a code instead**. The form shows the command to run, which changes with the permissions you pick. The default is:

```sh
t3 auth pairing create --scope orchestration:read --scope orchestration:operate --scope filesystem:read --scope relay:read
```

The link that `t3 serve` prints as it starts is for a browser. It lasts an hour and cannot be renewed, so on a T3 that renews pairings the app turns it down and says so.

### Pairing permissions

| Setting on the phone | At first | Scope | What it allows |
|---|---|---|---|
| Always | on | `orchestration:read` | Reading threads |
| **Read only** off | on | `orchestration:operate` | Starting, steering and stopping threads, answers and approvals |
| **Show image files** | on | `filesystem:read` | Opening picture files that replies and tools point at. T3 has nothing narrower, so it covers every file T3 can read there. The app only opens pictures. Attached pictures and pictures a tool returned don't need it. |
| Always | on | `relay:read` | Looking up the computer's own T3 Connect address |
| **Usage and diagnostics** | off | `diagnostics:read` | Spend and token use |
| **Manage providers** | off | `providers:manage` | Spending reset credits |
| **Find my other computers** (**Linked machines** in the code form) | off | `access:read`, `access:write` | See [Linked machines](#linked-machines) |

T3 grants only what the link or code includes, so a code made with fewer scopes still pairs, with less. A session keeps its permissions until you pair again or revoke it.

New threads started from the glasses use **Auto**. To change that, tap the machine under **Machines** and choose **Permissions**. Existing threads keep their settings.

### How long a pairing lasts

T3 0.1.11 and later can renew a pairing. The app then makes a key for it on the phone (DPoP, ES256) and T3 ties the pairing to that key. Each access token lasts an hour. The app renews it when it is due, and every renewal gives the pairing another 30 days. So it lasts as long as the glasses are used at least every 30 days.

The app also checks all pairings when it starts and once an hour, and renews any that was last renewed more than a day ago. This includes second addresses that are not in use and computers turned off under **Machines**.

With an older T3, the pairing is a plain token that ends after 30 days. The same happens when T3 rejects the phone's signature while pairing, for example because the phone's clock is wrong. Pair again after updating T3 or setting the clock.

When T3 says that a pairing is over, the app removes that computer and asks you to pair it again.

### Automatic switching

A computer can be paired at both its Tailscale and its T3 Connect address. In **Machines**, choose **Add T3 Connect for** the computer when the app offers it, or **Add a computer or another address** and paste a link for the second address. Use the same permissions for both. Each address keeps its own session. When the environment IDs match, the two appear as one machine. Pairing another address of the same kind replaces that route.

The app follows [T3’s route order](https://github.com/pingdotgg/t3code/blob/main/packages/client-runtime/src/connection/routes.ts) for the two HTTPS networks its whitelist allows. It prefers Tailscale, checks the T3 Connect address if Tailscale is unreachable and periodically checks for Tailscale recovery. Switching restarts subscriptions without replaying sends. Removing the machine forgets both sessions.

T3 accepts account sign-in only from its own apps, so the app cannot sign in to your T3 account or list its computers. Whether the Even app allows both kinds of address still has to be checked on real glasses ([checklist](guide/Hardware-checklist.md)).

### Linked machines

Machines you linked to each other in T3 (**Settings → Environments → Linked environments**, or `t3 environment link`) can be paired from the one they are linked to, without a link made on each. Turn on **Find my other computers** when you pair the main machine, with a link or code that includes `access:read` and `access:write`. In the form for an address and a code, the switch is called **Linked machines** and the command shown includes them. T3 asks for `access:write` before it makes a pairing code for a linked machine, and for `access:read` to list each link's access and status. They also let the phone manage that machine's pairings and sessions, so the option is off by default.

Each time the main machine connects, **Machines** shows **N linked machines found**, leaving out machines already paired, with each link's access and whether it answers (for example *Full access · Online*). A pairing made without that permission still lists the linked machines by name, and says to pair again to add them.

**Add** asks the main machine for a one-time code for that machine and pairs it at its own address, with the same access as the main machine. When the linked machine has both a Tailscale and a T3 Connect address, a second code pairs the other one too. The result is the same as [Automatic switching](#automatic-switching): one machine with two routes, Tailscale first. With only one allowed address, only that one is paired. If the second address fails, the first stays paired and a notice says why; add the second under **Add a computer or another address**. **Add all** adds every machine that can be added.

A machine added this way doesn't get `access:read` or `access:write`, so it can't add the machines linked to it in turn. Pair it by hand with **Find my other computers** on to do that.

A linked machine can't be added when:

- the main machine was paired without **Find my other computers**;
- the link has less than full access in T3, which is what `t3 environment link` gives unless you ask for more (link it again with `--access full-access`);
- the link expired (link it again in T3);
- the linked machine runs a T3 too old to make codes for linked clients, or refuses;
- the main machine can't reach it now. A link shown as *Offline* can still be tried, for example after the machine wakes;
- it has no `.ts.net` or `.t3coderelay.com` address, the only two kinds the app's whitelist allows.

Pairing by hand works as before.

### Removing a machine

Tap the machine, then **Remove**, to close connections and forget both local tokens. T3 [prevents a session from revoking itself](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/auth/EnvironmentAuth.ts). Run the displayed commands on the host to finish revocation: **Copy** copies them, and the note stays until you tap **Close**. For older pairings without a saved session ID, use `t3 auth session list` to identify the “T3 Remote” sessions, then `t3 auth session revoke <session-id>` for each. Turning a machine off keeps it paired.

### Voice

The [voice guide](guide/Voice.md) shows how to set this up. The words in a recording come from the first of these that works:

1. **Deepgram, live.** With a key under **Voice → See your words as you speak**, sound goes to Deepgram's Nova-3 model over a WebSocket while you speak, and the words come back as you say them. What you say before the connection opens is kept and sent first. A pause ends one connection and continuing opens another.
2. **Deepgram, the whole recording**, when a part of it was missed.
3. **Your T3 server**, with the speech model installed in T3 under **Settings → Voice** (the same one T3's dictation button uses, for example Parakeet). Turn this off with **Transcribe on my T3 machine**.
4. **The agent.** The recording is attached to the message as a WAV, and the agent transcribes it, for example with [whisper.cpp](https://github.com/ggml-org/whisper.cpp) and a model in `~/.cache/whisper-models`. You can edit the instructions sent with it under **Voice → Sent with a voice recording**.

Without a key, or with **Show words while I speak** off, it starts at step 3. No Even AI is involved.

**The key.** Make one in the Deepgram Console under **Settings → API Keys**. **Save and test** sends half a second of silence before it keeps the key, then tries a live connection. Saving a key turns on **Review before sending**. When Deepgram refuses the key or the account is out of credit, the app says so and leaves Deepgram out until you tap **Test**, save another key or restart the app.

**What a request holds.** The recording, the language chosen under **I speak**, and up to 40 names: the project names on that machine, words that look like names in the thread titles there, and a few common ones such as GitHub. Each request carries `mip_opt_out=true`, which leaves it out of Deepgram's model improvement program, and `redact_usage=true`, which keeps the names out of its request log.

**Cost.** Deepgram bills your own account. In December 2026, live Nova-3 was on offer at about $0.0048 a minute for one language (about $0.0077 without the offer), plus $0.0013 for the names, and new accounts got $200 of credit. See [current prices](https://deepgram.com/pricing).

A note on how many lines of reply fit the screen (fewer when comfortable, more when compact) is added to every voice message. Edit it, or empty it, under **Voice → Added to voice messages** (`{lines}` and `{chars}` are filled in). The glasses hide it in the chat.

### Read aloud

Reading replies aloud needs **T3 server 0.1.15 or later**. Older servers have no speech API, so it does not work there. The app makes no audio itself: T3 makes the voice and the phone plays it.

1. In T3, open **Settings → Voice**. Download a local voice model, or add an API key for a cloud voice (Grok TTS, OpenRouter or ElevenLabs).
2. On the phone, turn on **Voice → Read replies aloud**. With several machines paired, pick one under **Settings for**: everything under Read aloud (on or off, the voice, speed, skip code and auto-read) is that machine’s own, and a thread is read with the settings of the machine it is on. A machine you have not set up yet uses the settings you made before you had more than one. Pick **Voice from**, the model, the voice and the speed, then tap **Test the voice**.

With **Local model**, the default, the text never leaves your T3 machine. With a cloud voice, T3 sends the text to that provider with the key saved in T3; the phone never sees the key. If the chosen model is not available, T3's default model is used, or else the first one installed.

The phone receives the voice as one MP3 stream and starts playing before it has all arrived. Word timings from T3 let the glasses light up the line being read. The last 5 replies (at most 50 MB) are kept on the phone for an hour, so hearing one again needs no new voice; see [Privacy](../PRIVACY.md).

## Dashboard widget (optional)

A T3 Code widget for the glasses Dashboard.

- **Card:** how many threads need you and how many are running, the most urgent thread (the newest one waiting on you, else the newest one running, else your top pinned one) with what it waits on, today's spend, and how much of each provider's limit is left.
- **Expanded:** the waiting, running and pinned threads, one per line, then the limits.

The Even Realities app fetches widget data itself, about once a minute while it runs, and it cannot send a T3 token. So the widget reads from a small **bridge** that you run next to T3 (`src/bridge/server.ts`). The bridge holds a read-only T3 token, reads your machines every 30 seconds, and answers the widget's request when it carries your widget key. The glasses app works the same without it.

You need: Node 22 or later on the machine that runs the bridge, an HTTPS address for the bridge that your phone can reach (Tailscale is the easy route), Even Realities app 2.5.0 or later, and evenhub CLI 0.3.1 or later to pack.

### 1. Build the bridge

```sh
# in your copy of this repository
npm ci
npm run bridge:build          # writes build/bridge/server.js (one file, no node_modules needed to run it)
```

### 2. Configure it

```sh
mkdir -p ~/.config
cp tools/bridge/bridge.env.example ~/.config/t3-remote-bridge.env
chmod 600 ~/.config/t3-remote-bridge.env
```

Fill in `~/.config/t3-remote-bridge.env`:

- `WIDGET_KEY`: a random secret of 16 characters or more, for example from `openssl rand -hex 24`.
- `BRIDGE_PATH`: a second secret, the path the bridge answers under, for example `/` followed by `openssl rand -hex 16`. Glasses pop-ups (step 7) carry no `WIDGET_KEY`, so without it anyone who can reach the bridge and knows your phone's Even ID can read them. The bridge warns when it starts without one. The steps below write it as `/<path>`.
- `T3_TOKEN`: a read-only token, made on the T3 machine:
  ```sh
  t3 auth session issue --scope orchestration:read --scope diagnostics:read --ttl 365d --label "G2 widget bridge" --token-only
  ```
  `diagnostics:read` adds today's spend; leave it out and the spend line is left out. The token cannot send messages or change anything.
- `T3_ORIGIN`: where T3 listens, as seen from the bridge (`http://127.0.0.1:3773` when they share a machine).
- For several machines, set `T3_MACHINES` to a JSON list instead (see the example file); their threads are merged.

### 3. Run it

To try it in the foreground:

```sh
set -a; . ~/.config/t3-remote-bridge.env; set +a; npm run bridge
curl "http://127.0.0.1:8790$BRIDGE_PATH/widget?key=$WIDGET_KEY"     # the widget's text, as JSON
```

To keep it running on Linux, install the systemd user service (the steps are at the top of `tools/bridge/t3-remote-bridge.service`):

```sh
mkdir -p ~/.local/share/t3-remote-bridge ~/.config/systemd/user
cp build/bridge/server.js ~/.local/share/t3-remote-bridge/
cp tools/bridge/t3-remote-bridge.service ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now t3-remote-bridge
loginctl enable-linger "$USER"     # keep it running while you are logged out
```

After you pull a new version, run `npm run bridge:build`, copy `server.js` again, then `systemctl --user restart t3-remote-bridge`. On macOS, use a launchd agent or any process manager that loads the same settings.

### 4. Give it an HTTPS address

The bridge listens on `127.0.0.1:8790` only. Put HTTPS in front of it, for example with Tailscale:

```sh
sudo tailscale serve --bg --https=8444 http://127.0.0.1:8790
curl https://<machine>.<tailnet>.ts.net:8444/<path>/health      # {"ok":true}
```

Any HTTPS reverse proxy works the same. Keep it private to your tailnet or VPN where you can: the key protects the data, but the bridge has no rate limit.

### 5. Build the app with the widget

The widget's address is fixed when the app is built, so each person builds their own copy. Add your bridge to `.env.personal.local` (git-ignored), next to `VITE_T3_CANDIDATES`:

```sh
VITE_WIDGET_ENDPOINT=https://<machine>.<tailnet>.ts.net:8444/<path>/widget
```

Then either:

- **Preview:** run `npm run dev`. In the Even app, open **Developer hub → Widget preview** and scan a QR code of `http://<your computer's LAN or Tailscale IP>:5173`.
- **Install:** run `npm run pack:personal`. It builds and packs `t3-remote.ehpk`, and it adds the bridge's origin to the network whitelist.

Without `VITE_WIDGET_ENDPOINT`, builds have no widget, as before.

### 6. Turn it on

1. On the phone, open **Display** in the app and paste the same `WIDGET_KEY` under **Dashboard widget**.
2. Add the T3 Code widget to the glasses Dashboard in the Even app. Turn on **Expand widget** for the larger view.

Until the key is set, the widget says "Set the widget key on the phone". If it shows "T3 offline", the bridge cannot reach T3: run `curl "https://…:8444/<path>/health?key=$WIDGET_KEY"` to see each machine, and `journalctl --user -u t3-remote-bridge` for errors.

### 7. Glasses pop-ups

The bridge can also send pop-ups that show while the app is closed: a thread asks something, a pinned thread finishes, a thread fails, a limit passes or today's spend passes your budget. The Even app asks the bridge for them about once a minute, and holds them while an Even Hub app is open on the glasses.

1. Finish the widget setup above. A phone gets pop-ups only after it has loaded the widget with the right key.
2. In the Even app, turn on glasses notifications for T3 Code (this app).
3. On the phone, open **Alerts → Glasses pop-ups** to choose what to hear about, quiet hours, and whether to show a short summary or only the thread's name.
4. Send a test: `curl "https://…:8444/notify-test?key=$WIDGET_KEY"`. Add `&all=1` for one of each kind, or `&delay=30` to wait 30 seconds.

If you proxy only `/widget`, also proxy `/notify`. Unlike `/widget`, `/notify` does not carry `WIDGET_KEY`: the Even app sends only your phone's Even ID, so anyone who can reach the bridge and knows that ID can read its waiting pop-ups and mark them as seen. Keep the bridge private to your tailnet or VPN, and set `BRIDGE_PATH` as in step 2, with `VITE_WIDGET_ENDPOINT=https://…:8444/<path>/widget`, so every route (including `/notify`) requires that secret path prefix. The bridge remembers the phones, their choices and the pop-ups each one already showed in `~/.local/state/t3-remote-bridge/notify.json` (set `NOTIFY_STATE` to move it).

## Develop

```sh
npm ci
npm run dev            # http://localhost:5173
npm run simulate       # Even Hub simulator (separate terminal)
npm test
npm run pack           # t3-remote.ehpk with the public manifest
```

Open the simulator at `http://localhost:5173/#demo` for sample data, or `#server=<https origin>&token=<pairing code>` to pair in one step. Those hashes are read only by `npm run dev`. A packed build ignores them.

**Your own machines.** Even Hub restricts network access to the whitelist in `app.json`. The public manifest allows HTTPS and secure WebSockets on `*.ts.net`, `*.t3coderelay.com` and `api.deepgram.com`. To add your own addresses, and have the phone page offer them as "found nearby", list them in `.env.personal.local` (git-ignored):

```sh
VITE_T3_CANDIDATES=https://my-mac.my-tailnet.ts.net,https://my-server.my-tailnet.ts.net
```

and build with `npm run pack:personal`.

### Layout

```
src/
  main.ts              boot: SDK bridge, storage, phone page, glasses
  fleet.ts             every paired machine, merged pinned list, settings
  t3/                  T3 Code client: pairing and its keys, HTTP, WebSocket RPC + streams, voice send, demo machine
  images/              finds the pictures in a thread, turns them into 16 shades in four tiles, zoom
  voice/               Deepgram: live words, whole recordings, the key, names to listen for
  glasses/             glasses UI: screens, measured font metrics, scrolling, controller
  phone/               phone page (React + even-toolkit)
  audio/               push-to-talk recorder (pause/resume), WAV encoding, playing replies read aloud
  bridge/              the optional widget bridge, which runs next to T3
test/live/             tests against a real T3 server (npm run live:install, then npm run test:live)
tools/calibrate.html   measures the firmware font's glyph widths in the simulator
```

### How it talks to T3

- `POST /oauth/token` exchanges the one-time pairing code for a session, and renews it. On a T3 that can renew, every request carries a DPoP proof signed with the pairing's key; otherwise a bearer token. `POST /api/auth/websocket-ticket` gives a one-time ticket to open a WebSocket with.
- `orchestration.subscribeShell` (thread list) and `orchestration.subscribeThread` (messages and activity) stream over WebSocket; it falls back to polling if sockets are blocked. A stream that stays silent for 20 seconds after a `Ping` is opened again, and picks up where it was; after a long gap T3 sends the whole thread in one `snapshot` instead of every missed event.
- Dashboard, usage and tasks: `server.refreshProviders` (a machine's own provider limits), the `subscribeServerConfig` stream with `usageLimitSources` (accounts behind a limit source such as a proxy), `server.getUsageSummary` (spend and tokens), `server.getHostResources`, `scheduledTasks.subscribe` (its first item, then the app hangs up) / `runNow` / `setEnabled`, and `provider.consumeResetCredit` to reset a limit (for a source account, with the account and credit ids).
- Read aloud (T3 0.1.15 or later): `GET /api/voice/synthesis/<provider>/models` lists the voices, `POST /api/voice/synthesis/<provider>/stream` starts a voice and returns a token, the MP3 comes from `/api/voice/synthesis/audio?token=…`, and `POST /api/voice/synthesis/timings` gives the word timings.
- Pictures: `assets.createUrl` gives a short-lived address on the paired computer, and the phone loads the picture from there. `orchestration.getTurnItem` counts the pictures a tool returned.
- Voice uses Deepgram's `/v1/listen` with a key, else `/api/voice/transcribe` when enabled. For audio fallback, use `attachments.createUploadUrl`, upload the WAV, then `message.dispatch` with `deliveryIntent: steer`, or `orchestration.launchThread` for new threads.

## Privacy

See [PRIVACY.md](../PRIVACY.md). In short: the app talks only to the T3 servers you pair and, if you add a key, to Deepgram for your voice messages. Without a key, audio goes only to your own machine. It has no server or analytics of its own.

## License

MIT. Not affiliated with Even Realities or T3 Tools. "T3 Code" is the name of their product; this is an independent client for it.
