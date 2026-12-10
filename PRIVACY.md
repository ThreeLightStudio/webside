# Webside privacy policy

Published at https://threelight-studio.com/webside/privacy. Last updated: December 7, 2026.

Webside is a Chrome extension for writing notes next to the website you are viewing. It has no server and no account. Everything it stores stays in your browser.

## What Webside stores

When you save a note, Webside stores on your device:

- the note you wrote
- the address and title of the page you were viewing
- the text you had selected on that page, if any
- where you were on that page: how far it was scrolled, the first words of the text near the top of your view (up to 120 characters), and for a selection the few words just before and after it
- the part of the page you picked, if any: a picture of that area as it looked on your screen, and what it was (its title, the headings above it, its text, its link address, and where it sat in the page's structure)
- the time you wrote or edited the note

It also stores text you have typed but not saved yet, your language setting, and the date of your last export.

This is kept in the extension's own storage in your browser profile: notes and settings in `chrome.storage.local`, pictures of picked areas in the extension's IndexedDB.

## What Webside does not do

- It does not send your notes, page addresses, selected text or anything else to any server. Webside makes no network requests.
- It does not collect analytics, usage statistics or crash reports.
- It does not sell or share data with anyone. There is nothing to share: the developer has no access to what you store.
- It does not read pages in the background. The selected text and where you are on the page are read from the tab in view when the panel is in use.
- It does not take pictures of your screen on its own. A picture is taken only when you pick an area, and only of the tab in view.

## Access to pages

By default Webside can read the selected text, and take the picture of an area you pick, only on the tab where you opened it with the toolbar icon or a keyboard shortcut. You can allow one site, or all sites, so quotes are attached on other tabs too. Taking the picture of a picked area on other tabs needs all sites. Chrome asks you before that access is given, and you can remove it in Webside's settings or in Chrome's extension settings.

## Keeping and removing your data

- **Export**: Settings → Export to file writes every note, and the pictures of picked areas, to a ZIP file on your computer. That file is yours to keep or delete.
- **Delete a note**: use the note's menu.
- **Delete everything**: remove the extension. Chrome deletes its storage with it.

## Changes

If this policy changes, the new version will be published at this address with the date of the change.

## Contact

Questions about this policy: threelightstudio.official@gmail.com
