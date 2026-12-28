# Controlling T3 Code from Even G2 glasses: plan

28 December 2026. Status: **approved and built as version 1.0.0**, except for what [section 10](#10-what-changed-while-building) lists. The rest is the plan as it was approved. For how the app works now, read [Glasses controls](guide/Glasses-controls.md) and the [reference](REFERENCE.md).

## 1. What you asked for

An app on your Even Realities G2 that controls T3 Code on all your computers through your account, shows the agent's output and images, and takes voice input through the provider that gives new accounts a lot of free usage.

| You asked for | Can it be done? | How |
|---|---|---|
| All your computers | Yes | One app, one list of threads from every computer |
| Sign in to your account | **Not directly, today** | Add each computer once with a link you make in the T3 app while signed in (section 3) |
| See output | Yes | Live messages, commands, approvals and questions |
| See images | Yes, tested | Screenshots and pictures in 16 shades of green, full screen, with zoom |
| Voice | Yes | Deepgram, with your words appearing as you speak |

**The voice provider is almost certainly Deepgram.** It gives new accounts [$200 of credit, with no card and no expiry](https://deepgram.com/pricing). At the current $0.0048 a minute, plus $0.0013 for custom vocabulary, that is about 540 hours of talking. AssemblyAI gives $50.

## 2. Something you can use today

An open-source app called [Thread Lens](https://github.com/astorrer/threadlens) already does much of this, and it is on Even Hub now. It handles several computers, live output, approvals, questions and voice. It was last updated on 26 December.

It is missing three things you asked for: **images** (it draws only small charts), **Deepgram** (it uses the speech model on your own T3 computer), and **account sign-in**. Installing it is a cheap way to find out what you like before I build anything.

## 3. The catch: account sign-in

T3's sign-in service only accepts web pages on T3's own addresses. I sent it a request from another address and it was refused (`origin_invalid`). An Even Hub app is a web page inside the Even phone app, so it should be refused the same way. I don't plan to disguise the app as T3's own.

| Option | What you do | Trade-off |
|---|---|---|
| **A. Link each computer once (recommended)** | In the T3 phone app, already signed in, make a pairing link for each computer and paste it into the glasses app. No need to go to the computers. | One link per computer. If the glasses don't connect to a computer for 30 days, it needs a new link. |
| **B. A helper on an always-on computer** | Sign in once on that computer. New computers appear by themselves. | If that computer is off, the glasses stop working. It also holds your T3 sign-in and relies on a method T3 doesn't document for outside apps. [t3-glasses](https://github.com/gerdums/t3-glasses) works this way, and its own README warns that a T3 update could break it. |
| **C. Ask T3 to allow outside apps** | Wait for them | The proper fix, but not in our control. I would draft the request alongside A. |

If T3 allows it later, A can gain a real sign-in button without changing the rest of the app.

T3 can also add computers automatically from one main computer if they are linked to each other. I would leave that off by default: it needs full-access links, which also let agents on the main computer act on the others.

T3's free plan [links up to 3 computers](https://github.com/pingdotgg/t3code/blob/main/docs/user/remote-access.md); T3 Chat Pro allows 10. Computers reached over Tailscale don't need T3 Connect.

## 4. How to build it

| Approach | For | Against |
|---|---|---|
| **1. Start from Thread Lens (recommended)** | MIT licence, about 20,000 lines with a large test suite, and the hard parts (reconnecting, approvals, G2 display limits) are done | We keep up with its updates. Its main screen file is nearly 2,900 lines, so new features go in separate files. |
| 2. Start from nothing | Full control of the design | Redoes fixes that already exist, for no gain you would see |
| 3. Contribute to Thread Lens only | Least to maintain | Its maintainer decides whether and when your features land |

My pick is 1, and then offering the image viewer back to Thread Lens. The app must say it is unofficial, because T3's licence doesn't cover its name or logo, and its icon is its own. Even's public store rejects names with "Even" in them and names of existing apps. Name: **T3 Code** on the phone and glasses, and **T3 Code for glasses (unofficial)** in writing and in T3's list of connected apps.

```
 G2 glasses  <--Bluetooth-->  this app, inside the Even phone app
 display, mic, touch            |                      |
                                | Tailscale or         | your voice,
                                | T3 Connect           | only while recording
                                v                      v
                       T3 Code on each computer     Deepgram
```

No server of ours sits in the middle.

## 5. What it will be like

**Home: every computer in one list, with what needs you on top**
```
 T3 Code                      3 computers   14:02
 > ! Fix login redirect     Studio   needs OK
   * Add CSV export         Laptop   running 4m
   * Upgrade database       Studio   running 1m
   - Landing page copy      Laptop   done
```

**Thread: live output, with images marked in place**
```
 Landing page copy                Laptop   done
 Updated the hero section and checked it at
 phone width. Here is the result:
 [image 1 of 2: hero-mobile.png]
 Tests: 48 passed.
 tap: actions    hold: talk
```

**Voice: words appear live, and nothing is sent until you tap**
```
 To: Landing page copy
 "Make the button darker and check it on a
  small phone_"
 tap: send    hold: add more    double tap: cancel
```

| Gesture (glasses or R1 ring) | Lists | Thread | Image |
|---|---|---|---|
| Swipe | Move | Scroll | Next image, or move around when zoomed |
| Tap | Open | Actions: approve, answer, view images, stop | Zoom in or out |
| Hold | New thread by voice | Talk | |
| Double tap | Leave the app | Back | Back |

If hold clashes with the glasses' own menu, "Talk" in the actions menu does the same thing.

### Images
- **What shows:** pictures you attached, pictures returned by the agent's tools, and image files the agent mentions.
- **How:** the phone fetches the picture, shrinks it to 576×288, converts it to 16 shades and sends it as four tiles. Even's documentation puts a full refresh at about 0.8 seconds.
- **Bright screenshots are inverted automatically.** A white web page would otherwise be a glowing green slab in front of your eyes. You can switch this off.
- **Zoom** shows the picture at twice the size, one part at a time, because small text in a screenshot won't be readable when fitted to the screen.
- The phone page shows the same picture in full colour.

### Voice
- Deepgram's Nova-3 model, live over a direct connection from the phone. Recording starts at once and is held until the connection opens, so first words aren't lost.
- It is given your project and thread names, so it spells them correctly.
- If Deepgram can't be reached or the credit runs out, the same recording goes to the speech model on the T3 computer, if one is set up there. You don't have to repeat yourself.
- Approving a command is always a tap, never a spoken word.

### Privacy and safety
- **Your Deepgram key** is typed into the app's page on your phone and stored there. It is never in the app package or the code. Even documents no secure storage, so use a separate key that you can cancel on its own.
- **Voice training is off.** Deepgram may use audio to improve its models unless each request [opts out](https://developers.deepgram.com/docs/the-deepgram-model-improvement-partnership-program). The app will always opt out. Deepgram says this can affect price; I haven't found by how much.
- **T3 permissions:** read threads, act on threads, read files. The third is needed only for image files on disk, and it also allows reading other files on that computer, so it is a switch for each computer. No terminal or settings access.
- You can cut the glasses off at any time in T3 under **Settings → Sharing & access**.

## 6. Build order

Each step ends with something that works, with its tests and documentation.

| Step | What gets done | Finished when |
|---|---|---|
| **0. Check on your glasses** | A tiny test app covering the four unknowns in section 7 | We have real answers before the main work |
| **1. Base** | Bring in Thread Lens with credits, new name, automated checks | Its existing tests pass, and the app works against a real T3 server |
| **2. All your computers** | Guided setup for T3 Connect and Tailscale, paste several links at once, clear errors for expired links and offline computers | Two or more computers appear in one list and recover after a dropped connection |
| **3. Images** | Finding images in threads, converting, viewer, zoom, colour copy on the phone | All three kinds display, and a new image cancels the one being sent |
| **4. Deepgram voice** | Key page with a test button, live words, review, fallback | It works with a bad key, no signal and no credit, without losing a recording |
| **5. Release** | Install guide, troubleshooting guide, private build for your account | You install it from your phone and pass the checklist on the glasses |
| **6. Give back** | Offer the image viewer to Thread Lens, ask T3 about outside sign-in | Both drafted for you to approve before anything is posted |

**Testing**
- Unit tests for image conversion, voice states and setup.
- Tests against a **real T3 server**, not only a fake one. A nightly run uses the newest T3 release, because T3 changes quickly and that is the likeliest thing to break this app.
- A stand-in Deepgram server that replays normal speech, dropouts and refusals.
- Screen captures from Even's simulator.
- A short checklist on real glasses: phone locked for 5 minutes, ten images in a row, moving between Wi-Fi and mobile data. The simulator can't show Bluetooth problems.

## 7. What I tested, and what is still unknown

**Tested here, with a temporary T3 server (version 0.1.18) that has since been shut down:**
- A web page on a different address can pair, connect and read the live thread list. The pairing lasts 30 days.
- A 1280×800 screenshot was fetched, converted and cut into four glasses-sized tiles in 47 ms.
- Image files need the extra "read files" permission. Without it, T3 refuses.
- Deepgram's speech address accepts web requests from any site. Its temporary-key service doesn't, so the app has to use your key directly.

**Unknown until it runs on your glasses:**

| Question | If the answer is no |
|---|---|
| Does the Even app allow addresses such as `*.t3coderelay.com`? Even's documentation says no, but Thread Lens is published with them. | Build the app with your computers' exact addresses |
| Can the app open a live connection to Deepgram? | Use the T3 computer's speech model |
| Do four image tiles arrive reliably over Bluetooth? | Use one smaller image, 288×144 |
| Do voice and updates survive a locked phone? | Reconnect on unlock, and say so on screen |

## 8. Similar products

| Product | What it does | What it lacks for you |
|---|---|---|
| [Thread Lens](https://github.com/astorrer/threadlens) | The most complete T3 app for G2 | Images, Deepgram, sign-in |
| [t3-g2](https://github.com/xrehpicx/t3-g2) | The app Thread Lens grew from; Tailscale only | The same, and quiet since October |
| [t3-glasses](https://github.com/gerdums/t3-glasses) | Real account sign-in through an always-on computer | Images, Deepgram |
| [t3ven-realities](https://github.com/willgosnold/t3ven-realities) | A large personal project with good G2 research notes | I found no licence, so its code can't be reused |
| [t3-even](https://github.com/Nsttt/t3-even) | Connects through T3's agent interface | That interface can't approve commands |
| [Even Terminal Mode](https://www.smartwearables.io/blog/even-realities-g2-terminal-mode-what-changed-2026) | Even's own coding-agent feature | T3 Code, images |

I searched the code of all five T3 projects. None requests T3's images, and none uses Deepgram.

**Lessons carried over:** show what stage voice is at, allow a cancel before sending, stop auto-scrolling when you scroll up, and never skip approvals by default.

## 9. What I need from you

1. Your choice in section 3: link each computer (A) or the always-on helper (B).
2. For step 0: your G2 and a phone with Even app 2.2.10 or newer, plus an Even Hub developer account.
3. For step 4: a Deepgram account. Type the key into the app on your phone, not into this chat.
4. A GitHub repository for the code, private or public.

## 10. What changed while building

| The plan | What was built, and why |
|---|---|
| Step 0: test the unknowns on real glasses first | Not done, because there were no glasses to test on. Each unknown has a fallback in the app and a line in the [checklist](guide/Hardware-checklist.md). |
| The list starts with a title and equal rows | The thread that needs you most is in a box with what it asks, ready for one tap. The heading counts what needs you and what is working. |
| Hold in the list starts a new thread | Hold talks to the thread in the box. A new thread is one swipe up and a hold. |
| Tap in a thread opens a list of actions | Tap does the one thing you would want there: answer, see the pictures, or go to the latest. Stop, replies and the rest are in the glasses' own menu. |
| A tap answers at once | It answers 0.7 seconds later, because the glasses' menu opens with a tap and then a hold, and that tap must not allow a command. The screen says **Sending…** straight away, and you can go on without waiting. |
| Text in the glasses' own font | The glasses have one font in one size that apps cannot change. Headings are drawn in Barlow and sent as pictures. Everything else stays text, because text follows a swipe at once and a picture does not. |
| A pairing lasts 30 days | With T3 0.1.18 or newer, it is renewed as long as you use the app at least every 30 days. |
| Step 6: post the image viewer and the question about sign-in | Both are drafted in `docs/drafts` and not sent. |

## Sources

- T3 Code: [remote access](https://github.com/pingdotgg/t3code/blob/main/docs/user/remote-access.md), [T3 Connect internals](https://github.com/pingdotgg/t3code/blob/main/docs/internals/06_t3-connect.md), [sign-in and permissions](https://github.com/pingdotgg/t3code/blob/main/docs/internals/04_environment-auth.md), [naming rules](https://github.com/pingdotgg/t3code/blob/main/CONTRIBUTING.md)
- Even Hub: [developer portal](https://hub.evenrealities.com), [SDK 0.0.16](https://www.npmjs.com/package/@evenrealities/even_hub_sdk)
- Deepgram: [pricing](https://deepgram.com/pricing), [training opt-out](https://developers.deepgram.com/docs/the-deepgram-model-improvement-partnership-program)
- G2 field notes: [Living With (and Building For) the Even Realities G2](https://nervegna.substack.com/p/living-with-and-building-for-the)
