# Rules for coding agents

These are the working rules for this repository. [CONTRIBUTING.md](CONTRIBUTING.md) is for people outside it.

## Git

- Never commit on `main` and never push to it. Create a `feat/…`, `fix/…`, `docs/…` or `chore/…` branch and open a pull request.
- Commit, push, open or merge a pull request only when the maintainer asks.
- Commit subjects: `feat: …`, `fix: …`, `docs: …`, `chore: …`, `test: …`, `refactor: …`, in English.
- One pull request, one change you can describe in a sentence. Related issues may share a pull request; unrelated changes may not.
- A small fix (a typo, a layout slip, a wording change, a document) needs no issue. A feature or bug fix starts from an issue and links it with `Closes #123`.
- Put the reason in the commit body when the subject does not make it obvious.
- Never force-push a shared branch, rewrite history, or delete a branch you did not create.

## Before reporting work as done

- Run `pnpm verify` and report its real result.
- Add or update tests for behaviour you change.
- Say what was checked in a browser and what was not.

## Do not, without the maintainer's explicit decision

- add or widen a permission in `public/manifest.json`
- add a network request, analytics, a remote script or a remote font
- change the stored data shape (`src/store/`) or the export format
- change the manifest `key`, the version, or anything under `store/` that goes to the Chrome Web Store
- change how the extension looks or reads. Design is agreed first, then coded

## Versions and releases

- The version is `0.minor.patch` until 1.0. Raise `minor` when a release changes what a user sees or can do (a feature, a screen, wording). Raise `patch` when it only repairs something.
- A change pull request never raises the version. Changes collect on `main` until the maintainer decides to release.
- A release is one pull request titled `chore: release x.y.z`. The number is decided there. It raises the version in `package.json` and `public/manifest.json` together and adds the section for that version to `CHANGELOG.md`, written as what a user will notice.
- After it is merged, the maintainer tags that commit `vx.y.z`, runs `pnpm store:zip` on it and uploads the package to the Chrome Web Store. `pnpm store:zip` stops when the two versions differ.
- The Chrome Web Store accepts only a version higher than the one it has, so a published number is never reused.

## Text

- User-facing strings go in `src/i18n/` in Korean and English together.
- Colours, sizes and spacing come from the tokens in `src/styles/tokens.css`.
- `PRIVACY.md` is also published on the studio site. Change both together, or say that the site copy still needs the change.

## Design canvas

- The design canvas is `design/` (ThreeLight Kit `design` module: `canvas.json`, HTML boards in `design/boards/`, read-only viewer `design/index.html` copied from the kit and never edited here).
- Open with `python3 -m http.server --bind 127.0.0.1 4182 --directory design`, then `http://localhost:4182/#page=screens`.
- Shared tokens: `design/shared/tokens.css` links to `src/styles/tokens.css`. New or updated boards load `../shared/tokens.css` and use `var(--ws-...)` instead of hardcoding hex values.
- Check with `kit design check design` from a ThreeLight Kit clone.
