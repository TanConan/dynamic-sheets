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

## 16. Number formatting

Richer rendering of numbers than "at most 2 fraction digits", as options in the one option system (spec 3.12, `OPTIONS` with `valueTypes: ["number"]`, so they are `optionNotForType` errors on other values). Part of Phase 21, together with live-preview editing (section 20).

Decided:

- **Options** of `${…}` (and of inline number controls, below):
  - `decimals: n` – a fixed number of fraction digits, rounded, trailing zeros kept: `${gold; decimals: 0}` → "12", `${weight; decimals: 2}` → "3.50". It accepts whole numbers from 0 to 10; anything else (negative, fractional, above 10, no number) is an option error, and the number renders as without the option. Without it numbers keep rendering with at most 2 fraction digits, trailing zeros trimmed.
  - `sign` – an explicit sign, the value stays a number: `${bonus; sign}` → "+3", "+0", "-1".
  - `grouping` – thousands separators: `${gold; grouping}` → "12,500".
  - `unit: …` – a unit after the number, separated by a **no-break space** (one rule for text and icons): `${weight; unit: "kg"}` → "3.5 kg", `${gold; unit: #icon.coin}` → "12 ⛁", `unit: "%"` → "12 %". The unit may be a string, an icon or a string with references and markup (`#icon.coin + " gp"`); images are not allowed, like everywhere else (`imageNotJoinable`).
- **`signed(x)` is removed** – the `sign` option replaces it. Sheets that use it get an unknown-function error (no migration before 1.0); the showcase and the completion move to `sign`.
- **Separators follow the app language** (`Intl.NumberFormat` with the vue-i18n locale): every rendered number – with or without options – uses the decimal and grouping separators of the app language, so the same sheet shows "1,234.5" in English and "1.234,5" in German (section 17). Today that is always English. Source text and literals (`3.5` in an expression, maps rendered like their literal) keep their syntax.
- **Number controls** take the options too:
  - Inline number controls: `@{gold = 12500; grouping, unit: #icon.coin}`.
  - The number element gets the same settings as fields in its **Variable** tab: Decimals (empty = automatic), Sign and Grouping (switches), Unit (a **template field**: `kg` or `${#icon.coin}`, with the live preview and the markup toolbar).
  - Every number a control shows is formatted – the dropdown's field and list, the −/+ stepper and the progress bar where it shows numbers. A **focused** number field shows the plain number to type into ("12500") and the formatted one again when it loses focus ("12,500 ⛁"), like the live preview of expressions.

## 17. More languages

- More locale files next to `en.json`, picked up automatically.
- Language setting in the App tab of the settings (spec 6.10), defaulting to the browser language.

Open: whether script error messages and the built-in names of standard colors are translated.

## 18. Boxes and dividers

New static elements for structuring a sheet visually:

- **Box:** a frame around an area, with border width, corner radius and optional background – colors from the Colors tab.
- **Divider:** a horizontal or vertical line.

Open: border styles (solid, dashed, double, decorative), whether a box can have a title in its border, and how both render in dark mode.

## 19. Element styling

Every element can be styled individually beyond today's style map (`color`, `fontSize`, `fontWeight`, `textAlign`, spec 4.1 and 3.12), so a sheet can set basic visual properties per element.

Decided:

- Basic box properties per element: **border** (width, style, color), **border radius**, **background**, **padding**. The text color is `color` (phase 12).
- Colors come from the Colors tab (spec 6.9.4), so every style works in light and dark mode. No free color values.
- The element's **Style** field (an expression with a map result, spec 4.1) carries them: they are further properties of the same `style` map, so style values are expressions and a style can be reused through a variable (`@{card = {borderColor: #color.gray}}`).

Open:

