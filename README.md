# Webside

A Chrome extension for writing notes next to the page or video you are viewing.

- The unit is **the thing you are looking at** (one URL). There is no project, session, or category to pick first.
- Notes stack up under that page in the order you wrote them.
- Notes are stored **in your browser only**. Nothing is sent anywhere, and there is no account.

Website: [webside.threelight-studio.com](https://webside.threelight-studio.com) · 한국어 설명은 [README.ko.md](README.ko.md)에 있습니다.

## How to use it

1. Click the toolbar icon, or press `⌥L` (Option+L) on macOS or `Alt+L` on Windows and Linux, to open the side panel. The same shortcut closes it. If a shortcut is unset or clashes with another extension, Settings flags it and opens a 3-step guide beside `chrome://extensions/shortcuts`.
2. Write, then save with `⌘↵` (`Ctrl+Enter` on Windows and Linux). The input stays, so you can keep writing.
3. Saved with each note:
   - the page URL and title
   - the **text you had selected** on the page (up to 8,000 characters; long quotes collapse to three lines with **Show more**)
   - **where you were** on the page: the scroll position, the first words near the top of the view, and the few words around a selection. Pressing a note in the panel scrolls the page to that spot and marks the quote for a moment (capture-only notes scroll back to the picked element). Opening a note from All notes reopens its page at the quote, or scrolls to the saved spot when site access allows
   Quotes are read on the tab where you opened Webside. To get them on other tabs too, allow one site with **Allow** on the note screen, or all sites in Settings.
4. To attach an image instead of (or alongside) text:
   - **Pick an area**: press `⌖` in the panel header, or `⌥⇧L` (`Alt+Shift+L`) on the page. Hover outlines an element, `↑`/`↓` widen or narrow it, and a click picks it; dragging picks a region; `Esc` cancels.
   - **Capture the full page**: press the full-page button in the panel header, or `⌥⇧P` (`Alt+Shift+P`) on the page. Long pages are split into A4-ratio WebP pages you can browse sideways, drop individually with `×` (with undo), or open in the multi-page viewer to scroll continuously, copy individual pages, or save all as a ZIP.
   - **Paste an image**: paste an image from the clipboard straight into the note input. Works on any page where you can write notes, including restricted pages like the Chrome Web Store and PDFs.
   Clicking a saved image opens it large in a new tab. Picking an area or capturing the full page works on the tab where you opened Webside (via shortcut), or anywhere once all sites are allowed; access to a single site is not enough.
5. A note may be only a quote or an image (picked area, full-page capture, or pasted image), with nothing written.
6. The panel follows the tab you switch to. On pages that have notes, the toolbar icon shows how many.
7. **All notes** (the magnifier icon) groups notes by day and page. You can search note text, quotes, page titles and addresses, copy a date range, edit a note in place, or delete one (with a five-second undo). With a note's `⋯` menu open (here or in the side panel), press `C` to copy, `E` to edit, or `D` to delete. Activating a note opens its page, at the quote when the note has one and the sentence is still on the page, or at the saved spot when site access allows. When that page is the one in view, the tab scrolls to the spot and no new tab opens.
8. A 3-step quick-start and What's new guide (`guide.html`) opens on first install and can be reopened anytime from an empty page or the top of Settings.

### What counts as the same page

Addresses that differ slightly are grouped when they show the same thing ([`src/normalizeUrl.ts`](src/normalizeUrl.ts)).

- A YouTube video is identified by its video ID: `watch?v=…&t=754s`, `youtu.be/…`, `/shorts/…` and `/embed/…` are the same video.
- Tracking parameters such as `utm_*`, `fbclid` and `gclid` are ignored.
- The hash (`#section`) is ignored, except for hash routing (`#/…`, `#!…`).
- `www.` and a trailing `/` are ignored.

## Keeping your notes

Notes live in this browser profile. **Removing the extension removes its notes**, and nothing is backed up automatically.

- **Settings → Export to a file** writes every note to `webside-notes-YYYY-MM-DD.zip`: `memos.json`, and all saved images (picked areas, full-page captures, and pasted images) under `images/`.
- **Settings → Import from a file** adds the notes that are not here yet. It never overwrites or deletes a note. It reads the ZIP (up to 500 MB) and the `.json` file that versions before 0.3 exported (up to 50 MB).
- Settings reminds you when notes have been added and more than 30 days have passed since the last export.

Clearing browsing data does not remove extension storage.

## Install

Install Webside from the [Chrome Web Store](https://chromewebstore.google.com/detail/webside/jfjoeadafnajolphnlmapehjdimpklok).

The store version and a copy loaded from source are separate installations with separate storage. To move notes from one to the other, export in Settings and import in the other.

## Install from source

```bash
pnpm install
pnpm build
```

Open `chrome://extensions`, turn on Developer mode, and load the `dist` folder with "Load unpacked".

The extension ID is fixed by the public `key` in `public/manifest.json`, so Chrome keeps the same storage whichever path you load it from. The matching private key is not in this repository.

## Permissions

| Permission | Used for |
| --- | --- |
| `storage`, `unlimitedStorage` | Notes, drafts and settings. `unlimitedStorage` lifts the 10 MB limit of extension storage. |
| `tabs` | The URL and title of the tab you are viewing |
| `sidePanel` | The side panel |
| `activeTab` + `scripting` | Reading the selected text, picking an area, and capturing the full page on the tab where you opened Webside (with the icon or a shortcut) |
| Optional: all sites, or one site | Reading the selected text on other tabs. Asked only when you turn it on in Settings or press Allow on a note screen. Picking an area or capturing the full page from the header buttons on other tabs needs all sites |
| `clipboardWrite` | Copying notes and images |

No page content, URL or note leaves the browser. On pages where script injection is blocked (`chrome://` pages, the Chrome Web Store, the PDF viewer), Webside shows that quotes are unavailable and saves a note with the URL, title, and any image you paste.

## Stored data

Each note is one key in `chrome.storage.local`, `webside:memo:<id>`:

```ts
type PageMemo = {
  id: string
  url: string
  title?: string
  note: string             // may be '' when the note holds a quote (selectedText or capture)
  selectedText?: string
  capture?: MemoCapture    // a picked element/region, pasted image, or full-page capture; see src/picker/types.ts
  position?: MemoPosition  // where on the page the note was written; see src/memoPosition.ts
  mediaTimeSeconds?: number  // legacy (video playback position); no longer captured or shown, kept so exports stay lossless
  createdAt: string   // ISO 8601
  updatedAt?: string  // set when the note is edited; createdAt never changes
}
```

Other keys: `webside:drafts` (unsaved text per page), `webside:locale`, `webside:last-export`, `webside:guide-notice`, `webside:schema`.

`capture` holds what was captured (`kind`: `'element' | 'region' | 'pasted' | 'fullpage'`, `title`, `headings`, optional `element`/`rect`/`viewport`) and points to its image with `imageId` (plus `extraImages` for multi-page captures). The images themselves live in IndexedDB (`webside-images`), not in `chrome.storage.local`, so listing notes never reads images. An image whose note is gone is removed when the browser starts or the extension is installed or updated.

The export file is a ZIP. Its `memos.json` is `{ "format": "webside-notes", "version": 1, "exportedAt": "…", "memos": PageMemo[] }`, the same JSON that versions before 0.3 exported as a bare `.json` file, and each image is `images/<imageId>.webp`.

An installation that used the earlier version of this extension is migrated on first run: its notes are copied to the new keys, and the old record is left untouched.

## Development

```bash
pnpm dev      # Vite dev server: the UI without the extension APIs, on localStorage
pnpm verify   # typecheck + test + build
```

- `src/App.tsx`: the shell shared by the side panel and the options page
- `src/screens/`: the note screen, all notes, settings, and the shortcuts guide
- `src/picker/`: area picker, pasted images, and full-page capture
- `src/viewer/`: single- and multi-page image viewer (`viewer.html`)
- `src/guide/`: 3-step quick-start and What's new guide (`guide.html`)
- `src/ui/`, `src/styles/tokens.css`: components and design tokens (light and dark)
- `src/store/`: storage, migration, export and import
- `src/background.ts`: icon click, shortcuts, toolbar badge, and dev icon indicator
- `src/i18n/`: Korean and English strings

## History

Webside continues the Chrome extension from [ThreeLightStudio/context-os](https://github.com/ThreeLightStudio/context-os), an earlier project that also had a sync server and other clients. That repository is archived and keeps the earlier history; this one starts from the local-only extension.

## License

[MIT](LICENSE). The license covers the code. The Webside name and icon are not licensed for use in other products.
