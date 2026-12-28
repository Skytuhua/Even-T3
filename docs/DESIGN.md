# How the app is designed, and why

For what each screen and gesture does, read [Glasses controls](guide/Glasses-controls.md) and the [reference](REFERENCE.md). This page gives the reasons.

```
 G2 glasses  <--Bluetooth-->  this app, inside the Even phone app
 display, mic, touch            |                      |
                                | Tailscale or         | your voice,
                                | T3 Connect           | only while recording
                                v                      v
                       T3 Code on each computer     Deepgram (optional)
```

There is no server of ours in the middle.

## Built on Thread Lens

[Thread Lens](https://github.com/astorrer/threadlens) (MIT) had already solved the hard parts: reconnecting, approvals and the limits of the G2 display. This app keeps its history, so fixes can move both ways, and adds pictures, live words with Deepgram, pairing several computers at once, and its own layout for the glasses. New features live in their own folders (`src/images`, `src/voice`).

## Pairing links instead of a T3 account

T3's sign-in service accepts only web pages on T3's own addresses, and an Even Hub app is a web page on another one. The app doesn't disguise itself as T3's own. Instead, each computer is added once with a link made in T3 while signed in. With T3 0.1.18 or newer the pairing is renewed as long as the app is used at least every 30 days. If T3 opens its sign-in to other apps, it can be added without changing the rest.

T3 can also add computers from one main computer. That is off by default, because it needs links with full access.

## The glasses

- **What needs you comes first.** The thread that waits for an answer is in the box when the app opens, with what it asks, ready for one tap. Then come the threads that are working, then the rest.
- **One layout.** Every screen has a heading, a box with what you act on, what comes next under it, and a line that says what you can do.
- **Tap does the one thing you would want there:** answer, see the pictures, or go to the latest. Everything else is in the glasses' own menu.
- **A tap answers 0.7 seconds later.** The glasses' menu opens with a tap and then a hold, and that tap must not allow a command. The screen says **Sending…** straight away, and you can go on without waiting.
- **Drawn headings, plain text.** The glasses have one font in one size that apps cannot change. Headings are drawn in Barlow and sent as pictures. Everything else stays text, because text follows a swipe at once and a picture does not.

## Pictures

The phone fetches a picture from your computer, shrinks it to 576×288, converts it to 16 shades and sends it as four tiles. Bright pictures are inverted, because a white page would be a glowing slab in front of your eyes. Zoom shows one part at twice the size. The phone page shows the same picture in colour.

Picture files on a computer need T3's permission to read files. T3 has no narrower one, so it is a switch for each computer when you pair.

## Voice

- Words appear live through Deepgram's Nova-3, with your own key. Recording starts at once and is held until the connection opens, so the first words are not lost.
- If Deepgram can't be reached or the credit runs out, the same recording goes to the speech model on the T3 computer. You don't have to repeat yourself.
- The app always opts out of [Deepgram's model improvement program](https://developers.deepgram.com/docs/the-deepgram-model-improvement-partnership-program).
- Approving a command is always a tap, never a spoken word.
- The key is stored on the phone. Even documents no secure storage for apps, so use a separate key that you can cancel on its own.

## Not settled until it is tried on glasses

The simulator can't show these. Each has a fallback and a line in the [hardware checklist](guide/Hardware-checklist.md).

| Question | If the answer is no |
|---|---|
| Does the Even app allow addresses such as `*.t3coderelay.com`? Even's documentation says no, but Thread Lens is published with them. | Build the app with your computers' exact addresses |
| Do four picture tiles arrive reliably over Bluetooth? | Use one smaller picture, 288×144 |
| Do voice and updates survive a locked phone? | Reconnect on unlock, and say so on screen |

## The name

The app is called **T3 Remote** everywhere, set once in `app.json`. In T3's list of connected apps it is **T3 Remote for glasses**, to tell it from T3's own apps. It must say it is unofficial, because T3's licence doesn't cover its name or logo, and its icon is its own drawing. More under [Even Realities' rules](EVEN-HUB-RULES.md#the-name).

## Sources

- T3 Code: [remote access](https://github.com/pingdotgg/t3code/blob/main/docs/user/remote-access.md), [T3 Connect](https://github.com/pingdotgg/t3code/blob/main/docs/internals/06_t3-connect.md), [sign-in and permissions](https://github.com/pingdotgg/t3code/blob/main/docs/internals/04_environment-auth.md)
- Even Hub: [documentation](https://hub.evenrealities.com/docs), [SDK](https://www.npmjs.com/package/@evenrealities/even_hub_sdk)
- Deepgram: [pricing](https://deepgram.com/pricing)
