# Dynamic Sheets – Todo

Planned features that are not part of the app yet. [spec.md](spec.md) describes only what the app does today; when a feature is implemented, its section moves from here into the spec. The order of work is the roadmap in the [README](../README.md#roadmap).

Each section lists what is **decided** and what is still **open**.

## 13. Google Drive

- A third storage provider next to browser and disk (spec 8.2), with the same interface (open, save, save as). The Open dialog gets a **Drive** filter.
- The user sees the usual "Sign in with Google / allow Dynamic Sheets to access …" consent.
- Auth via the Google Identity Services token client (script from Google, not an npm package); REST calls via plain `fetch` against Drive API v3.
- Scope `drive.file`: the app only sees files it created or the user explicitly opened with it. Non-sensitive scope, no Google verification process.
- The **Google Picker** is used to open files and to choose the target folder on save – the user decides where files go.
- No backend means no refresh token: after ~1 h a new token is requested, usually silently.
- A `google-auth` store holds the token and the sign-in state.
- A Google Cloud project with an OAuth client ID is required; the setup steps are documented when this is built.
- **Links:** `?drive=<fileId>` opens a shared sheet directly.

## 14. PWA

Installable and usable offline via `vite-plugin-pwa` (new dependency).

Open: update prompt when a new version is available; whether opening `.sheet.json` files with the installed app (file handling) is wanted.

## 15. Printing and PDF export

- Printing renders every page at its real size (`@page` with the sheet's page size), one sheet page per printed page, in fill-mode rendering without design frames, badges or selection UI.
- PDF export uses the browser's print dialog ("Save as PDF") – no PDF library.

Decided: hidden elements (spec 4.4) are not printed – printing shows the current state, like fill mode.

Open: how scrolling content that does not fit its element is printed; light colors only, even in dark mode.

## 17. More languages

- More locale files next to `en.json`, picked up automatically.
- Language setting in the App tab of the settings (spec 6.10), defaulting to the browser language.

Open: whether script error messages and the built-in names of standard colors are translated.

## 20. Contrast warnings

Not scheduled yet. Warn when an element's text color and its box background (or the paper) are too close, in light and dark mode. Open: where the warning shows (a hint in the Style tab, or a problem with a new warning severity).

## 22. Rich text follow-ups

Not scheduled yet. Left out of phase 23 (rich text with styles, spec 3.17):

- Checklists (an item with a checkbox).
- Options for rendered table resources (choosing columns, hiding the header).
- Relative font sizes.
- **Insert ▸ New table…** in the markup toolbar: open Add table and insert `${#table.key}` on its own line on Add. Today Insert lists the existing tables only. Open: the field may be gone when Add table closes (the textarea editor finishes when the dialog opens; dialog fields would need insert targets like the image store's `ImageInsertTarget`).
- Controls in template cells of a table shown in a text element or a tooltip are inert (they work in textareas). Open: whether text elements should allow them.
