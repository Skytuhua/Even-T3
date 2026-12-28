# Maintaining T3 Code for glasses

## Triage

Use this repository's Issues as the shared queue. Start with the ones labelled **needs triage**, confirm the T3 workflow and ask for demo reproduction steps. Remove that label after review. Mark work that needs real glasses with **hardware test**. Use **good first issue** for self-contained tasks with a clear expected outcome.

Group accepted changes into a version milestone when planning a release. Use **release** for packaging or review tasks. Link duplicate work back to the original contributor. Direct sensitive reports to [private reporting](../SECURITY.md).

## Merge policy

Keep one integration branch, `main`. Require a pull request, current branch, successful GitHub Actions `test-and-pack` check and resolved review threads. Block deletion and force pushes. A second approval would prevent the sole maintainer from merging their own work, so the required approval count is zero. Revisit it when another maintainer can review.

Inspect the diff before approving a first-time contributor workflow. Pay particular attention to install scripts, package lock changes, Actions permissions and code that handles phone storage, audio or pairing. Check the source credits for imported work. Use a merge commit for contributions with meaningful authorship history. Delete completed topic branches when no longer needed.

## Release review

- Check the run of [Checks](../.github/workflows/checks.yml) under **Actions** for the intended commit. Confirm the package ID, version, SDK floor and expected network and microphone permissions.
- Review the **Security** page, dependency update PRs and outstanding private reports before a release. Record decisions privately where appropriate. Review branch rules and repository access when maintainers change.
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

## Once the repository is public

- Turn on private vulnerability reporting, which [SECURITY.md](../SECURITY.md) relies on.
- Add the security contact link to `.github/ISSUE_TEMPLATE/config.yml`.
- Fill in the two blanks in [the store listing](../store/listing.md).
- Replace “once it is public” in the guide, PRIVACY.md, SECURITY.md and CONTRIBUTING.md.
