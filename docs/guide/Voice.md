# Voice

You can talk to a thread without any setup beyond T3. With a Deepgram key, you also see your words on the glasses while you speak.

| | With a Deepgram key | Without one |
| --- | --- | --- |
| When you see your words | While you speak | After you stop |
| Who writes them down | Deepgram, over the internet | T3 on your own computer |
| What it needs | A Deepgram account and key | A speech model in T3 (**Settings → Voice**) |
| Cost | Paid from your Deepgram credit | None from this app or Deepgram |

How to record, send and cancel is in [Glasses controls](Glasses-controls.md).

## Turn on live words

<img src="../../assets/screenshots/phone-voice.png" width="320" alt="The Voice page on the phone with a field for a Deepgram key and a Save and test button">

1. Sign up at [console.deepgram.com](https://console.deepgram.com). You don't need a card.
2. There, open **Settings → API Keys** and choose **Create a New API Key**. Make one just for this app, so you can delete it without affecting anything else.
3. Copy the key right away. Deepgram shows it only once.
4. In the app on your phone, open **Voice** and paste it under **See your words as you speak**.
5. Tap **Save and test**.

You see one of these:

- **It works.** You are done.
- **The key works, but this network blocks live speech.** Your words come after you stop instead.
- **Deepgram refused the key.** The key is not saved. Check that you copied all of it.

Saving a key also turns on **Review before sending**, so you can read your words before they go. You can turn that off further down the page.

Never paste the key into a chat or an issue.

## Settings

| Setting | What it does |
| --- | --- |
| **Show words while I speak** | Off: nothing is sent to Deepgram. The key is kept. |
| **I speak** | The language you talk in. Pick one. It is used for T3's own transcription too, so set it even without a Deepgram key. |
| **Test** | Tries the saved key again. |
| **Remove** | Deletes the key from the phone. To cancel it completely, delete it at Deepgram as well. |
| **Transcribe on my T3 machine** | Lets T3 write down your words when Deepgram can't. |
| **Review before sending** | Waits for you before a message goes. |
| **Time to cancel** | How long you can change your mind when review is off. |
| **Longest message** | 1 to 10 minutes. At first it is 3. |

## What it costs

New Deepgram accounts get $200 of credit that does not expire. These were the prices in December 2026, when Deepgram had live speech on offer. Check [deepgram.com/pricing](https://deepgram.com/pricing) for today's.

| Per minute | On offer | Without the offer |
| --- | --- | --- |
| Live speech in one language, as the app uses it | about $0.0048 | about $0.0077 |
| Help with names (project names and similar) | about $0.0013 | about $0.0013 |
| **Together** | **about $0.006** | **about $0.009** |

So $200 is more than 500 hours of talking on offer, and about 370 hours without. The app asks for one language at a time, because Deepgram's multilingual speech costs more.

## If Deepgram can't be reached

Your recording is not lost. The app tries these in order:

1. It sends the whole recording to Deepgram once more.
2. T3 on your computer writes it down, if a speech model is installed there.
3. The recording goes to the thread as a sound file, and the agent writes it down if it can.

If the message itself can't be sent, your words stay on the glasses: swipe to try again, or hold to throw them away.

If the key is refused or the credit is used up, the app says so on the glasses and on the **Voice** page. It then uses T3 until you fix it and tap **Test**.

## What Deepgram gets

- The sound of your message, from the moment you start talking. Cancelling stops the message, but not what Deepgram has already heard.
- Up to 40 names that may come up: your project names, names from thread titles, and common words like GitHub. They help it spell them right.
- Your key, to know whose account it is.

Every request asks Deepgram to leave your recording out of its [model improvement program](https://developers.deepgram.com/docs/the-deepgram-model-improvement-partnership-program). Deepgram says it then keeps the data only as long as it takes to handle the request. Every request also asks it to leave the names out of its records.

The demo is the exception. What you say there never leaves your phone, even with a key set.

[If something is wrong](Troubleshooting.md#voice) · [Privacy policy](../../PRIVACY.md)