- The exact list of properties and their units (grid-friendly mm/pt values or a few presets like thin/medium/thick).
- Whether a **Styles** tab in the resources is still needed for named styles, now that a variable can hold a style map.
- Defaults per element type, and whether input elements keep their own frame (`sheet-control-frame`) or it becomes a style.
- Multiple selection: changing a style for all selected elements at once.
- Does this make the box element of section 18 redundant (a text element with a border and no content)?
- Contrast warnings (postponed from the Colors tab, spec 6.9.4) when an element's text color and background are too close – in light and dark.

## 20. Live-preview editing

Expressions (`${…}`, `@{…}`) are always shown rendered – in design and fill mode, on the sheet and in the dialogs – and only the expression the cursor is in shows its source. Today design mode and the textarea editor show the source of every expression at once, which makes editing confusing. Part of Phase 21, together with number formatting (section 16).

Decided:

- **Where:**
  - **The sheet's textarea editor** (fill mode): other expressions stay rendered while editing; only the one with the cursor shows its source.
  - **Design mode** renders text, label and textarea like fill mode (the button already does, Phase 20 review). Rendered expressions get a **subtle tint** in design mode, so a designer sees what is dynamic; fill mode shows no tint. The spec's mode table (2) and the overflow badge (measured on what design mode shows) follow.
  - **The template fields of the dialogs** (text and label content, option labels, button label and confirmation, the number element's unit) become the same live-preview editor; a field without the cursor shows everything rendered. Rendered expressions in these fields are **tinted** like in design mode – only the sheet in fill mode shows no tint. In **single-line fields** images and anything taller than the line are scaled down to the line height, so the field keeps its height; multiline fields and the sheet editor show them as on the sheet.
- **Cursor:** an expression shows its source as soon as the cursor **touches** it – at either edge or inside. Arrow keys walk through its source; it renders again when the cursor leaves. A click or tap on a rendered expression puts the cursor into its source (at the clicked place where that maps, else at its end). In fill mode the **first tap** on a textarea that is not being edited does the same: editing starts with the cursor at the tapped place, so a tapped expression shows its source right away (inline controls are still operated, not edited). An unfinished expression (`${foo` without `}`) is text until it is closed.
- **Selection:** expressions **entirely inside** a selection stay rendered and are copied, cut or deleted as a whole; only an expression a selection starts or ends in shows its source. Copying copies the source text.
- **Errors:** an expression with an error always shows its source, marked like today, so problems are visible without searching.
- **Empty renderings:** an expression that renders as nothing (`${""}`, an empty string) shows a small tinted placeholder while editing, which a click enters; outside the editor it stays invisible.
- **Inline controls** inside the editor are rendered but not operable: a tap puts the cursor into their source. Outside the editor a tap still operates them, as today.
- **Markup** (`${"word"; style: …}` from the markup toolbar) behaves like every expression: touching it shows its source. Editing formatted text in place may come in a later phase.
- **Font:** plain text keeps the sheet's font and size while editing, so starting an edit moves nothing; only the expression showing its source uses the monospace code style (tinted like today's highlighted code). Rendered expressions in the editor are drawn by the same components as on the sheet (`RenderedValue`/`PresentedValue`, tags static like in controls).
- **Editor base: CodeMirror 6** (new dependencies: `@codemirror/state`, `@codemirror/view`, `@codemirror/commands` for the history inside a field). Rendered expressions are replace decorations (atomic widgets) rendered by our Vue components. **Every script field** moves to one CodeMirror-based component:
  - template fields with the live preview (sheet editor and dialogs),
  - expression fields (`ƒx`: min/max/step, Visible when, Enabled when, arguments, style expressions, …) with highlighting only – an expression has no rendered parts,
  - the function body (replaces the overlay highlighting of `CodeField`, keeps its editing keys from `code-editing.ts`).
    The completion and the markup toolbar connect to it once (a `TemplateTarget` for CodeMirror); single-line fields stay single-line (Enter does not add a line break); inside a field Ctrl/Cmd+Z undoes typing in the field (CodeMirror's history), as native fields do today. The textarea editor keeps how it starts and ends (tap to edit, applied on leaving, zoom-in on small text, 16 px on touch screens).
