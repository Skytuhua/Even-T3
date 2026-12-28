# Draft, not sent: account sign-in for other apps, a request to T3 Code

T3 Code takes feature requests in its [Ideas discussions](https://github.com/pingdotgg/t3code/discussions/categories/ideas), not in issues or pull requests. Its contributing guide says that pull requests for new sign-in methods are closed. So this is a post for a discussion.

Before sending, search the discussions for the same request. If there is one, add to it instead.

---

**Title:** Let third-party clients sign in with a T3 account, with the user's consent

**What I am trying to do**

I use an unofficial, open source T3 Code client for smart glasses. It shows my threads, and I answer agents by voice. I have several computers on T3 Connect.

In T3's own apps I sign in once and every computer appears. In another client I have to make a pairing link on each computer and paste it within 5 minutes. When I add a computer, I do it again. When I forget one, I notice when I need it.

**Why it can't be done today**

T3's sign-in accepts only T3's own addresses. A request from another web address is refused with `origin_invalid`. That is a sensible default, and I don't want to work around it by posing as a T3 app.

**What would help**

A way for another app to ask for access to my account's computers, which I approve on a T3 page:

1. The app opens a T3 page, or shows a short code to enter in T3. A code suits devices without a browser or keyboard.
2. The page shows the app's name, that T3 did not make it, and what it asks for.
3. I choose which computers it may use, and which permissions it gets. The scopes T3 already has, such as `orchestration:read` and `orchestration:operate`, would do.
4. The app gets access tied to its own key, as pairings can be now, and can list the computers I chose.
5. The app shows under **Settings → Sharing & access**, where I can revoke it for all computers at once.

**What I am not asking for**

- Access to the account itself, its billing or its settings.
- Skipping **Require approval for new devices**.
- A way in without the user's consent.

**A smaller step that would already help**

- One pairing link that covers several computers I pick in T3.
- Or a documented way for a client to ask for access that I then approve in T3, like `t3 connect --for` does for adding a machine.

**Also useful: a permission for pictures only**

To show a picture file an agent points at, a client needs `filesystem:read`, which covers every file T3 can read on that computer. A narrower permission, for files that a thread shows, would let clients ask for less. I can post this separately if you prefer.

**What works well now**

Renewing a pairing that is tied to a key, new in 0.1.18, means a computer has to be linked only once as long as it is used. Thank you for that. This request is about the first step.
