# Maintaining T3 Remote

## Triage

Use this repository's Issues as the shared queue. For each new one, confirm the T3 workflow and ask for demo reproduction steps. Say in the issue when it needs real glasses. Use **good first issue** for self-contained tasks with a clear expected outcome.

Group accepted changes into a version milestone when planning a release. Link duplicate work back to the original contributor. Direct sensitive reports to [private reporting](../SECURITY.md). Tell whoever reported unlawful content or copied work what came of it: Even Realities asks for that.

## Merge policy

Keep one integration branch, `main`, and never force-push to it. Merge a pull request only when its branch is current, the GitHub Actions `test-and-pack` check passes and its review threads are resolved. GitHub does not enforce this yet: when someone else gets write access, add a branch rule for `main` that does.

Inspect the diff before approving a first-time contributor workflow. Pay particular attention to install scripts, package lock changes, Actions permissions and code that handles phone storage, audio or pairing. Check the source credits for imported work. Use a merge commit for contributions with meaningful authorship history. Delete completed topic branches when no longer needed.

## Release review

- Check the run of [Checks](../.github/workflows/checks.yml) under **Actions** for the intended commit. Confirm the package ID, version, SDK floor and expected network and microphone permissions.
- Review the **Security** page, dependency update PRs and outstanding private reports before a release. Record decisions privately where appropriate. Review branch rules and repository access when maintainers change.
- Go through [Even Realities' rules](EVEN-HUB-RULES.md) again and note the date there: they change.
- Run `npm audit`, and look for new advisories about T3 Code, the Even Hub SDK and Deepgram. Even Realities asks for a security scan at least every six months, also when there is no release. The last one was on 28 December 2026: `npm audit` found nothing.
- Test demo navigation, read-only pairing, pictures, live words with a Deepgram key and without one, cancelling a voice message, switching threads, reconnecting and unpairing. Report which checks used G2 hardware.
- Follow the [Even Hub release procedure](RELEASING.md). Keep published versions traceable to one commit and package checksum.

The repository uses a standard hosted Linux runner. Build artifacts from main expire after seven days. Keep release records separately. The [guide](guide/README.md) lives in this repository, so a change to it is part of the pull request.

## When T3 changes

[Nightly](../.github/workflows/nightly.yml) runs the live tests against the newest T3 every night. A failure there with green checks elsewhere usually means that T3 changed. To see it on your computer:

```sh
npm run live:install
npm install --prefix test/live t3@latest --no-save
npm run test:live
```

Fix the app first, then raise the pinned version in `test/live/package.json` and its lockfile. GitHub turns off scheduled runs in a public repository after 60 days without activity. Turn Nightly on again under **Actions**.

## Thread Lens updates

This repository keeps the history of [Thread Lens](https://github.com/astorrer/threadlens), so its fixes can be merged. Pictures and live words live in their own folders (`src/images`, `src/voice`) to keep conflicts small. Keep the credits in [NOTICE](../NOTICE) and the README.
