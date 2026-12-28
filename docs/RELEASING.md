# Release T3 Remote to Even Hub

Only the Even Hub account holder publishes. GitHub Actions prepares a public package without an Even Hub login. Even Hub does not watch this repository: a build reaches it only when you upload it with `npx evenhub upload` while signed in to the Even Realities account. Pull requests run the same checks without uploading artifacts. Never release a personal build or a package supplied by a contributor.

## 1. Prepare a candidate

For a new version, open a short-lived release branch. Update the version in `app.json`, `package.json` and the root lockfile entries together. Update the release notes heading and text in [the store listing](../store/listing.md), and the [changelog](../CHANGELOG.md). If screens changed, run `npm run screenshots`. It saves the README’s images on black and the store’s on a transparent background. Keep the package ID `io.github.skytuhua.t3codeglasses`. Run `npm ci` and `npm run check`, then merge the reviewed PR.

Choose the green [Checks](../.github/workflows/checks.yml) run on **main** for the intended commit. Download the artifact named `t3-remote-<full commit SHA>` within seven days. In a clean checkout of that commit, install dependencies with `npm ci`. Extract the artifact into an empty `build/release/` directory. Run these commands from the checkout root.

```sh
(cd build/release && sha256sum -c SHA256SUMS)
cmp app.json build/release/app.json
npx evenhub self-check
npx evenhub ls io.github.skytuhua.t3codeglasses --verbose
```

Use `shasum -a 256 -c SHA256SUMS` on macOS. Run `npx evenhub login` locally if needed. Keep account details and tester emails private. Confirm you are using the correct account and version. The checksum checks file integrity. Verify the run and commit separately.

If the artifact expired, build from the same clean checkout with `npm run check`. Test that new package before promoting it. Never use `pack:personal` for the store.

## 2. Upload one private build

To do this in the [developer portal](https://hub.evenrealities.com/) instead of a terminal, open `build/release/fill-in.html`: it has every field with a **Copy** button, and the images in order.

**First registration only.** If the app is absent, confirm the account and package ID in the [developer portal](https://hub.evenrealities.com/). A lookup error alone cannot establish ownership. Create the app once.

The review for the public store rejects names with “Even” in them and copies of existing app names. Read [The name](EVEN-HUB-RULES.md#the-name) before you submit there. Private and beta builds have no such review. If the project already exists under another name, change it in its listing first, so that all names match. To change the name of the app, edit `name` in `app.json`, the page title in `index.html` and the name in [the store listing](../store/listing.md), then run `npm run brand` for a new cover.

```sh
npx evenhub create build/release/t3-remote.ehpk \
  --name "T3 Remote" \
  --tagline "$(cat build/release/tagline.txt)" \
  --description-file build/release/description.txt \
  --icon build/release/icon.png
```

**Existing app.** Upload a higher, unused version instead. An existing version needs verification before reuse. Never assume a matching version means matching bytes.

```sh
npx evenhub upload build/release/t3-remote.ehpk \
  --changelog "$(cat build/release/changelog.txt)"
```

Confirm the version and status with `npx evenhub ls io.github.skytuhua.t3codeglasses --verbose`. Resolve any account, icon or version error before continuing. The store uses the block-based [store icon](../store/icon.png). The phone header uses the same drawing in dark, in `assets/`.

## 3. Test and promote

Test the private build on G2 hardware with the [first-run checklist](guide/Hardware-checklist.md). Check pictures, live words, demo navigation, read-only access, microphone cancellation, approvals and a network change with a disposable thread. Confirm the store permission text, account and tester list before assigning the beta.

```sh
npx evenhub testers
VERSION=$(node -p "require('./app.json').version")
npx evenhub promote "$VERSION" --to beta
npx evenhub ls io.github.skytuhua.t3codeglasses --verbose
```

Promotion makes the build available to active testers. Invite testers, yourself included, with `npx evenhub testers add` or under **Testing group** in the portal, and only with their consent. Private and beta builds need no review. Record build, firmware, phone OS and results in the release checklist.

## 4. Submit for review

First go through [Even Realities' rules](EVEN-HUB-RULES.md) and do its **On glasses** checks with the beta build. In the [Even Hub portal](https://hub.evenrealities.com/), select the tested build. Use the files in `build/release/`, including the greyscale `cover.png`. Review the listing, screenshots, [privacy policy](../PRIVACY.md), permissions and reviewer instructions. Submit for review and publish after approval. The CLI handles beta promotion. Public publication happens in the portal.

## 5. GitHub Releases

Every version that reaches main is recorded for you. Once the checks pass there, [Record release](../.github/workflows/release.yml) tags the commit `vX.Y.Z` and creates a GitHub pre-release with that version's changelog section, the commit, the package's checksum, `t3-remote.ehpk` and `SHA256SUMS`. A version is recorded once, and an uploaded version is never replaced, so each tag names exactly one package. The release's package is the same file as the checks artifact, so you can upload it from either.

GitHub cannot see Even Hub, so after each publication run this, signed in to Even Hub:

```sh
npm run release:sync -- --dry-run   # see what it would change
npm run release:sync
```

It makes every version that is public, or was until a newer one replaced it, a full release, and marks the public one latest. Approved versions newer than the public one stay pre-releases until they are published. Once a version passes review, Even Hub lists it 29 bytes larger than the file you uploaded. The release keeps the file you uploaded. It warns about a public version with no release. Record one of those by hand from its commit, with its package if you still have it:

```sh
node scripts/release-record.mjs --sha <commit> [--dir <artifact folder>] --full
```

## If something goes wrong

If beta testing fails, stop promotion and select a known good eligible beta from the portal. For a public regression, assess impact, coordinate with Even Hub and prepare a higher patch version. Keep previous release records.

[Even Hub apps and icon rules](https://hub.evenrealities.com/docs/cli/apps) · [Builds and channels](https://hub.evenrealities.com/docs/cli/builds) · [Maintainer checklist](MAINTAINING.md)
