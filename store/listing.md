# Even Hub store listing: T3 Remote

**Name** (matches `app.json` and the portal exactly): T3 Remote

**Tagline:** Unofficial T3 Code client: follow and answer

**Category:** Productivity

**Tags (max 5):** coding, agents, developer, voice, T3 Code

**Cover image (576×288):** `store/cover.png`, greyscale: the store rejects colour here

**Screenshots (576×288, from the simulator, transparent background):**
1. `1-list.png`: every thread in one list, with what needs you and what is working first
2. `2-live-thread.png`: a thread at work, with what the agent is doing in plain words
3. `3-picture.png`: a picture from a thread, full screen
4. `4-voice.png`: a voice message written down while it is spoken
5. `5-question.png`: a question from an agent, with its answers
6. `6-multi-select.png`: a question with more than one answer
7. `7-answered.png`: the answer in the thread, and the agent going on
8. `8-dashboard.png`: the dashboard, with a card for what needs you and one for each computer
9. `9-usage.png`: usage limits across your accounts
10. `10-thread-page.png`: a page an agent wrote and keeps up to date
11. `11-usage-accounts.png`: each account's limits and when it is free again
12. `12-tasks.png`: scheduled tasks
13. `13-thread-actions.png`: settle, snooze or pin a thread
14. `14-table.png`: a reply with a table
15. `15-new-thread.png`: choosing a project for a new thread
16. `16-suggested-reply.png`: the next message T3 suggests, ready to send

**Icon (24×24, monochrome):** `store/icon.png`

## About (≤ 2000 characters)

Unofficial client for T3 Code, the open source app for running coding agents. It is not made or endorsed by T3 Tools.

See what your agents are doing on all your computers, and answer them from your glasses. The app connects your phone straight to your own computers. There is no server in between.

- All your computers in one list, with what needs you first, then what is working
- What each agent is doing, in plain words, and its replies as they are written
- Pictures from your threads: screenshots an agent took, images you attached and picture files it points at. Zoom in on the glasses, or see them in colour on the phone
- Answer questions, and allow or deny commands
- Talk to a thread, or start a new one. With your own Deepgram key your words appear while you speak. Without one, T3 on your computer writes them down after you stop
- A dashboard, usage limits, scheduled tasks and pages your agents write for you
- Short alerts when a thread needs you, finishes or fails. All optional
- Replies read aloud through your headphones. Optional

You need T3 Code on a computer that your phone can reach through T3 Connect or Tailscale. In T3, open Settings, then Sharing & access, and create a link for each computer. Paste the links into the app, several at once if you like.

Deepgram is optional and is a separate service with its own account and prices.

No computer at hand? Choose Try the demo on the phone. It has sample threads.

This app has no accounts, analytics or tracking of its own.

Built on Thread Lens by Aaron Storrer and contributors, which grew from T3 Code G2 by Raj Sharma. Both are open source (MIT). They did not make this app. Neither did Even Realities or Deepgram.

## Privacy

**Policy:** https://github.com/Skytuhua/Even-T3/blob/main/PRIVACY.md

**Source code:** https://github.com/Skytuhua/Even-T3

**Access permissions:** Microphone (voice messages), network (your paired T3 servers, and Deepgram with your own key)

**Data collection:** AI technology used. Messages go to your own T3 Code server, where your AI coding agent handles them. Voice recordings go to Deepgram if you add your own Deepgram key, and otherwise to your own T3 server. With Read aloud on, reply text is sent to that server to make the voice. The developer of this app receives nothing.

**Connections:** Traffic to a paired T3 Connect address passes through T3's tunnel.

### Permissions explained

| Permission | Why |
| --- | --- |
| Network: `*.ts.net` (https and wss) | People run T3 Code on their own computers, so each has its own Tailscale address. The app contacts only the ones the user pairs, or adds from a paired computer. |
| Network: `*.t3coderelay.com` (https and wss) | The same for T3 Connect, T3's own way to reach a computer from anywhere. |
| Network: `api.deepgram.com` (https and wss) | Turns voice into text while the user speaks. Contacted only after the user enters their own Deepgram key. |
| Glasses microphone | Records a voice message, only after the user starts one. |

wss is needed because threads and speech arrive live.

## Release notes (1.1.0)

Follow your T3 Code agents on all your computers, answer them and talk to them from your glasses. New name: T3 Remote.
New: subagents that need you show up, a message that can't be sent is kept to try again, and spoken answers can be cancelled.
Better: replies show signs and code as written, and connections recover by themselves.

## Reviewer notes

No account or server is needed to review. On the phone page, choose **Try the demo**. It has sample threads: one working live, one waiting for approval, one asking two questions, one with pictures and one with a suggested reply. The demo makes no network requests, and works without a Deepgram key.

- Controls: swipe to bring a thread into the box, tap to open it, hold to talk to it, double tap to go back. Tap, then hold, opens the menu. A double tap at the top of the thread list leaves the app. The bottom line says what works on each screen.
- To see an approval: tap when the app opens. The thread that waits for one is already in the box. Choose Allow or Deny. Nothing runs in the demo.
- Voice in the demo: a recorded message gets a sample answer that says it stayed on the device. Words that appear while you speak need a paired computer and a Deepgram key, which every new Deepgram account can make.
- Network: each person's computers have their own addresses, which is why the whitelist has a wildcard for Tailscale (ts.net) and one for T3 Connect (t3coderelay.com). The app contacts only paired computers. We run no server.
- Pairing asks T3 for permission to read files on the user's computer. T3 has no narrower permission for pictures. The app uses it only to open picture files, and it can be turned off before pairing.
- Read aloud is off by default and needs a paired T3 server to make the voice. In the demo it only shows a note.
- Pages outside the app: the phone page links to four, all on GitHub, and they open in the browser only when tapped. They are `github.com/Skytuhua/Even-T3/tree/main/docs/guide`, `github.com/Skytuhua/Even-T3/blob/main/PRIVACY.md`, `github.com/Skytuhua/Even-T3/issues` and `github.com/astorrer/threadlens`. The app itself never connects to GitHub.
- Keys: the user's pairings and their own optional Deepgram key are kept on their phone. Each is sent only to the service it is for. The developer receives neither.
- What changes something asks first: a command is allowed, a task run or a credit spent only by a choice and a tap that a hold takes back, and a voice message can be cancelled before it goes.
- The app is based on Thread Lens, which is also on Even Hub, under its MIT license. The icon and cover are its own drawings; the icon spells T3 in a pair of glasses and is not T3's logo. T3 Remote is unofficial, and says so on the store page, the cover and the first page of the phone. The license and credits are inside the package.
