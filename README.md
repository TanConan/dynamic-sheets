# Dynamic Sheets

Build and fill in dynamic sheets – fixed-size pages with freely placed inputs that react to each other through a small template language. Runs entirely in the browser; sheets are stored as `.sheet.json` in the browser, on disk or in Google Drive.

- [docs/spec.md](docs/spec.md) – what the app does today.
- [docs/todo.md](docs/todo.md) – planned features, with what is decided and what is open.

## Roadmap

Work happens in phases: one phase is finished before the next one starts. When a phase is done, its todo section moves into the spec.

### Done

| Phase | Scope                                                                                                                                 | Spec                                                                                                                                                        |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | Foundation: cleanup, dependencies, structure, tokens, i18n, docs                                                                      | [9](docs/spec.md#9-architecture)                                                                                                                            |
| 1     | Script language with tests                                                                                                            | [3](docs/spec.md#3-template-and-expression-language)                                                                                                        |
| 2     | Model (zod, migrations) and `sheet` / `script` stores                                                                                 | [8.1](docs/spec.md#81-file-format), [9.2](docs/spec.md#92-stores-pinia-setup-stores)                                                                        |
| 3     | UI component library                                                                                                                  | [9.1](docs/spec.md#91-folder-structure)                                                                                                                     |
| 4     | Rendering and fill mode                                                                                                               | [2](docs/spec.md#2-modes), [4](docs/spec.md#4-elements)                                                                                                     |
| 5     | Design mode and sheet settings (page size, grid cell size, pages)                                                                     | [5](docs/spec.md#5-layout), [6](docs/spec.md#6-editor-ux)                                                                                                   |
| 6     | History and clipboard                                                                                                                 | [6.6](docs/spec.md#66-undoredo), [6.7](docs/spec.md#67-clipboard-and-shortcuts)                                                                             |
| 7     | Local persistence (draft, browser, disk, recent, autosave)                                                                            | [8](docs/spec.md#8-persistence)                                                                                                                             |
| 8     | Choice element (dropdown, radio, segment), `display` for elements and inline controls, map values                                     | [3.2](docs/spec.md#32-values-and-types), [3.10](docs/spec.md#310-inline-controls), [4.2](docs/spec.md#42-element-types)                                     |
| 9     | Progress bar display for numbers (element and inline)                                                                                 | [3.10](docs/spec.md#310-inline-controls), [4.2](docs/spec.md#42-element-types)                                                                              |
| 10    | Resources dialog with the Variables tab (replaces the Variables dialog), uses of variables, paste dialog for resources                | [6.9](docs/spec.md#69-resources)                                                                                                                            |
| 11    | Colors tab (the palette becomes part of it), undo toast for resources, `ReorderHandle`                                                | [6.9.4](docs/spec.md#694-colors-tab), [6.6](docs/spec.md#66-undoredo)                                                                                       |
| 12    | Resource references `#color.key`, options and `style` for rendered values, element Style field, color uses                            | [3.11](docs/spec.md#311-resource-references), [3.12](docs/spec.md#312-options-of-rendered-values-and-style), [6.9](docs/spec.md#69-resources)               |
| 13    | Settings dialog (Page, Pages, App tabs), themes (sheet in dark mode), element dialog with tabs                                        | [6.5](docs/spec.md#65-dialogs), [6.10](docs/spec.md#610-settings), [7](docs/spec.md#7-theming)                                                              |
| 14    | Icons: built-in and custom icons (Icons tab, Edit icon dialog), `#icon.key` drawn as silhouettes in the text or style color           | [3.11](docs/spec.md#311-resource-references), [6.9.5](docs/spec.md#695-icons-tab)                                                                           |
| 15    | Text markup: italic, background (marker), tag display, one color model, markup toolbar, named textareas keep their markup             | [3.2](docs/spec.md#32-values-and-types), [3.12](docs/spec.md#312-options-of-rendered-values-and-style), [3.13](docs/spec.md#313-markup-toolbar)             |
| 16    | File store, images: Images tab, image element, inline images with width/height/fit, inserting files by drop and paste                 | [3.11](docs/spec.md#311-resource-references), [4.2](docs/spec.md#42-element-types), [6.9.6](docs/spec.md#696-images-tab), [8.4](docs/spec.md#84-file-store) |
| 17    | Tables and lookups: Tables tab, Edit table dialog with grid, CSV import, `#table.key.column[…]` lookups                               | [3.14](docs/spec.md#314-table-lookups), [6.9.7](docs/spec.md#697-tables-tab)                                                                                |
| 18    | Anonymous inline controls, `;` makes every inline control, `verticalAlign` for inline images, pasting a cancelled image link          | [3.10](docs/spec.md#310-inline-controls), [3.11](docs/spec.md#311-resource-references), [3.12](docs/spec.md#312-options-of-rendered-values-and-style)       |
| 19    | Visibility conditions and groups: Visible when of elements and named groups, anonymous and named groups, Groups tab                   | [4.4](docs/spec.md#44-visibility-and-groups), [6.9.8](docs/spec.md#698-groups-tab)                                                                          |
| 20    | Functions and buttons: Functions tab, Edit function dialog with code field, button element, Enabled when for every fillable control   | [3.15](docs/spec.md#315-functions), [4.5](docs/spec.md#45-enabled-when), [6.9.9](docs/spec.md#699-functions-tab)                                            |
| 21    | Number formatting (`decimals`, `sign`, `grouping`, `unit`), live-preview script editor (CodeMirror) for every script field            | [3.12](docs/spec.md#312-options-of-rendered-values-and-style), [3.16](docs/spec.md#316-script-editor-and-live-preview)                                      |
| 22    | Element styling: border, radius, box background and padding, named styles (Styles tab), map merge, shape element with lines           | [3.12](docs/spec.md#312-options-of-rendered-values-and-style), [4.2](docs/spec.md#42-element-types), [6.9.10](docs/spec.md#6910-styles-tab)                 |
| 23    | Rich text with styles: template strings, blocks and lists, built-in styles, markup toolbar for blocks, tables in text, Template cells | [3.13](docs/spec.md#313-markup-toolbar), [3.14](docs/spec.md#314-table-lookups), [3.17](docs/spec.md#317-rich-text-spans-blocks-and-built-in-styles)        |
| 24    | Google Drive: save to and open from Drive (Picker), conflict check, reloading newer versions, account in the settings                 | [8.2](docs/spec.md#82-storage-providers), [8.3](docs/spec.md#83-saving-behavior), [8.5](docs/spec.md#85-google-drive)                                       |

### Next

| Phase | Scope                   | Todo                                          |
| ----- | ----------------------- | --------------------------------------------- |
| 25    | PWA                     | [14](docs/todo.md#14-pwa)                     |
| 26    | More languages          | [17](docs/todo.md#17-more-languages)          |
| 27    | Printing and PDF export | [15](docs/todo.md#15-printing-and-pdf-export) |

## Development

Requires Node 24 and pnpm.

```sh
pnpm install
pnpm dev
```

| Command           | Purpose                         |
| ----------------- | ------------------------------- |
| `pnpm dev`        | Dev server with hot reload      |
| `pnpm test`       | Run unit tests                  |
| `pnpm test:watch` | Unit tests in watch mode        |
| `pnpm type-check` | Type-check with `vue-tsc`       |
| `pnpm lint`       | Lint with oxlint and ESLint     |
| `pnpm format`     | Format with Prettier            |
| `pnpm build`      | Type-check and production build |

Pushes to `main` are tested, built and deployed to GitHub Pages.

### Google Drive setup

Saving to and opening from Google Drive needs a Google Cloud project. The app reads three public values at build time; without them, Drive is hidden everywhere.

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and enable the **Google Drive API** and the **Google Picker API**.
2. Under **Google Auth Platform**, set up the consent screen: user type **External**, the app name and a support email. Under **Data access**, add the scope `https://www.googleapis.com/auth/drive.file` – a non-sensitive scope, so no verification is needed. Under **Audience**, publish the app (while it is in testing, only the listed test users can sign in).
3. Under **Clients**, create an OAuth client of type **Web application**. Add the **Authorized JavaScript origins** the app runs on: `http://localhost:5173` for `pnpm dev` and `https://<user>.github.io` for the deployed app. No redirect URI is needed. Google does not accept IP addresses as origins, so signing in does not work in `pnpm dev:phone` – test Drive on phones with the deployed app.
4. Under **APIs & Services → Credentials**, create an **API key** and restrict it to the Google Picker API and to the same websites (`http://localhost:5173/*`, `https://<user>.github.io/*`).
5. The **app ID** is the project number (project settings).

Put the values into `.env.local` (see `.env.example`) for development, and into the repository's **Actions variables** (Settings → Secrets and variables → Actions → Variables) for the deploy:

| Variable                | Value               |
| ----------------------- | ------------------- |
| `VITE_GOOGLE_CLIENT_ID` | the OAuth client ID |
| `VITE_GOOGLE_API_KEY`   | the API key         |
| `VITE_GOOGLE_APP_ID`    | the project number  |
