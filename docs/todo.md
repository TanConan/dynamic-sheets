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

## 21. Improved markdown

Textareas and text elements get **blocks** – lists, quotes, indented lines, tables and separators – written as Markdown-like line prefixes. Bold, italic, colors, marker and tags stay the `style` option written by the markup toolbar (spec 3.13): there is no inline Markdown (`**bold**` stays text). Table resources (spec 6.9.7) can be rendered as whole tables.

### Fields

- **Block fields:** the content of textareas and text elements, and tooltips (which render the blocks of their value, see below). Every other template field – labels, option labels, button labels and confirmations, the number unit – stays inline-only.
- Blocks are detected on the **source lines** of the template, never on rendered text: a value whose text starts with `- ` does not become a list item. A line break inside `${…}`/`@{…}` does not start a new line.
- **Every newline stays a line break** (no Markdown joining of lines), and a blank line is one empty line – no extra gaps between blocks, so everything stays on the grid.

### Lists

- **Bullets:** `- `, `* ` and `+ ` at a line start make a bullet item. The written marker chooses the glyph, on every level: `-` •, `*` ▪, `+` ◦.
- **Ordered:** `1. ` counts with digits, `a. ` with lowercase letters, `A. ` with uppercase letters (… z, aa, ab, …). No roman numerals. The marker must be followed by a space.
- **Counted automatically:** the first item's marker is the start (`5.` starts at 5, `c.` at c), the following items count up whatever is written. A list is a run of items of the same kind (digits, lowercase, uppercase) on the same indentation; nested lines, continuation lines and blank lines between them don't end it, any other line on that indentation does (a bullet, a plain line, a table, a separator).
- **Nesting:** a level is 2 spaces of indentation (an odd space is rounded down, a pasted tab counts as one level). Any list kind may nest in any other.
- **Continuation:** a line indented to an item's text level (without a prefix of its own) continues that item, hanging under its text.
- **Indented lines:** a line indented with spaces that continues no item is an indented paragraph of that level (the same mechanism).

### Quotes

- `> ` at a line start makes a quote: indented by one level with a thin vertical bar (0.5 pt, `border`) in that indentation.
- After `> ` the line is parsed again: quotes may contain lists (`> - item`, `> 1. step`), nested quotes (`> > `, one bar per level), tables and separators. A quote is a container with a bar.

### Separators

- A line of only `---` (3 or more dashes, spaces around allowed) is a separator: a 0.5 pt line in `border` across the full width of the text box. It takes one line of height and is centered in it, so the text after it stays on the grid. Separators always span the full width, whatever the text alignment.

### Tables

