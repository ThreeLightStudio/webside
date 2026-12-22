# Changelog

What changed for people who use Webside, by version. Each version listed here was published on the [Chrome Web Store](https://chromewebstore.google.com/detail/webside/jfjoeadafnajolphnlmapehjdimpklok). How versions are numbered is in [AGENTS.md](AGENTS.md#versions-and-releases).

## 0.8.1 (2026-12-22)

- Pressing `⌘↵` (`Ctrl+Enter` on Windows/Linux) right after typing Korean now saves the note on the first press with the last syllable intact, in both the side panel and All notes.
- Pressing `Esc` while an IME syllable is still being composed now ends composition instead of immediately closing the editor.

## 0.8.0 (2026-12-16)

- Capture the full page from top to bottom with the new header button or `⌥⇧P` (`Alt+Shift+P` on Windows/Linux). Long pages are automatically split into crisp A4-ratio WebP images so text stays sharp when pasted into AI tools. Browse pages in a horizontal strip, remove unwanted pages with `×` (with undo), or open the multi-page viewer to scroll continuously, copy individual pages, save all as a ZIP, or jump right back to the tab you were writing on. Full-page captures are also included in ZIP backups and restores.
- Settings now detects when a keyboard shortcut is unset or taken by another extension, surfaces the Shortcuts card at the top, and opens a 3-step guide right beside Chrome's shortcuts page (`chrome://extensions/shortcuts`) with command labels matching Chrome.
- Added a 3-step quick-start and What's new page (`guide.html`) that opens on first install, tracks side panel and toolbar pin status live, and includes short guided walkthrough videos with synced captions and clickable chapters. A yellow banner below the header announces updates until you open it (snoozing for 24 hours when dismissed), and you can reopen the guide anytime from an empty page or the top of Settings (with a `NEW` badge while unread).
- Fixed two editing snags: opening Webside on an empty page no longer stretches the input box vertically, and re-selecting the same sentence on a page after dismissing (`×`) or saving/deleting a note attaches it as a quote again right away.

## 0.7.0 (2026-12-15)

- Paste an image from the clipboard into the note input to attach it to a note, just like a picked area. You can save an image on its own, view it larger in a new tab, copy it back, and include it in ZIP backups. Works on any page where you can write notes, including the Chrome Web Store and PDFs.
- When a note's "more" menu (`⋯`) is open, press `C` to copy, `E` to edit or `D` to delete (with the five-second undo). Works in both the side panel and All notes, including with a Korean keyboard layout.
- On pages Chrome keeps closed to extensions (the Chrome Web Store, the PDF viewer, the new tab), the panel now says plainly that quotes are unavailable here and disables the pick button, without offering an Allow button that cannot help. Writing plain notes stays possible.
- Returning to where a note was written now also works for notes with no quote opened in a new tab (where site access is allowed), and notes with only a picked area scroll back to the picked element.

## 0.6.0 (2026-12-12)

- A long quote no longer fills the panel. It shows three lines, the same as when you write the note, and "Show more" under the note shows the whole quote and note. All notes shows a long quote the same way, and shows it whole while you search. Copying and exporting still take the whole quote.

## 0.5.0 (2026-12-10)

- The extension is now named "Webside - Notes Beside the Page", so its name says what it does. The toolbar button still reads "Webside".
- A picked area is no longer saved with the picker's blue box on it. This could happen on a heavy page or with a large area.

## 0.4.0 (2026-12-10)

Not published on its own: it went to the Chrome Web Store together with 0.5.0.

- A note now remembers where on the page it was written. Press a note in the panel and the page scrolls back to that spot. If the note has a quote, the quoted sentence is marked for a moment.
- In All notes, a note with a quote opens its page at the quoted sentence. Notes saved before this version do too. If the page is the one you are viewing, it scrolls there and no new tab opens.
- When a quoted sentence is no longer on the page, a short message says so, and the page moves near where the note was written if that is known.
- To do this, a new note also saves how far the page was scrolled, the first words of the text at the top of your view, and for a quote the few words around it. Like everything else, it stays on your device and is included in exports.

## 0.3.0 (2026-12-08)

- Pick an area on the page and it is saved with the note as a picture. Press the pick button at the top of the panel, then click an element or drag over a region. The up and down arrow keys widen or narrow what is picked, and Esc cancels.
- A shortcut starts picking on the tab you are viewing: ⌥⇧L on a Mac, Alt+Shift+L elsewhere. It is listed in Settings.
- Open a saved picture to see it larger, copy the image or copy its details.
- A note can now be saved with only a quote or a picture, without writing anything.
- Export is now always a ZIP file that holds the notes and the pictures. Files exported from 0.1 and 0.2 can still be imported.
- When an area or a quote cannot be read on a tab, a bubble points at the button that allows it and says what allowing does. Picking with the button on other tabs needs "all sites"; the shortcut works on the tab you are viewing without it.
- Guidance while picking is shorter, in English and Korean.

## 0.2.0 (2026-12-05)

- On a tab where quotes cannot be read, the explanation behind the word "quote" now tells you that turning on "Read selected text on all sites" in Settings saves you from allowing each site, and has an "Open Settings" button that takes you to that switch.
- The explanation of quotes is worded more plainly, in English and Korean.

## 0.1.0 (2026-12-05)

The first version on the Chrome Web Store.

- Write notes in a side panel next to the page you are viewing. Notes are saved with the page's address and title.
- Select text on the page and it is saved with the note as a quote.
- All notes: search, grouped by day and page, copy by page or period.
- Edit in place, and delete with a five-second undo.
- Export every note to a JSON file and import it back.
- Notes stay in the browser: no account, no server, no analytics.
- Reads selected text only on the tab where you opened Webside. Access to one site or to all sites is optional.
- English and Korean, light and dark.
