# Even Realities' rules, one by one

What Even Realities asks of an app on Even Hub, and how T3 Remote meets it. Checked on 28 December 2026 for version 1.1.0 against the [submission guide](https://hub.evenrealities.com/docs/ship/app-submission), the [developer documentation](https://hub.evenrealities.com/docs) and the [developer terms](https://support.evenrealities.com/hc/en-us/articles/15606676690703-Even-Hub-Developer-Platform-Terms-of-Service) (updated 21 December 2026). Go through it again for each release: the rules change.

**Yes** is met. **Automatic** is met, and `npm run check` fails if that changes. **On glasses** needs a beta build on real glasses, which the [first-run list](guide/Hardware-checklist.md) covers. **Open** is for you to know about before you submit.

## The package

| Rule | | How |
| --- | --- | --- |
| Package ID in lowercase, without hyphens or underscores, at least two parts | Automatic | `io.github.skytuhua.t3codeglasses`. It never changes, because it is what ties updates to the app |
| `edition` is `202601` | Automatic | |
| Name of at most 20 characters, without “Even” | Automatic | **T3 Remote** |
| The same name in the store, the package, on the phone and on the glasses | Automatic | It is set once, in `app.json` |
| Version `x.y.z`, never used before | Automatic, except “never used” | Look at the list of builds before you upload |
| `min_sdk_version` is the SDK the build uses | Automatic | 0.0.16, pinned to exactly that |
| Each permission has a description of 1 to 300 characters and is used | Automatic | Network and the glasses' microphone, nothing else |
| No keys or secrets in the package | Yes | There are none in the project. Your own Deepgram key is typed on the phone |
| No address in the package that the network list lacks | Automatic | The four pages that open in a browser are named in the [reviewer notes](../store/listing.md#reviewer-notes) |
| Network list with exact addresses, no wildcards | **Open** | See [The network list](#the-network-list) |
| No code that is loaded later | Yes | Everything the app runs is in the package |

## The store page

| Rule | | How |
| --- | --- | --- |
| Icon of 24×24 in one colour, in blocks of 2×2 | Automatic | |
| Cover of 576×288 in grey only | Automatic | |
| Screenshots of 576×288 that show what the glasses show | Automatic for the size and the transparent background | Taken by Even's own simulator with `npm run screenshots` |
| Tagline up to 50 characters, description up to 2,000, release notes up to 500 | Automatic | |
| Release notes of one to three lines about what changed for the user | Automatic for the length | |
| No copy of another app's name or logo, no stuffing with keywords | **Open** | See [The name](#the-name) |
| Not a kind of app that Even Hub leaves out: finance, health, education, messaging between people, or for children | Yes | It is a tool for developers |

## On the glasses

| Rule | | How |
| --- | --- | --- |
| A double tap on the first page opens Even's own exit dialog, with nothing of the app's in between | Automatic | `shutDownPageContainer(1)` |
| Never a black screen, also the first time | Automatic | It says **Connecting…**, then what to do. A tap tries the demo |
| What you set up is remembered | Automatic | Pairings, keys and settings are kept, and pairings are renewed |
| At most 8 texts and 4 pictures on a page, one of which takes the input | Automatic | Every screen is checked, and so are thousands of random gestures |
| At most 1,000 characters in a text on a new page, 2,000 in a change | Automatic | Cut at 999 and 1,999 bytes, which is stricter |
| At most 10 menu items of 32 bytes, and no exit item of the app's own | Automatic | |
| One picture sent at a time | Yes | |
| Signs that the glasses' font has | Automatic | Signs it lacks are swapped for one that means the same, or left out |
| Every gesture shows something | Automatic | Each control has a test, and the bottom line says what works |
| Works with the phone locked, for at least 5 minutes, and is alive after 2 minutes idle | **On glasses** | Must be a beta build: a build opened with a QR code always stops |
| The page on the phone closes with the app, and Even's own apps start after it | **On glasses** | |

## Permissions and privacy

| Rule | | How |
| --- | --- | --- |
| A public privacy policy that covers every permission, with what is processed, why, on what basis, who receives it, how long it is kept and your rights | Yes | [PRIVACY.md](../PRIVACY.md) |
| It can be read before the app is used | Automatic | On the first page of the phone, on the store page, and under **Help** |
| A permission is asked for only when it is needed, not at the start | Automatic | The microphone opens only when you start a message |
| The voice is processed only when you choose to | Automatic | Deepgram gets nothing until you add your own key |
| If the microphone is refused, the app says what to do | Automatic | |
| Only the data that is needed | Yes | The developer receives nothing |
| No collecting of keys and passwords | Yes, with a note | Pairings and the Deepgram key stay on the phone, and each goes only to the service it is for. The reviewer notes say so |
| Actions that change something are named as such, and those that destroy are confirmed | Automatic | Allow, run, and spending a credit are confirmed by a second tap or by a choice you can still take back. A message can be cancelled before it goes |
| No accounts of the app's own, no profiles, no tracking | Yes | |

## Security and care

| Rule | | How |
| --- | --- | --- |
| No known vulnerabilities in what the app is built with | Yes | `npm audit` finds none, and Dependabot reports new ones |
| A security scan at least every six months | Yes, if you do it | It is in the [release review](MAINTAINING.md#release-review), with the date of the last one |
| A public way to report security problems, unlawful content and copied work | Yes | [SECURITY.md](../SECURITY.md), and **Report a problem** in the app |
| Rights to everything in the app | Yes | [NOTICE](../NOTICE), and every licence is inside the package |

## The network list

Even's [networking page](https://hub.evenrealities.com/docs/build/networking) says that wildcards are not supported. This app has two: `*.ts.net` for Tailscale and `*.t3coderelay.com` for T3 Connect. They can't be left out of a public build, because everyone's computers have their own address, and it isn't known before they pair one.

Thread Lens, the app this one is built on, is on Even Hub with the same two. So the review has accepted them before, but nothing promises that it will again. The reviewer notes explain them. If your glasses block an address, or the review refuses them, [a build with your own addresses](guide/Hardware-checklist.md#if-an-address-is-blocked) works without any wildcard.

## The name

**T3 Remote** has no “Even” in it and is not the name of another app on Even Hub that we know of. But [T3's trademark policy](https://github.com/pingdotgg/t3code/blob/main/TRADEMARK.md) claims the T3 wordmark as well as T3 Code, and asks other apps to make it unmistakable that they are unofficial. T3 can object to the name, or the Even Hub review can.

What the app does about it: “Unofficial” is the first word of its store page, and stands on the cover, on the first page of the phone, in Help and in the README. The icon is its own drawing. T3's policy names an address to ask for permission: legal@t3.tools. Ask before you publish it to everyone. Private and beta builds don't go through this review.