- **Syntax:** consecutive lines starting with `|` form a table; a trailing `|` is optional. A row of `|---|` cells right after the first row makes that row the **header** (bold); `:--`, `:-:` and `--:` set a column's alignment (start, center, end). Without that row the table has no header. A `|---|` row anywhere else is an ordinary row.
- **Uneven rows:** the table has as many columns as its widest row; shorter rows get empty cells (with their lines). An alignment row with fewer entries leaves the remaining columns at their default alignment. No error.
- **Cells** hold any inline content: text, `${…}` and `@{…}`, inline controls included (operable in fill mode as everywhere). A `|` inside `${…}`/`@{…}` (`a || b`) never splits cells; `\|` is a literal bar in text. A cell is one source line; long content wraps.
- **Width:** columns are as wide as their content; the table is as wide as its columns, but never wider than the text box – then cells wrap (like an HTML table with `width: auto; max-width: 100%`).
- **Look:** a full grid – 0.5 pt lines in `border` around every cell and around the table. The lines are fixed (no new style properties; the element's `borderColor` does not apply). The element's text style (color, font size, bold, …) applies to the text in the cells as usual.
- **Grid:** cells have horizontal padding only. A row is as high as its tallest cell's lines, so every row is a whole number of text lines and text after the table stays on the grid. The cell lines are drawn over the row edges (like the inset control frame) and never add height; text in a cell sits exactly like text outside it.

### Indentation and alignment

- **One grid cell per level:** every level – a list marker, a quote bar, 2 spaces of indentation – takes one grid cell (5 mm by default). The text of a top-level list item starts one cell in, with its marker in that cell; a nested item's marker sits where its parent's text starts. So list text lines up with the grid horizontally too. Wide markers (`12.`, `aa.`) may extend to the left of their cell.
- **Outside the sheet** (the content field in the element dialog, tooltips, the Variables tab) a level keeps the same relation: the sheet's cell size relative to the 10 pt default font (about 1.4 em with 5 mm cells), so these places look like the sheet.
- **`textAlign`** (center, end) aligns the text inside list items, quotes and table cells without an explicit `:` alignment; markers stay at the start of their item. A table narrower than the box is placed by it (centered with `center`).

### Escaping

- A backslash before a block prefix at a line start makes it text: `\- `, `\3. `, `\a. `, `\> `, `\---`, `\|` render without the backslash. Inside a table row `\|` is a literal bar. A backslash anywhere else stays a backslash, as today (besides `\${` and `\@{`).

### Named textarea values

- A named textarea's value (a string with markup, spec 3.2) **keeps its blocks** (lists, quotes, tables, separators). `${notes}` alone on its line in a block field renders them as blocks, indented to that line's level. Within running text (a table cell counts as running text) and in inline-only fields every block line becomes one line of text with its glyph (`• Dagger`, `1. Draw`) and a table row its cells separated by spaces. Tooltips render the blocks.
- `==` compares the block structure too. Plain text (accessible names, completion details) uses the flattened lines. The Variables tab shows the value rendered, with its blocks.

### Table resources as values

- `#table.key` without a lookup becomes a value of the new type **`table`** (today `tableNeedsLookup`): like `#image.key` it can be stored in variables, chosen with conditions (`wild ? #table.beast : #table.human`), kept in maps and compared by key, but never joined with `+` (like images). Lookups stay as they are; `#table.key.column` without `[…]` stays `tableNeedsLookup`.
- **Rendered,** a table value is the whole table, as a block: `${#table.key}` (or a variable holding a table) alone on its line in a block field, indented to the line's level (e.g. under a list item), and as the whole value of a tooltip (never wider than it, like an image). With other text on the line, or in an inline-only field, it is an evaluation error (`tableNotInline`) and renders as its source. A named textarea keeps it as a block in its value.
- **Look:** like a Markdown table, with the same full grid. The header row shows each column's label (or its key when it has none), bold. Number columns align to the end, the others to the start. Cells render like values: numbers formatted (app locale), Yes/No as disabled checkboxes, colors as swatches, icons as silhouettes, images inline; empty cells stay blank. No options (column choice, hiding the header) in this phase.
- `#table.key` alone is a use of the table (no column), renamed with it and copied along with copied elements like lookups. Completion offers `#table.key` without a lookup too.

### Editor

- **Live preview** (spec 3.16): block prefixes are rendered unless touched, like expressions – `- `, `1. `, `> `, `---` show as their glyph, number, bar or rule; a line the cursor or selection touches shows its prefix as source. A Markdown table renders as a table while the cursor is outside it and shows all its source lines while it is inside. Indentation and line heights stay identical, so nothing jumps. A tap on a rendered table puts the cursor into the source of the tapped cell.
- **Enter** in a list item starts the next item with the same marker kind (next number or letter, same indentation); Enter in an empty item removes its marker and ends the list. The same for quotes (`> `).
- **Tab / Shift+Tab** in a list item, quote or indented line indent and outdent by one level (2 spaces). Elsewhere Tab keeps moving the focus, as today.
- **Tables:** Tab / Shift+Tab move to the next / previous cell. Enter at the end of a filled row adds an empty row with the same number of cells; Enter in an empty row (all cells empty) removes it and leaves a plain line after the table; Enter inside a cell just breaks the line (which ends the row there). The table source is never reformatted (no auto-aligned pipes – the source is shown in the proportional sheet font, so padding would not line up anyway).
- **Markup toolbar** (spec 3.13), in block fields only, after the markup buttons and separated from them: **Bullet list** and **Numbered list** (toggle `- ` / `1. ` on the selected lines; pressing again removes it, the other one switches the kind), **Indent** and **Outdent** (for touch screens without Tab), **Quote** (toggles `> `) and an **Insert** menu with **Table** (a 2 × 2 skeleton with a header) and **Separator** (`---` on its own line).
- In block fields the toolbar also appears for a bare caret in a list item, quote, indented line or table row, so the block buttons work with one tap; on plain lines it stays hidden as today.

### Fill mode and design mode

- Inline controls in lists, quotes and tables work as everywhere. A tap on block content that is no control starts the textarea editor with the caret at the tapped place (`sourceOffsetAt`, markers included).
- Design mode renders blocks like fill mode.
- Blocks are drawn with the semantic elements (`ul`/`ol`/`li`, `blockquote`, `hr`, `table` with `th`/`td`).

### Postponed

- Headings and checklists (`- [ ]` with inline checkboxes).
- Options for rendered table resources (choosing columns, hiding the header).
