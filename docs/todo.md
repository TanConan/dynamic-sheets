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

## 21. Rich text with styles

Textareas and text elements get **headings, lists, quotes, callouts, separators and tables** without a syntax of their own. Everything that is not plain text is a rendered value with a `style`, as bold and italic are today (spec 3.12, 3.13). **Built-in named styles** (`bold`, `h1`, `bullet1`, …) are seeded like the theme colors, and the markup toolbar only sets and unsets them. There is no Markdown: `- `, `# ` and `**bold**` stay text.

### Template strings

- **Every string literal is a template:** `${…}` and `@{…}` inside `"…"` are evaluated, at any depth and anywhere an expression is allowed: `${"A bullet with @{3;} daggers"; style: #style.bullet1}`, `tooltip: "Costs ${cost} gold"`, `options: {s: "${#icon.sword} Sword"}`. `\${` and `\@{` are a literal `${`/`@{`, as in templates; `\"` and `\\` stay. There is one string syntax – no `'…'`.
- A string may span lines; a newline in it is a line break when rendered.
- **Result:** a string without `${…}`/`@{…}` is a plain string, as today. With them it is a **string with markup**, the type a named textarea's value already has (spec 3.2): text, references and rendered values with their presentation. `+`, `==` and `plainTextRequired` work as for those strings. `+` with references (`#color.red + " Red!"`) stays; `"${#color.red} Red!"` is the same value.
- **Controls** inside a string follow the rules of the field the source is in: they work where controls are allowed (textarea contents, template cells of tables) and stay operable, because a control's value is written to its place in the source; elsewhere `@{…}` is the error it is today. Anonymous controls work in any rendered string.
- **Declarations** (`@{name = …}`, named controls included) count only inside a **wrapper string** – a string that is the whole expression of a `${…}`/`@{…}` in a textarea (`${"Arrows: @{arrows = 12;}"; style: #style.bullet1}`), through any depth of wrappers. A declaration in any other string (a branch of a condition, a map, a variable, an argument) is the error `declarationNotFixed`, so a variable never exists only sometimes.
- **Function bodies:** `${…}` in a string of a body follows the names of bodies (parameters and locals, sheet variables as `@name`); `@{…}` in a body string is an error.
- Uses, renames, completion, locate and the live preview work inside template strings.
- No migration: an existing string containing a literal `${` changes its meaning (allowed before 1.0.0).

### Style properties

New properties in `STYLE_PROPERTIES`:

| Property        | Value                                              | Notes                                                                                                                                                      |
| --------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `underline`     | `true` or `false`                                  | a text property; separate from `strikethrough` so that `#style.underline + #style.strike` keeps both (the map merge is shallow)                            |
| `strikethrough` | `true` or `false`                                  | a text property                                                                                                                                            |
| `block`         | `true` or `false`                                  | makes a rendered value a **block** (lines of its own); see below                                                                                           |
| `marker`        | a string or an icon                                | the marker of a list item. `"1"`, `"a"`, `"A"`, `"i"` and `"I"` are counters; any other string or an icon is drawn as written: `"•"`, `"–"`, `#icon.sword` |
| `markerStart`   | a whole number ≥ 1                                 | where a counter starts (`#style.number1 + {markerStart: 5}`), default 1                                                                                    |
| `indent`        | a whole number ≥ 0                                 | moves the block in by that many grid cells; a marker sits in the last of them                                                                              |
| `borderSides`   | a map of the sides `top`, `end`, `bottom`, `start` | written with the map shorthand: `borderSides: {start, bottom}`. Without it every side is drawn. Elements use it too (a field with only a bottom line)      |

- `borderRadius` rounds only the corners between two drawn sides; `ShapeOutline` draws the open path of the drawn sides.

### Spans, blocks and elements

The same properties style three levels; each level uses what it can and **ignores the rest silently** (as elements do since phase 22):

| Level       | Is                                                    | Uses                                                                                                                                                                                                                                   |
| ----------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Span**    | a rendered value without `block: true`                | the text properties (color, background, font size, weight, style, underline, strikethrough)                                                                                                                                            |
| **Block**   | a rendered value with `block: true`, in a block field | the text properties for its whole text, `textAlign`, the box properties (border with its sides, radius, box background, horizontal padding – vertical padding is ignored so text stays on the grid), `marker`, `markerStart`, `indent` |
| **Element** | the element's Style                                   | as today, plus `underline`, `strikethrough` and `borderSides`; `block`, `marker`, `markerStart` and `indent` are ignored                                                                                                               |

