# If something is wrong

Start here: on the phone, open **Machines**, tap the computer and choose **Test connection**. It checks four things in order and says which one fails.

| It fails at | What to do |
| --- | --- |
| **Reach server** | The computer is asleep, T3 is not running, or Tailscale is off on one side. |
| **Signed in** | Pair the computer again with a new link. If it mentions the clock, fix that first ([below](#connecting-a-computer)). |
| **Live connection** | The address answers but live updates don't get through. Try another network. |
| **Can send** | The computer was paired as read only. Pair it again with **Read only** off. |

## Installing

**The app is not on the glasses menu.** A private build opens only from the phone app. To get it on the glasses menu, [move it to beta](Install-and-pair.md#beta-open-it-from-the-glasses).

**I can't find Private builds in the phone app.** Turn on **Developer Mode** in the **Even Hub** tab. Check that the phone and the website use the same account.

**The website or `evenhub` refuses my upload.** Each upload needs a higher version number than the last.

## Connecting a computer

**“Pairing code rejected.”** The link was used already or is older than 5 minutes. Make a new one.

**“That link signs in for one hour only.”** It is the link `t3 serve` prints when it starts. Make one under **Settings → Sharing & access** in T3, or run `t3 pair`.

**“Can't reach …”** depends on the address:

- Ends in `.ts.net`: turn on Tailscale on the phone and the computer.
- Ends in `.t3coderelay.com`: check that the computer is awake with T3 Connect on. `t3 connect status` on the computer tells you more.
- Anything else, such as `192.168…` or `localhost`: Even Hub does not allow it. In T3, under **Settings → Sharing & access**, turn on T3 Connect or Tailscale HTTPS, then make a link for that address.

**“No pairing link in there.”** Copy the whole link from T3, with the part after `#`.

**“That address does not look like a T3 server.”** Something else answers there. Check the address and that T3 is running.

**“This phone's clock is more than 5 minutes off.”** Set the phone's date and time to automatic, then try again. If you paired while the clock was wrong, pair again so the pairing can be renewed.

**“… rejected this device” or “session expired”.** The pairing ended. That happens when you revoke it, when the app has not reached the computer for 30 days, or after 30 days with a T3 older than 0.1.11. Make a new link.

**“A saved computer could not be read.”** The phone lost part of what it had saved. Your other computers still work. Connect the missing one again with a new link.

**The same computer shows twice.** The two addresses lead to two T3 installations with their own data. Remove the one you don't want.

**“Find my other computers” finds nothing.** The other computers must be linked to this one in T3. To add one, that link needs full access. [All the reasons](../REFERENCE.md#linked-machines).

## Threads

**A thread is missing.** Settled and snoozed threads are hidden. So are threads on a computer that is switched off under **Machines**. If all of them are off, the phone says so.

**A thread stopped updating.** Run **Test connection**. If all four steps pass, close the app and open it again.

**“Open this app from the glasses to connect them.”** You tapped a thread on the phone while the glasses were not connected to this app. Open it on the glasses. With a private build, open it from the phone app.

**The app won't send, answer or stop.** The computer was paired as read only. Pair it again with **Read only** off.

## Pictures

**“… was paired without ‘Show image files’.”** Pair the computer again with **Show image files** on.

**“This picture is no longer on the computer.”** The agent deleted or moved the file.

**“This picture is too big to show here.”** The limit is 25 MB.

**“This phone can't open that kind of picture.”** Ask the agent to save it as a PNG or JPEG.

**A picture in a reply does not show at all.** The app leaves out pictures from websites, because it only talks to your own computers. Ask the agent to save the picture on the computer first.

**A picture looks wrong, with light and dark swapped.** The app does this to bright pages so they don't glare. Turn it off under **Display → Swap light and dark on bright pictures**.

## Voice

**My words don't show while I speak.** Add a Deepgram key under **Voice** and tap **Save and test**. If there is a key, check that **Show words while I speak** is on. [Set up voice](Voice.md).

**“Deepgram refused the key.”** The key was deleted or not copied in full. Make a new one.

**“Your Deepgram account is out of credit.”** Add credit at Deepgram, then tap **Test**. Until then T3 on your computer writes down what you say.

**“The key works, but this network blocks live speech.”** Your words come after you stop. Another network may work.

**The words are wrong.** Check the language under **I speak**.

**The agent gets a sound file instead of words.** Neither Deepgram nor T3 could write it down. Install a speech model in T3 under **Settings → Voice**, and turn on **Transcribe on my T3 machine** in the app.

**The microphone is unavailable.** Check the permissions for **T3 Remote** in the Even Realities app.

**Replies are not read aloud.** Phones play sound only after you touch the screen. Tap **Turn on sound** at the top of the phone page each time the app starts. Reading aloud needs T3 0.1.15 or newer with a voice under **Settings → Voice**.

## Still stuck?

Note the version of this app (at the end of **Help** on the phone), your phone, the T3 version and what you did. Then [open an issue](https://github.com/Skytuhua/Even-T3/issues). Leave out links, codes, keys, addresses and the names of your computers.
