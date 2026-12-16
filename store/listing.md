# Chrome Web Store listing (English)

Status: the 0.8.0 package was uploaded on 2026-12-16 (full-page capture split into A4-ratio pages, shortcut setup guide, and 3-step quick-start / What's new guide). Before it, the 0.7.0 package was uploaded on 2026-12-15 (pasted clipboard images, `⋯` menu shortcuts, unavailable-quote hint on restricted pages, and spot jump for capture-only and non-quoted notes), the 0.6.0 package on 2026-12-12 (long quotes collapsed to three lines with "Show more"), and the 0.5.0 package on 2026-12-10 (with the new name and the 0.4.0 changes — returning to where a note was written — which were never uploaded on their own). The text and images below are still those of 0.3.0, entered in the dashboard and submitted for review on 2026-12-08; the detailed description and screenshots do not yet cover returning to a spot, pasted images, full-page capture, or the onboarding guide. The images are rendered from `store/src/*.html` with `sh store/render.sh` (headless Chrome). The side panel in them is the designed UI in the dark theme, not a capture of the running extension.

## Store listing tab

**Name** (the manifest `name`, max 75; now 31): `Webside - Notes Beside the Page`. The name says what the extension does, since `Webside` alone does not; `short_name` stays `Webside` for places with little room, and the toolbar tooltip stays `Webside`. Decided 2026-12-10.

**Summary** (the manifest `description`, max 132; now 85; unchanged for 0.3.0):

> Write notes next to the page or video you are viewing. Notes stay in this browser.

**Category**: Workflow & Planning (alternative: Tools)

**Language**: English

**Detailed description**:

```text
Webside is a side panel for writing notes next to the page you are viewing.

Open it with the toolbar icon or Alt+L (Option+L on Mac), write, and press Ctrl+Enter (⌘↵ on Mac). The note is saved with the page's address and title, so you never have to pick a folder, a project or a tag first.

WHAT IT DOES
• Notes stack up under the page they were written on, in the order you wrote them.
• Drag to select text on the page and it appears above the input. It is saved with your note as a quote.
• Quote a part of the page instead of text: press the pick button or Alt+Shift+L (Option+Shift+L on Mac), then click an element or drag a region. It is saved with your note as an image, and opens large in a new tab.
• A note can be only a quote, with nothing written.
• The panel follows the tab you switch to, and the toolbar icon shows how many notes a page has.
• All notes: every note grouped by day and page. Search note text, quotes, page titles and addresses. Click a note to open its page again.
• Copy the notes of one page, or of a day, a week, a month or any period, as plain text.
• Edit a note in place. Delete with a five-second undo.
• A YouTube video is one page, whichever form its address takes. Tracking parameters are ignored.
• Light and dark themes follow your system. English and Korean.

YOUR NOTES STAY IN YOUR BROWSER
• No account, no server, no analytics. Nothing you write or read is sent anywhere.
• Export every note, with the images of what you picked, to a ZIP file whenever you like, and import it back. Importing only adds notes; it never overwrites or deletes one.
• Removing the extension removes its notes, so Webside reminds you in Settings when it has been a while since your last export.

PERMISSIONS, KEPT SMALL
• Webside reads the selected text, and takes the image of an area you pick, only on the tab where you opened it.
• To attach quotes on other tabs too, allow a single site from the note screen, or all sites in Settings. Picking an area on other tabs needs all sites. Chrome asks you first, and you can turn it off again.

Webside is open source under the MIT license.
```

Notes on the description:
- The repository is public, so the "open source" line stays in.
- No keyword lists; no word is repeated more than a few times.

**Images**

| Asset | Size | Source | State |
| --- | --- | --- | --- |
| Store icon | 128×128 PNG | `public/icons/icon-128.png` | ready (96px art, 16px padding) |
| Screenshot 1 | 1280×800 | `store/src/shot-1.html` | ready |
| Screenshot 2 | 1280×800 | `store/src/shot-2.html` | ready |
| Screenshot 3 | 1280×800 | `store/src/shot-3.html` | ready |
| Screenshot 4 | 1280×800 | `store/src/shot-4.html` | new for 0.3.0 (picking an area) |
| Small promo tile | 440×280 | `store/src/promo-small.html` | ready |
| Marquee tile | 1400×560 | — | not planned (only for featuring) |

**URLs**: homepage `https://github.com/ThreeLightStudio/webside`, support `https://github.com/ThreeLightStudio/webside/issues`.

## Privacy tab

**Single purpose**:

> Webside lets you write notes in the side panel about the web page you are viewing, and keeps each note with that page's address, title and the text or the area of the page you chose to quote.

**Permission justifications**

| Permission | Justification |
| --- | --- |
| `sidePanel` | The whole interface is a side panel where the user writes and reads notes. |
| `storage` | Notes, unsaved drafts and settings are stored in `chrome.storage.local` on the device. Images of areas the user picked are stored in the extension's IndexedDB on the device. |
| `unlimitedStorage` | Notes are kept only on the device, with no server copy. This removes the 10 MB limit so a long-time user does not lose the ability to save. |
| `tabs` | Reads the address and title of the tab in view, to attach them to the note and to show the notes of that page when the user switches tabs. |
| `activeTab` | When the user opens Webside with the toolbar icon or the keyboard shortcut, reads the text the user has selected on that tab so it can be attached to the note as a quote. When the user picks an area of that tab, captures the visible tab once (`chrome.tabs.captureVisibleTab`) and keeps only the picked area as an image with the note. |
| `scripting` | Runs one small function in the page that returns `window.getSelection()` as text. When the user starts picking an area, runs a function that draws an outline and a hint over the page, reports what was picked (its position, text, headings and a selector), and removes itself when the pick ends or is cancelled. The page's own content is not changed, and no remote code is used. |
| `clipboardWrite` | Copies the user's own notes to the clipboard when the user presses Copy. |
| Optional host permission (`<all_urls>`): no field of its own, see below | Not requested at install. Requested only when the user presses Allow for one site, or turns on "Read selected text on all sites" in Settings, so that selected text can be attached as a quote on tabs where Webside was not opened with the icon or shortcut. Also requested when the user presses "Allow all sites" after pressing the pick button on such a tab, because capturing the visible tab there needs it. |

The dashboard shows a justification field for each permission above except the optional host permission (seen on 2026-12-08, with the 0.3.0 package). Its text goes at the end of the `activeTab` field, after a blank line, starting with `Optional host permission (<all_urls>):`. The two together stay under the 1,000 character limit.

**Remote code**: No. All code is in the package.

**Data usage** (check the exact wording in the dashboard; the list below is from memory, not confirmed from Google's page):
- Tick **Web history**: the address and title of pages the user saves a note on.
- Tick **Website content**: text the user selected on a page, saved as a quote; for an area the user picked, an image of it with its text, headings, link address and selector; since 0.4.0, where on the page a note was written (how far the page was scrolled, the first words at the top of the view, and for a quote the few words around it); and, since 0.8.0, full-page captures of the tab in view split into images when the user starts one.
- The notes themselves — including any image the user pastes from the clipboard (since 0.7.0) — are content the user creates.
- All of it is stored on the device only and is never transmitted, sold or shared.
- Certify all three statements (no sale to third parties, no use unrelated to the single purpose, no use for creditworthiness or lending).

**Privacy policy URL**: `https://threelight-studio.com/webside/privacy`. Google treats notes, page addresses and selected text as user data even when they never leave the device. The page is a static file in the studio site repository; `PRIVACY.md` here holds the same text, so change both together.

## Before submitting (done in the dashboard by the account owner)

- Developer account registration and its one-time fee.
- 2-Step Verification on the Google account.
- Verified contact email (it cannot be changed later).
- Trader / non-trader declaration.
- Run `pnpm store:zip` and upload `webside-<version>.zip`, then fill the two tabs above. The package leaves out the manifest `key`, so the store version has a different ID from an unpacked install and does not share its notes; move them with export and import.