- Only `block: true` makes a block – a box background or a marker never turns a span into a block by accident. A span ignores `textAlign`, the box properties and the list properties. `elementOnlyStyle` is dropped: nothing in a style is an error because of where it is used.
- **Block fields:** textarea contents, the content of text elements, tooltips and the template cells of tables. Every other template field – labels, option labels, button labels and confirmations, the number unit – is inline-only: there a block renders as a span. Tags are always spans.
- **A block breaks around itself:** it always starts and ends a line – text before it on the same source line stays on the line above, text after it starts a new line. The line break written right after it belongs to it and never adds an empty line. Never an error.
- **Nesting:** a block inside a block's string nests inside its box (a quote holding a list). A block inside a span breaks the span around itself.
- **Lists:** a block with a `marker` is a list item: the marker in the last indent cell, the text starting at the indent and wrapping with a hanging indent (line breaks inside the item too). Wide markers (`12.`, `aa.`) may reach to the left of their cell.
- **Counting:** consecutive blocks with the same counter marker and indent count up (1, 2, 3 / a, b, c / i, ii, iii), from `markerStart`. Blocks with a greater indent in between do not interrupt the run; anything else at the same or a lower indent – an empty line too – restarts it. A counter is drawn with a period (`1.`, `a.`).
- **Separator:** an empty block with a bottom border: `${""; style: #style.separator}`. The rule lies on the grid line under the empty line and spans the full width.
- `textAlign` on a block aligns its text; markers stay at the start.
- **Outside the sheet** (dialog fields, tooltips, the Variables tab) an indent cell keeps its relation to the font: the sheet's cell size relative to the 10 pt default font (about 1.4 em with 5 mm cells).
- Runs of list items are drawn as `ul`/`ol` with `li`; every other block is a block element of its own, since a style says how a block looks, not what it is.

### Built-in resources

- **Built-in styles** are seeded into every sheet with fixed keys: listed first in the Styles tab with a "Built-in" mark, their expressions editable, but they cannot be renamed or removed, and their keys cannot be taken by other styles.
- **The same rule for theme colors:** built-in styles and theme colors are one kind of "built-in resource". Both get **Reset to default** in their edit dialog (Edit style, Edit color), and a sheet that lacks one gets it with its default when it is loaded (today a sheet without the theme colors is invalid). A sheet whose own style already has a built-in key keeps that style's expression as the built-in.
- When pasted, built-in resources are never copied: the target sheet has its own (like built-in icons).

| Key                             | Default                                                                           |
| ------------------------------- | --------------------------------------------------------------------------------- |
| `bold`                          | `{fontWeight: "bold"}`                                                            |
| `italic`                        | `{fontStyle: "italic"}`                                                           |
| `underline`                     | `{underline: true}`                                                               |
| `strike`                        | `{strikethrough: true}`                                                           |
| `small`                         | `{fontSize: 8}`                                                                   |
| `h1`, `h2`, `h3`                | `{block: true, fontSize: 16, fontWeight: "bold"}`, 13 pt, 11 pt                   |
| `bullet1`, `bullet2`, `bullet3` | `{block: true, marker: "•", indent: 1}`, `"◦"` with indent 2, `"▪"` with indent 3 |
| `number1`, `number2`, `number3` | `{block: true, marker: "1", indent: 1}`, `"a"` with indent 2, `"i"` with indent 3 |
| `quote`                         | `{block: true, borderSides: {start}, borderWidth: 1, padding: 6}`                 |
| `callout`                       | `{block: true, boxBackground: #color.border, borderRadius: 3, padding: 4}`        |
| `separator`                     | `{block: true, borderSides: {bottom}, borderWidth: 0.5}`                          |

Headings grow their lines to the next half grid line, as every font size does.

### Style sources

