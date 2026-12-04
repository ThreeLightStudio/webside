# Chrome Web Store listing (English) — draft

Status: draft, not submitted. The images are rendered from `store/src/*.html` with `sh store/render.sh` (headless Chrome). The side panel in them is the designed UI in the dark theme, not a capture of the running extension.

## Store listing tab

**Name** (max 75): `Webside`

**Summary** (the manifest `description`, max 132; now 85):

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
• The panel follows the tab you switch to, and the toolbar icon shows how many notes a page has.
• All notes: every note grouped by day and page. Search note text, quotes, page titles and addresses. Click a note to open its page again.
• Copy the notes of one page, or of a day, a week, a month or any period, as plain text.
• Edit a note in place. Delete with a five-second undo.
• A YouTube video is one page, whichever form its address takes. Tracking parameters are ignored.
• Light and dark themes follow your system. English and Korean.

YOUR NOTES STAY IN YOUR BROWSER
• No account, no server, no analytics. Nothing you write or read is sent anywhere.
• Export every note to a JSON file whenever you like, and import it back. Importing only adds notes; it never overwrites or deletes one.
• Removing the extension removes its notes, so Webside reminds you in Settings when it has been a while since your last export.

PERMISSIONS, KEPT SMALL
• Webside reads the selected text only on the tab where you opened it.
• To attach quotes on other tabs too, allow a single site from the note screen, or all sites in Settings. Chrome asks you first, and you can turn it off again.

Webside is open source under the MIT license.
```

Notes on the description:
- "open source" and the license line are true only once the repository is public. Remove the line if the listing goes out first.
- No keyword lists; no word is repeated more than a few times.

**Images**

| Asset | Size | Source | State |
| --- | --- | --- | --- |
| Store icon | 128×128 PNG | `public/icons/icon-128.png` | ready (96px art, 16px padding) |
| Screenshot 1 | 1280×800 | `store/src/shot-1.html` | ready |
| Screenshot 2 | 1280×800 | `store/src/shot-2.html` | ready |
| Screenshot 3 | 1280×800 | `store/src/shot-3.html` | ready |
| Small promo tile | 440×280 | `store/src/promo-small.html` | ready |
| Marquee tile | 1400×560 | — | not planned (only for featuring) |

**URLs**: homepage and support URL are optional. Use the GitHub repository once it is public.

## Privacy tab

**Single purpose**:

> Webside lets you write notes in the side panel about the web page you are viewing, and keeps each note with that page's address, title and the text you selected.

**Permission justifications**

| Permission | Justification |
| --- | --- |
| `sidePanel` | The whole interface is a side panel where the user writes and reads notes. |
| `storage` | Notes, unsaved drafts and settings are stored in `chrome.storage.local` on the device. |
| `unlimitedStorage` | Notes are kept only on the device, with no server copy. This removes the 10 MB limit so a long-time user does not lose the ability to save. |
| `tabs` | Reads the address and title of the tab in view, to attach them to the note and to show the notes of that page when the user switches tabs. |
| `activeTab` | When the user opens Webside with the toolbar icon or the keyboard shortcut, reads the text the user has selected on that tab so it can be attached to the note as a quote. |
| `scripting` | Runs one small function in the page that returns `window.getSelection()` as text. Nothing is injected that changes the page, and no remote code is used. |
| `clipboardWrite` | Copies the user's own notes to the clipboard when the user presses Copy. |
| Optional host permission (`<all_urls>`) | Not requested at install. Requested only when the user presses Allow for one site, or turns on "Read selected text on all sites" in Settings, so that selected text can be attached as a quote on tabs where Webside was not opened with the icon or shortcut. |

**Remote code**: No. All code is in the package.

**Data usage** (check the exact wording in the dashboard; the list below is from memory, not confirmed from Google's page):
- Tick **Web history**: the address and title of pages the user saves a note on.
- Tick **Website content**: text the user selected on a page, saved as a quote.
- The notes themselves are content the user creates.
- All of it is stored on the device only and is never transmitted, sold or shared.
- Certify all three statements (no sale to third parties, no use unrelated to the single purpose, no use for creditworthiness or lending).

**Privacy policy URL**: `https://threelight-studio.com/webside/privacy`. Google treats notes, page addresses and selected text as user data even when they never leave the device. The page is a static file in the studio site repository; `PRIVACY.md` here holds the same text, so change both together.

## Before submitting (done in the dashboard by the account owner)

- Developer account registration and its one-time fee.
- 2-Step Verification on the Google account.
- Verified contact email (it cannot be changed later).
- Trader / non-trader declaration.
- Run `pnpm store:zip` and upload `webside-<version>.zip`, then fill the two tabs above. The package leaves out the manifest `key`, so the store version has a different ID from an unpacked install and does not share its notes; move them with export and import.
