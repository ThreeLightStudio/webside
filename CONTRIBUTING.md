# Contributing to Webside

Webside is a small extension kept by one person. You can contribute through issues: bug reports, ideas and questions are all welcome.

## Opening an issue

- **Bugs**: say what you did, what you expected and what happened, with the Chrome version and the address of the page if it matters.
- **Ideas**: describe the situation you were in, not only the feature. Webside stays small on purpose, so some requests will be declined.
- **Wording and translation**: if a sentence reads oddly in Korean or English, quote it and suggest a better one.
- Do not paste your own notes or private page addresses into an issue.

## What Webside will not take on

These are promises in the [privacy policy](PRIVACY.md), so requests for them will be declined:

- sending notes, page addresses or selected text anywhere
- analytics, tracking or remote code

A new permission, or a change to the stored data or the export file, is weighed carefully for the same reason.

## Running it from source

```bash
pnpm install
pnpm dev      # the UI without the extension APIs
pnpm verify   # typecheck + test + build
```

Loading it in Chrome is described in the [README](README.md#install-from-source).

## License

The code is under the [MIT license](LICENSE). The Webside name and icon are not covered by it.