- **One source shape** for every place that writes a style: references first, then one literal map – `#style.bold + #style.italic + {color: #color.red}` (each part optional, `""` for none). `src/script/style-source.ts` reads and writes it (today it only knows one `#style.key` before the map); `markup.ts` (the toolbar) and `useStyleFields` (the element's Style tab, Edit style) both build on it. Any other expression disables the fields and buttons as today ("Set by the style expression").
- **Bold, Italic, Underline and Strike are references everywhere:** the toolbar buttons and the fields of the element's Style tab and Edit style add or remove `#style.bold`, `#style.italic`, `#style.underline` and `#style.strike`, so editing a built-in changes everything that uses it. A literal property written by hand (`fontWeight: "bold"`) is no concern of theirs: they neither show it as active nor remove it. Only in Edit style of the built-in itself (`bold`) does its toggle edit the literal property, since a style cannot reference itself.
- **Named styles** in the element's Style tab become a list of toggles (each with its preview) instead of one dropdown: an element may use several (`#style.callout + #style.h2`). The context menu's **Named style ▸** toggles a reference on every selected element (checked when all have it) instead of replacing the style – one undo step.
- Text color, marker and the other properties are written into the literal map, as today.

### Element Style tab and Edit style

- The element's Style tab keeps its groups (Text, Box – with Underline, Strike and the border sides added), only the fields that apply to the element, and the expression below them.
- **Edit style** gets tabs, as bigger dialogs do: key and preview above the tabs, the tabs **Text**, **Box** and **Block** (block switch, marker, marker start, indent), each with the style expression below its fields. Reset to default sits in the footer of built-ins.
- **`StylePreview`** shows a block style as a short sample line with its marker, bar, box or rule, a span style as "Aa" as today.

### Markup toolbar

The toolbar (spec 3.13) becomes the editor for these styles; it writes the source shape above.

- **Block group:** **Block style** ▾ (Normal, Heading 1–3, Quote, Callout), **Bullet list**, **Numbered list**, **Indent**, **Outdent**. They act on whole lines (every line the selection touches). Bullet and Numbered toggle (the other kind switches); Indent and Outdent switch a list item between the levels of its kind (`bullet1` ↔ `bullet2` ↔ `bullet3`) and are disabled elsewhere.
- **Text group:** **Bold**, **Italic**, **Underline**, **Strike** (toggles; Ctrl/Cmd+B, I, U), **Text color**, **Marker**, **Tag**, as today.
- **Styles** ▾: every named style with its preview, the built-ins and the sheet's own, as toggles; a block style acts on whole lines like the block group, a span style on the selection. A style is active when it is referenced.
- **Insert** ▾: **Table** (opens Add table and inserts `${#table.key}` on its own line on Add) and **Separator**.
- **Source** (toggle, Ctrl/Cmd+/): shows the code of the whole field, as the live preview does today, for editing by hand. **Clear markup** as today.
- **Wrapping:** a selection becomes **one template string**, code included: `HP ${hp}` made bold is `${"HP ${hp}"; style: #style.bold}`. This replaces today's per-part wrapping (spec 3.13); a selection that is exactly one value gets the style in that value. A button is active when the value around the selection references its style.
- **Visibility:** in block fields the toolbar is shown the whole time the field is edited, also for a bare caret on a plain line; hidden only while the completion list is open. Inline-only fields keep today's behavior and only the text group (and span styles in Styles).
- **Layout:** one row on wider screens; on phones two rows – the block group, then the text group.

### Editor

- **Wrappers stay hidden:** while the caret is in the text of a template string, its wrapper (`${"` and `"; style: …}`) is not shown – the marker, the bar and the styled text are drawn, and typing goes into the string (a typed `"` is escaped, a typed `${` is code). The Source toggle shows everything. A value's options are only edited in Source mode (or in its source while touched, as today, for values that are no template strings).
- **Backspace** at the start of a block removes its block style (and unwraps the text when nothing else is left).
- **Enter** in a block starts the next one with the same style and moves the rest of the text into it; Enter in an empty one removes it and ends the list. **Shift+Enter** is a line break inside the block (a newline in its string). **Tab / Shift+Tab** in a list item indent and outdent it; elsewhere Tab keeps moving the focus.
- In fill mode, a tap on rich text that is no control starts the textarea editor with the caret at the tapped place, as today (`sourceOffsetAt`). Design mode renders like fill mode.

### Tables

- `#table.key` without a lookup becomes a value of the new type **`table`** (today `tableNeedsLookup`): like an image it can be stored in variables, chosen with conditions and compared by key, but never joined with `+`. `#table.key.column` without `[…]` stays `tableNeedsLookup`.
- **Rendered**, a table is always a block: in a block field it breaks around itself (indented when it sits in a block with `indent`); in an inline-only field it is `tableNotInline` and renders as its source. A named textarea keeps it in its value.
- **Look:** a full grid of 0.5 pt lines in `border` around every cell and around the table, drawn over the row edges so they never add height. The header row shows each column's label (or key), bold. Number columns align to the end, the others to the start. Cells render like values (numbers formatted, yes/no as disabled checkboxes, colors as swatches, icons, images). Columns are as wide as their content, the table never wider than the text box (then cells wrap). A row is a whole number of text lines.
- **Template column type:** next to Text (plain), a column type **Template**: its cells are block fields – `${…}`, `@{…}`, blocks and controls (declarations are `declarationNotFixed` there: a table declares no variables). The Edit table grid edits a template cell with `ScriptInput` (completion, live preview, toolbar), like every script field.
- **Controls in template cells** work in fill mode: a change rewrites the cell in the table resource as one undo step – the first fill action that writes a resource, so the undo toast names the table (with Show). The same table rendered twice shows the same values.
- `#table.key` alone is a use of the table, renamed with it and copied along with copied elements. Completion offers it.

### Named textarea values

- A named textarea's value keeps its blocks. `${notes}` in a block field renders them; in an inline-only field they render as spans. Plain text (accessible names, completion details) writes a list item with its marker (`• Dagger`, `1. Draw`).

### Postponed

- Checklists (an item with a checkbox).
- Options for rendered table resources (choosing columns, hiding the header).
- Relative font sizes.
