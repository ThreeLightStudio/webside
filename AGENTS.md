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

## Text

- User-facing strings go in `src/i18n/` in Korean and English together.
- Colours, sizes and spacing come from the tokens in `src/styles/tokens.css`.
- `PRIVACY.md` is also published on the studio site. Change both together, or say that the site copy still needs the change.
