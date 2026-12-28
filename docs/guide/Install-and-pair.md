# Install and pair

You do this once: put the app on your phone, then connect each computer.

**You need**

- Even Realities G2 glasses and the Even Realities app on your phone.
- An Even Realities account. Create it in the phone app first. The same account works for the Even Hub website.
- One or more computers with [T3 Code](https://github.com/pingdotgg/t3code).
- The file `t3-code-glasses.ehpk` from the [releases](https://github.com/Skytuhua/Even-T3/releases). That is the whole app in one file. To make it yourself, see [Build it yourself](../../README.md#build-it-yourself).

## 1. Put the app on your phone

There are two ways to install it without a store review. Start with a private build. Move it to beta when you want to open it from the glasses.

| | Private build | Beta |
| --- | --- | --- |
| Who can install it | Only you | You and the testers you add |
| Where you open it | In the phone app | On the glasses menu |
| Store review | No | No |

### Private build

1. On your computer, sign in at [hub.evenrealities.com/login](https://hub.evenrealities.com/login) with your Even Realities account.
2. Open your project, then **Builds**, and upload `t3-code-glasses.ehpk`. It lands in **Private builds**.
3. In the phone app, open the **Even Hub** tab and turn on **Developer Mode**.
4. Go to **Me → Apps → Private builds** and tap **Install**.
5. Open **T3 Code** from the phone app. A private build does not show on the glasses menu.

### Beta: open it from the glasses

1. In your project on the Even Hub website, open **Testing group**, choose **Add user** and enter your own email.
2. Accept the invite you get.
3. Back in **Builds**, click the **Private** tag on the build, choose **Beta**, then **Promote**.
4. In the phone app, go to **Me → Beta tester** and tap **Install**. **T3 Code** now shows on the glasses menu.

A new upload needs a higher version number than the last one.

<details>
<summary>The same from a terminal</summary>

In the project folder, after `npm ci`:

```sh
npx evenhub login
npx evenhub create t3-code-glasses.ehpk                  # the first time
npx evenhub upload t3-code-glasses.ehpk                  # each new version after that
npx evenhub testers add                          # invite yourself as a tester
npx evenhub promote <version> --to beta          # the version in app.json
```

The [release guide](../RELEASING.md) has the full commands, with the name, icon and description.

</details>

### Look around first

On the phone, choose **Try the demo**. It shows sample threads and needs no computer. To remove it later, with its sample page, open **Machines**, tap the demo and choose **Remove**.

## 2. Connect your computers

<img src="../../assets/screenshots/phone-pair.png" width="320" alt="The phone app with two pairing links pasted and a button that says Connect 2 computers">

### Give each computer an address your phone can reach

An address on your home network does not work, because Even Hub apps may only reach the addresses they list. The app lists the two kinds below. If the Even app still blocks one, see [If an address is blocked](Hardware-checklist.md#if-an-address-is-blocked).

| | Ends in | Good to know |
| --- | --- | --- |
| **T3 Connect** | `.t3coderelay.com` | Works from anywhere. In T3, open **Settings → Sharing & access**, sign in and turn on **T3 Connect**. A free T3 account can host 3 computers, Pro 10. |
| **Tailscale** | `.ts.net` | Stays between your own devices. Needs [Tailscale](https://tailscale.com) on the phone and the computer. In T3, turn on **Settings → Sharing & access → Tailscale HTTPS**. |

You can use both for one computer. The app then uses Tailscale first and T3 Connect when Tailscale is out of reach. [More about the two](Connections-and-privacy.md#choose-how-to-connect).

### Make a link on each computer

1. In T3, open **Settings → Sharing & access**.
2. Choose **Create link** for the T3 Connect or Tailscale address, and copy it.

A link works once, for 5 minutes. Treat it like a password.

### Paste the links into the app

1. Open this app on your phone. If a computer is already connected, go to **Machines → Add a computer or another address**.
2. Paste the links, one per line. You can paste several at once.
3. Tap **Connect**. Each computer shows its own result. If you leave the page before they are done, a yellow note tells you which ones failed.
4. If one fails, its link stays in the box. Make a new link and paste it instead.
5. Tap **Done**. Your threads show on the phone and on the glasses.

### A computer without a screen

Run one of these on it:

```sh
t3 pair                  # prints a link
t3 pair --tailscale      # puts T3 on your Tailscale address, then prints a link
t3 auth pairing create   # prints a code
```

For a code, choose **Use an address and a code instead** in the app. It shows the full command to run.

If the link starts with a home network address, such as `192.168…`, the app can't use it. Take the code instead, and enter it with the computer's Tailscale or T3 Connect address.

Don't use the link that `t3 serve` prints when it starts. It is meant for a browser and ends after an hour, so the app turns it down.

### Find the rest from one computer

If your computers are linked to each other in T3 with full access, you can connect one and add the others from it. Turn on **Find my other computers** before you tap **Connect**. It is off by default because it also lets the app manage who may connect to that computer. [How it works](../REFERENCE.md#linked-machines).

### What the app may do

Open **Pairing permissions** before you connect to change this.

| Setting | At first | What it allows |
| --- | --- | --- |
| **Read only** | Off | On: the app can show threads, but not send, answer or stop anything. |
| **Show image files** | On | Opens picture files your agent points at. T3 has no permission for pictures alone, so this covers every file T3 can read there. The app only opens pictures. |
| **Usage and diagnostics** | Off | Shows spending and token use. |
| **Manage providers** | Off | Lets you spend a reset credit when a limit is used up. |

To change these later, connect the computer again with a new link.

New threads you start from the glasses use the **Auto** mode in T3. To change that, tap the computer under **Machines** and choose **Permissions**.

### How long it lasts

With T3 0.1.11 or newer, a computer stays connected as long as you use the app at least every 30 days. [Details](Connections-and-privacy.md#how-long-a-pairing-lasts).

## Next

[Glasses controls](Glasses-controls.md) · [Turn on live words](Voice.md) · [Check it on your glasses](Hardware-checklist.md) · [If something is wrong](Troubleshooting.md)
