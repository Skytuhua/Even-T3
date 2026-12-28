<picture><source media="(prefers-color-scheme: dark)" srcset="assets/icon-light.svg"><img src="assets/icon.svg" width="96" alt="A pair of glasses with a T in one lens and a 3 in the other"></picture>

# T3 Remote

**The unofficial [T3 Code](https://github.com/pingdotgg/t3code) client for Even Realities G2 glasses.** See what your coding agents are doing on all your computers, look at the pictures they make, and answer them by voice.

It is not made, endorsed or maintained by T3 Tools. It is built on the open source [Thread Lens](https://github.com/astorrer/threadlens), runs inside the Even Realities phone app and talks straight to your own computers. There is no server in between.

[Install it](docs/guide/Install-and-pair.md) · [Glasses controls](docs/guide/Glasses-controls.md) · [Voice](docs/guide/Voice.md) · [If something is wrong](docs/guide/Troubleshooting.md) · [Full reference](docs/REFERENCE.md) · [Privacy](PRIVACY.md)

<table>
  <tr><td width="50%"><b>What needs you and what is working, first</b><br><img src="assets/screenshots/list.png" width="100%" alt="Two threads that need an answer, then one that has worked for 3 minutes, then finished ones"></td><td width="50%"><b>What each one is doing, in plain words</b><br><img src="assets/screenshots/thread.png" width="100%" alt="An open thread with its latest messages and the line Working 3 min, Thinking"></td></tr>
  <tr><td width="50%"><b>Pictures and charts from the agent</b><br><img src="assets/screenshots/picture.png" width="100%" alt="A line chart from a thread, full screen on the glasses"></td><td width="50%"><b>Your words while you speak</b><br><img src="assets/screenshots/voice.png" width="100%" alt="A voice message being written down at the bottom of a thread while it is recorded"></td></tr>
  <tr><td width="50%"><b>Questions and approvals</b><br><img src="assets/screenshots/question.png" width="100%" alt="A question with three answers to choose from"></td><td width="50%"><b>Everything at a glance</b><br><img src="assets/screenshots/dashboard.png" width="100%" alt="Dashboard card listing two threads that need you"></td></tr>
</table>

*Captures from the Even Hub simulator with sample threads.*

## What it does

- **All your computers in one list.** Threads that need you come first, then the ones working, whichever computer they are on.
- **Plain words.** “Working 3 min · Running pnpm test” or “Needs you: Run a command? pnpm db:migrate”, not codes and timers.
- **Pictures.** Screenshots an agent takes, images you attached and picture files it mentions. Zoom in on the glasses, or see them in colour on the phone.
- **Voice.** Hold the touchpad and talk. With a [Deepgram](https://deepgram.com/pricing) key your words appear as you say them; new accounts get $200 of credit. Without one, your own T3 computer writes them down after you let go.
- **Control.** Start, steer and stop threads, answer questions, and allow or deny commands with a tap.
- **Also:** a dashboard, usage limits, scheduled tasks, pages your agents write for you, and replies read aloud. All of it is in the [reference](docs/REFERENCE.md).

## Set it up

1. **Put it on your glasses.** Download `t3-remote.ehpk` from the [releases](https://github.com/Skytuhua/Even-T3/releases) and upload it to your own Even Hub account as a private build, then install it from the Even Realities app. No store review is needed. [Step by step](docs/guide/Install-and-pair.md#1-put-the-app-on-your-phone)
2. **Connect your computers.** In T3 on each computer, open **Settings → Sharing & access** and choose **Create link**. Paste the links into the app, all at once if you like. [Step by step](docs/guide/Install-and-pair.md#2-connect-your-computers)
3. **Turn on live words** (optional). Paste a Deepgram key under **Voice** on the phone. [Step by step](docs/guide/Voice.md)

Want to look first? Choose **Try the demo** on the phone. It needs no computer and no account.

**Why links and not one sign-in?** T3 accepts account sign-in only from its own apps, so another app can’t offer it today. Each computer is linked once instead, and a link lasts as long as you use the glasses at least every 30 days. If your computers are linked to each other in T3, the app can [find the others](docs/REFERENCE.md#linked-machines) from one.

## On your phone

<table>
  <tr><td width="33%"><b>Connect several computers at once</b><br><img src="assets/screenshots/phone-pair.png" width="100%" alt="A form with two pairing links pasted and a Connect 2 computers button"></td><td width="33%"><b>The same list as on the glasses</b><br><img src="assets/screenshots/phone-threads.png" width="100%" alt="Threads that need you, then working threads, then pinned ones"></td><td width="33%"><b>Voice</b><br><img src="assets/screenshots/phone-voice.png" width="100%" alt="Voice settings with a place to paste a Deepgram key"></td></tr>
</table>

## Build it yourself

With Node 22 (22.13 or later) or Node 24+:

```sh
npm ci
npm run dev        # the phone page, at http://localhost:5173/#demo for sample threads
npm run simulate   # the glasses, in another terminal
npm run pack       # writes t3-remote.ehpk
```

`npm run check` runs every check a release needs. [How to contribute](CONTRIBUTING.md) · [Releases](docs/RELEASING.md) · [Design](docs/DESIGN.md) · [Even Realities' rules](docs/EVEN-HUB-RULES.md) · [Changelog](CHANGELOG.md)

## Credits

This app stands on the work of the people who made Thread Lens and T3 Code G2 before it. They did not make this app and are not responsible for it.

| Contributor | Work included here |
| --- | --- |
| [Raj Sharma · xrehpicx](https://github.com/xrehpicx/t3-g2) | Original T3 Code G2 app, T3 client, glasses interface and voice workflow |
| [Aaron Storrer · astorrer](https://github.com/astorrer) | [Safer pairing and approvals](https://github.com/xrehpicx/t3-g2/pull/3), [machine and project picker](https://github.com/xrehpicx/t3-g2/pull/4), route handling and integration |
| [Kelvin Jardin](https://github.com/KelvinJardin/t3-g2) | [Project picker idea](https://github.com/xrehpicx/t3-g2/pull/2), [transcription](https://github.com/xrehpicx/t3-g2/pull/6), [widget](https://github.com/xrehpicx/t3-g2/pull/7), [machine toggle](https://github.com/xrehpicx/t3-g2/pull/8), [page turns](https://github.com/xrehpicx/t3-g2/pull/9), [pinning](https://github.com/KelvinJardin/t3-g2/commit/b8c9182), [reading replies aloud](https://github.com/astorrer/threadlens/pull/24), [longer voice messages](https://github.com/astorrer/threadlens/pull/25), [naming the project by voice](https://github.com/astorrer/threadlens/pull/27), [thread groups](https://github.com/astorrer/threadlens/pull/31), [the waiting count](https://github.com/astorrer/threadlens/pull/28), [menu order](https://github.com/astorrer/threadlens/pull/33), [review before sending](https://github.com/astorrer/threadlens/pull/29), [hearing a message before it is sent](https://github.com/astorrer/threadlens/pull/30), [glasses pop-ups from the bridge](https://github.com/astorrer/threadlens/pull/26) and [threads that open and scroll again](https://github.com/astorrer/threadlens/pull/55) |
| [Seth Rose · TheSethRose](https://github.com/TheSethRose/t3-g2) | [Settle, undo, snooze and stop](https://github.com/TheSethRose/t3-g2/commit/d672e1a) and their tests |
| [h3cz](https://github.com/h3cz/t3-g2) | [Reliable voice cancellation, destination capture and controller tests](https://github.com/xrehpicx/t3-g2/pull/5) |
| [tootster](https://github.com/tootster/t3-g2) | [Markdown table formatting](https://github.com/tootster/t3-g2/commit/865ad20) adapted to the Thread Lens reader |
| [Nick Schirmer · GlanceCode](https://github.com/sousyllc/glancecode) | [Ignoring repeated swipe reports](https://github.com/sousyllc/glancecode/blob/main/app/src/input.ts), adapted under its MIT license |

The idea of offering T3’s suggested reply on the glasses comes from [t3ven-realities](https://github.com/willgosnold/t3ven-realities). None of its code is used here.

[MIT license](LICENSE) · [Notices](NOTICE). Not made or endorsed by T3 Tools, Even Realities, Deepgram or the Thread Lens authors.
