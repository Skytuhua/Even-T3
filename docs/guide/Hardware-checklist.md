# First run with real glasses

The app was tested with a real T3 server and the Even Hub simulator, but some things can only be seen on real glasses. Work through this list the first time.

Use a thread that doesn't matter. Write down your phone, the glasses firmware, the Even Realities app version and the version of this app.

## Before you start

- [ ] **The app opens.** You should see the first screen on the glasses and its page on the phone. If not, check [how you installed it](Install-and-pair.md#1-put-the-app-on-your-phone). A private build opens from the phone app only.
- [ ] **The demo works.** On the phone, choose **Try the demo**. You should see sample threads on the glasses. If not, stop here: the problem is not your computers or your network.

## Connection

- [ ] **Tailscale address.** Pair a computer with its `.ts.net` link. You should see **Connected** under **Machines**. If **Reach server** fails in **Test connection** while the address opens in the phone's browser, the Even app is probably blocking it. See [If an address is blocked](#if-an-address-is-blocked).
- [ ] **T3 Connect address.** Do the same with a `.t3coderelay.com` link. Expect the same, with the same fix.
- [ ] **Live updates.** Send a message to a thread from your computer. The reply should appear on the glasses by itself. If not, look at **Live connection** in **Test connection**.
- [ ] **Still paired after a restart.** Close the Even Realities app completely and open this app again. Your computers should still be there. If they are gone, the phone did not keep the data. Note it down and pair again.
- [ ] **Changing networks.** With a thread open, go from Wi-Fi to mobile data. Updates should return without you doing anything. If not, close the app and open it again, and note how long you waited.
- [ ] **Locked phone.** Use a [beta build](Install-and-pair.md#beta-open-it-from-the-glasses) for this one: Even's documentation says that a build opened with a QR code stops when the phone locks. Lock the phone for 5 minutes while an agent works. The glasses should go on, and swipes, taps and a voice message should work. Unlock it, use another app, lock it again, and check once more. If updates stop, they should return after you unlock. Even's reviewers test exactly this.
- [ ] **Left alone.** Leave the app open for 2 minutes without touching it, then swipe. It should move at once.
- [ ] **Leaving.** At the top of the list, double tap. Even's own question should appear. Say yes: the app's page on the phone should close too. Then start **Conversate**: it should open without restarting the glasses.

## Screen

- [ ] **Text is readable.** Read a thread indoors and outside. If it is too crowded or too empty, change **Display → Density**.
- [ ] **The heading arrives quickly.** It is sent as a picture. Open a few threads: the heading should follow within about a second and never show a half of two titles. If it is slow, turn off **Display → Drawn headings**.
- [ ] **Three levels of light.** In the list, the box should be brightest, the threads under it dimmer and the bottom line dimmest, and you should be able to read all three outdoors. Note it if one disappears.
- [ ] **The menu.** On the thread list, tap, then hold. The menu should open and no recording should start. Do the same in a thread.
- [ ] **The menu answers nothing.** Open an approval you would allow anyway, leave **Allow** in the box, then tap and hold. The menu should open and the approval should still be there after you close it. If it was allowed, the hold came later than 0.7 seconds after the tap: note it, because `MENU_GESTURE_MS` in `src/glasses/controller.ts` must then be longer.
- [ ] **Hold from the list.** Without tapping first, hold on a thread and speak. It should open the thread and record from your first word.
- [ ] **One swipe is one step.** Swipe through the list slowly. If it skips, open **Help → Swipe check** on the phone and note what it shows.

## Pictures

- [ ] **A picture arrives whole.** Ask an agent for a screenshot and open it. It should fill the screen. The app sends it in four parts. If a part is missing, go to the next picture and back, and note which part it was.
- [ ] **Ten in a row.** Look through ten pictures. Each should replace the last completely. Note how long one takes, and whether parts of two pictures mix.
- [ ] **Brightness.** Open a screenshot of a white web page, then a photo. The page should show light text on a dark background and not glare. If it looks wrong, change **Display → Swap light and dark on bright pictures** and note which picture it was.
- [ ] **On the phone.** While a picture is open on the glasses, the phone should show it in colour.

## Voice

- [ ] **No permission.** Refuse the microphone for this app in the Even Realities app, then hold to talk. The glasses should say **Mic unavailable. Check the Even app permissions.** Allow it again.
- [ ] **Microphone.** Record a short message without a Deepgram key. Your words should appear after you stop. If you get nothing, check the microphone permission in the Even Realities app and the speech model in T3.
- [ ] **Deepgram.** Add a key under **Voice** and tap **Save and test**. You should see **It works.** If it says that this network blocks live speech, try mobile data. If it says that everywhere, the Even app is blocking the live connection, and your words will come after you stop.
- [ ] **Words while you speak.** Record for 20 seconds. Words should appear while you talk, and the first ones should not be missing.
- [ ] **Cancel.** Record a message and cancel it. Nothing should appear in the thread.
- [ ] **Without Deepgram.** Turn off **Show words while I speak** and record again. T3 should write it down.

## Approvals

- [ ] **Deny.** Ask an agent for something that needs approval, and deny it. T3 on your computer should show that it was denied.
- [ ] **Allow.** Do it again and allow it. The agent should go on.

## After a day

- [ ] **Still signed in.** Open the app the next day. Every computer should connect without a new link. If one asks to be paired again, note its T3 version.
- [ ] **Battery.** Note how much the phone and the glasses used in an hour with the app open.

## If an address is blocked

The app asks the Even app to allow every address that ends in `.ts.net` or `.t3coderelay.com`. Whether the Even app accepts that for your build could not be tested without glasses. If it doesn't, make your own build with your exact addresses:

1. In the project folder, create a file named `.env.personal.local` with your addresses, separated by commas:

   ```sh
   VITE_T3_CANDIDATES=https://my-computer.my-tailnet.ts.net,https://my-other-computer.my-tailnet.ts.net
   ```

2. Raise the version in `app.json`, `package.json` and `package-lock.json`.
3. Run `npm run pack:personal` and upload the new `t3-remote.ehpk` as a private build.

Keep that build to yourself. It contains the names of your computers.

[If something is wrong](Troubleshooting.md) · [Glasses controls](Glasses-controls.md)
