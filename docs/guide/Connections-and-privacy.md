# Connections and privacy

## Choose how to connect

The app runs on your phone and talks to T3 on each computer. No other server sits in between. Two kinds of address work:

- **Tailscale** (ends in `.ts.net`) keeps the traffic between your own devices. The phone and the computer both need Tailscale on.
- **T3 Connect** (ends in `.t3coderelay.com`) works from anywhere. The traffic passes through T3's tunnel, and the address can be reached from the internet. A pairing is what keeps others out.

You can pair both for one computer. The app sees that they are the same computer and shows it once. It uses Tailscale first, switches to T3 Connect when Tailscale is out of reach, and goes back when Tailscale returns.

To add the second address, open **Machines**. If the computer reports a T3 Connect address, **Add T3 Connect for** that computer is already there. Otherwise choose **Add a computer or another address** and paste a link for it.

If the connection changes just as you send something, check the thread before you send it again.

<img src="../../assets/screenshots/phone-machines.png" width="320" alt="The Machines page on the phone with one connected computer">

## How long a pairing lasts

| T3 on the computer | How long it lasts |
| --- | --- |
| 0.1.11 or newer | As long as the app is used at least every 30 days. |
| Older | 30 days, then pair it again. |

With a newer T3, each pairing gets its own key, which stays on your phone. The access it gives lasts an hour at a time, and the app renews it. When it starts, and once an hour while it is open, it also renews any pairing that has not been renewed for a day. That includes computers you switched off in the app, so they stay paired too.

A computer has to be on and reachable for this. One that the app has not reached for 30 days needs a new link.

If your phone's clock was wrong when you paired, you get the plain 30 days. Set the clock to automatic and pair again. After updating an old T3, pair that computer again as well.

## Switch a computer off for a while

Under **Machines**, tap the computer and turn off **Use this machine**. Its threads and alerts are hidden and it stays paired.

## Revoke access

**You still have the phone**

1. Under **Machines**, tap the computer, then **Remove**. The phone forgets it.
2. The app shows a command. Run it on that computer. T3 does not let an app end its own access, so this step is yours.

**You lost the phone, or the command is gone**

In T3 on each computer, open **Settings → Sharing & access** and revoke **T3 Remote for glasses** there. In a terminal, use:

```sh
t3 auth session list
t3 auth session revoke <session-id>
```

If you used a Deepgram key, delete it in the Deepgram Console too.

## Where your data goes

| What | Goes to |
| --- | --- |
| Threads, pictures, answers and messages | Your own computers, over Tailscale or T3 Connect |
| Your voice, with a Deepgram key | Deepgram, while you speak. The text then goes to your computer |
| Your voice, without a key | The computer the thread is on |
| Pairings, their keys and the Deepgram key | Stay on your phone |

The app has no accounts, no tracking and no server of its own. Your agents and T3 still send data where they normally do. The [privacy policy](../../PRIVACY.md) has the full list.

Never post pairing links, codes, keys or the names of your computers in a public issue.

[If something is wrong](Troubleshooting.md) · [Full reference](../REFERENCE.md)
