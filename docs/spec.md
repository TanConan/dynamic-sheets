# Dynamic Sheets – Specification

Dynamic Sheets is a client-only web app for building and filling in **dynamic sheets**: fixed-size pages (A4, custom, …) with freely placed input elements whose content reacts to other inputs through a small template language. A typical use case is a tabletop RPG character sheet, but nothing in the app is specific to any game.

There is no backend. The app creates, edits, renders and stores `*.sheet.json` files in the browser, on disk or in Google Drive.

## 1. Core concepts

| Term | Meaning |
|---|---|
| **Sheet** | One document: page settings, pages with elements, palette, and the filled-in values. Serialized as a single `*.sheet.json`. |
| **Page** | One physical page. All pages of a sheet share the same size and grid. |
| **Element** | A box on a page grid: static text, label, textarea, number, checkbox, select, or radio group. |
| **Variable** | A named value that can be used in expressions. Declared via `@{name = …}` inside a textarea or by an input element's `name`. |
| **Template** | Text that can contain `${expression}` and `@{name = expression}` parts. |

## 2. Modes

There are exactly two modes, toggled in the toolbar.

- **Design** – build the layout. Raw text with expressions is always visible.
- **Fill** – use the sheet. Templates are rendered; inputs are interactive.

Who may change what:

| Element | Design | Fill |
|---|---|---|
| Text (static) | Raw text visible, edited in the configuration dialog | Rendered only |
| Label | Raw text visible, edited in the configuration dialog | Rendered only |
| Textarea | Raw text visible, **not** editable | Editable (see below) |
| Number / Checkbox / Select / Radio group | Not interactive, configurable | Interactive |

**Textarea editing in fill mode:** tapping/clicking a textarea switches it to its raw text (expressions visible and highlighted) and focuses it. Like every other input it has no extra buttons: the text is applied when the field is left (click/tap elsewhere, Tab) – the native `change` semantics – and the content renders again. Switching to another tab or app does not end the edit.

- Editing is inline on all viewports. If the text would render smaller than 12 px, the view zooms in (at most until the element fills the viewport width) and returns to the previous zoom afterwards. On touch screens the text being edited is always rendered at least 16 px.

## 3. Template and expression language

### 3.1 Template syntax

- `${expression}` – evaluates the expression and renders its value.
- `@{name = expression}` – declares the variable `name` and renders its value. Allowed **only in textareas** (their content is part of the values). Static text, labels and option labels may use `${}` but not `@{}`.
- `@{name = value; option, option: expression, …}` – a declaration with a fixed value can become an **inline control** (see 3.10).
- `\${` and `\@{` render the literal characters.

Example (inventory textarea): `Daggers: @{daggers = 3}` renders `Daggers: 3`. To change the amount, the user edits the text to `@{daggers = 2}`. There is no "default value" concept for declarations – the text *is* the value.

Example (weapon text): `Dagger, piercing: 2D6 + ${strength * 2}` renders `Dagger, piercing: 2D6 + 10` when `strength` is `5`.

### 3.2 Values and types

- Types: `number`, `string`, `boolean`.
- Literals: `12`, `1.5`, `"text"` (double quotes, `\"` and `\\` escapes), `true`, `false`.
- No implicit coercion except `+` with a string operand, which concatenates the rendered values.
- Rendering: numbers with at most 2 fraction digits (trailing zeros trimmed), booleans as `true`/`false`, strings as is. Richer formatting comes later. In fill mode, a boolean in text, labels and textareas is shown as a checkbox (see 3.10); where only text is possible (option labels, the value of a named textarea) it stays `true`/`false`.

### 3.3 Operators (lowest to highest precedence)

| Precedence | Operators | Operand types |
|---|---|---|
| 1 | `? :` (right-associative) | condition must be boolean |
| 2 | `\|\|` | boolean |
| 3 | `&&` | boolean |
| 4 | `==` `!=` | any; strict, values of different types are unequal |
| 5 | `<` `<=` `>` `>=` | number |
| 6 | `+` `-` | number; `+` concatenates if either side is a string |
| 7 | `*` `/` `%` | number; division or modulo by zero is an error |
| 8 | unary `!` `-` | boolean / number |
| 9 | calls, parentheses | |

### 3.4 Built-in functions

`floor(x)`, `ceil(x)`, `round(x)`, `abs(x)`, `min(a, b, …)`, `max(a, b, …)`, `signed(x)` (renders numbers with an explicit sign like a modifier: `+3`, `+0`, `-1`; returns a string).

There are no user-defined functions in expressions and no dice rolling in expressions – dice are rolled in real life. (Planned after the MVP: functions run by buttons, which change values and may use random numbers – see 11.3.)

### 3.5 Identifiers and scope

- Identifiers match `[a-zA-Z_][a-zA-Z0-9_]*` and are case-sensitive.
- Built-in function names and `true`/`false` are reserved.
- All variables live in **one global scope per sheet**. A name may be declared only once – by an element `name` or by an `@{}` declaration. Duplicates are errors.

### 3.6 Variable sources

| Source | Variable type | Value |
|---|---|---|
| `@{name = expr}` in a textarea | type of `expr` | evaluated expression |
| Number element | number | selected number |
| Checkbox element | boolean | checked state |
| Select / radio group element | string | **key** of the selected option |
| Textarea element with a `name` | string | the fully rendered text of the textarea |

Example: `${athletics_proficient ? strength_mod + 2 : strength_mod}`.

### 3.7 Evaluation

- The sheet is evaluated as a whole: all declarations form a **dependency graph**, evaluated in topological order and recomputed reactively when a value changes.
- Cycles (`a = b + 1`, `b = a + 1`) are detected; every variable in the cycle is an error.
- The language is implemented as a hand-written lexer and Pratt parser in `src/script`. **No `eval`, no `Function`** – sheets are shared via Drive and must never execute code.

### 3.8 Errors

Error kinds: syntax error, unknown variable, unknown function, wrong argument count, type error, division by zero, invalid or reserved name, duplicate declaration, cycle, error in a dependency.

Errors are data, not text: each has a `code`, typed `params` and an optional `span` into the template source. The UI translates them via `script.errors.<code>`.

- **Design mode:** the faulty template part is marked red; the message is shown in a tooltip/popover.
- **Fill mode:** a subtle `?` is rendered instead of the value.
- **Configuration dialog:** the problems of the element are listed at the top, and every field that causes one is marked as invalid with the message below it (text, option labels, minimum, maximum, step). A range error belongs to the field that breaks it: "maximum below minimum" to the maximum, "step not positive" to the step.
- In both modes every element with errors shows a red **error badge** with the number of problems in its top-right corner. Tapping/clicking it opens a popover with all messages – this is how errors are read on touch devices, where hover tooltips do not exist.
- An error in one variable propagates as an error to all variables depending on it.
- The **Variables dialog** lists all variables with source, current value and errors.
- **Script field markers:** dialog fields that take script show what they expect at the start of the input. `${}` marks text with embedded expressions (text of text and label elements, option labels): only `${…}` parts are calculated. `ƒx` marks fields that are an expression as a whole (min/max/step of numbers). Tapping or clicking the marker opens a small popover with an explanation, an example and the expected type of the result (`string` for text, `number` for min/max/step); the same text is the field's accessible description.

### 3.9 Autocomplete

Available in every field that takes script: the textarea editor in fill mode, the text of text and label elements, option labels, and min/max/step of numbers.

- **Ctrl+Space** opens the suggestions at any time. The list also opens by itself: right after typing `$` (or `@` in textareas) it offers the braces, and while typing a name inside `${…}` it offers matching names. On touch screens suggestions are tapped.
- **Braces:** accepting `${…}` inserts `${}` with the caret inside and immediately lists the variables; `@{…}` inserts `@{}` for a new declaration.
- **Inside `${…}`** (and after the `=` of `@{name = …}`): all variables with their current value, the built-in functions (inserted as `name()` with the caret between the parentheses) and `true`/`false`. After `==` or `!=` following a select or radio group variable, its option keys are offered as strings (`"express"`).
- **In plain text**, Ctrl+Space lists the braces and the variables; a variable is inserted wrapped as `${name}`, replacing the word before the caret.
- Matches are case-insensitive, names starting with the typed text first. Arrow keys choose, Enter or Tab accepts, Escape closes the list (without closing a dialog).
- **Inline controls** (textareas only): after `@` the list also offers ready-made declarations – `@{… = true}` (checkbox), `@{… = 0; min: 0, max: 10}` (number) and `@{… = "a"; a, b}` (selection) – inserted with the caret where the name goes. After the `;` of a number declaration it lists the options not used yet (`min:`, `max:`, `step:`, `buttons`), after the `;` of a checkbox `circle` and `checkmark: false`; after an option's `:` the usual expression suggestions apply. Ctrl+Space right after a fixed number, boolean or text value offers `; …` to start the option list. Inside the value of a selection (`@{size = "|"; s, m, l}`) its keys are offered, and the keys of inline selections are offered after `==`/`!=` like those of select elements.
- The logic is pure TypeScript (`src/script/completion.ts`); the list is a `CompletionList` popover in the top layer.

### 3.10 Inline controls

A declaration inside a textarea can render as a small control in fill mode, so a value can be changed without editing the text. Operating the control rewrites the value in the textarea text – the text stays the single source of truth.

| Declaration | Rendered in fill mode |
|---|---|
| `@{gift = true}` / `@{gift = false}` | checkbox; `@{gift = true; circle, checkmark: false}` changes its look |
| `@{gift = other}` – any other expression with a boolean result | disabled checkbox showing the result (derived, not editable) |
| `${gift}`, `${total > 100}` – any `${…}` with a boolean result, also in text and label elements | disabled checkbox showing the result |
| `@{amount = 3; min: 0, max: 100, step: 2, buttons}` | number: tapping the number lists all values from `min` to `max` in `step`s; `buttons` adds −/+ |
| `@{shipping = "standard"; standard: "Standard (5 EUR)", express: "Express"}` | selection of the keys, showing their labels |
| `@{amount = 3}`, `@{name = "Bob"}`, other expressions | plain value (as before) |

- **Syntax:** options follow a `;` inside the braces: `@{name = value; entry, entry, …}`. Each entry is `name` or `name: expression`; a name is an identifier or a string in double quotes. A trailing comma is allowed. The value's type decides the control: a number value takes number options, a boolean value checkbox options, a text value takes selection entries. Positional arguments or options after the closing brace are not supported – `@{x = 3} (approx.)` stays plain text.
- **Fixed value:** options require a literal value (`3`, `-3`, `true`, `"a"`). `true`/`false` always render as a checkbox, options only change its look.
- **Checkbox options:** `circle` (round instead of square) and `checkmark` (a checked box shows a checkmark instead of a filled inner square or circle), both booleans that may be written alone (`circle` means `circle: true`). Defaults like the checkbox element: square, with checkmark. Checkboxes from expressions (`@{gift = other}`, `${…}`) always use the defaults.
- **Number options:** `min`, `max`, `step` (expressions with a number result, like the fields of a number element) and `buttons` (shown −/+ buttons; `buttons` alone means `buttons: true`). Missing options use the number element's defaults: `min: 0`, `max: 20`, `step: 1`, no buttons. `@{amount = 3;}` with an empty list is a number control with all defaults. The −/+ buttons step within the range.
- **Selection entries:** `key: label` – the label is an expression whose rendered value is shown (`"Express (" + fee + " EUR)"`); `key` alone uses the key as label. The variable's value is the selected **key** (a string), like for select elements.
- **Errors** (syntax, reported like other template errors): options without a fixed value, unknown option (the message lists the options of that control), an option listed twice, `min`/`max`/`step` without a value. **Evaluation errors:** `min`/`max`/`step` not numbers, maximum below minimum, step not positive, `buttons`, `circle` or `checkmark` not boolean, a selection value that is none of its keys. On an evaluation error the value is still declared and rendered as plain text; the error shows in the element's error badge.
- In design mode and in the textarea editor the declaration is shown as text.

## 4. Elements

### 4.1 Common properties

Every element has:

- `id` – `crypto.randomUUID()`
- `type`
- `x`, `y`, `w`, `h` – integer grid cells, `x`/`y` zero-based from the top left
- `z` – stacking order within the page
- `style` for every element except checkbox: `fontSize` (pt, default 10), `fontWeight` (`regular | bold`), `textAlign` (`start | center | end`)

Elements may overlap. Content that does not fit scrolls inside the element; in design mode an overflowing element shows a warning indicator in its bottom-right corner (measured on what design mode shows, i.e. the raw text).

### 4.2 Element types (MVP)

| Type | Configuration | Value (in `values`) |
|---|---|---|
| `text` | `content` (template, `${}` only) | – |
| `label` | `content` (template, `${}` only), `for` (element id or `null`) | – |
| `textarea` | `name` (`""` = no variable) | raw content (template, `${}` and `@{}`) |
| `number` | `name`, `min`, `max`, `step` (expression strings, defaults `0`, `20`, `1`), `stepButtons` (default `false`) | number |
| `checkbox` | `name`, appearance (square or circle), `checkmark` | boolean |
| `select` | `name`, `options: { id, key, label }[]` (`label` is a template) | selected key |
| `radio-group` | `name`, `options` (same model as `select`), orientation | selected key |

- **Label** renders a real `<label for>`, so the target is named by it. Clicking it in fill mode only **focuses** the target (with a visible focus ring) to show what it belongs to – it never toggles a checkbox, opens a dropdown or starts editing a textarea, because a label looks like empty space and must not change anything by accident. It is positioned independently and does **not** move with its target.
- **Number** renders a dropdown listing every value of the range; its list has a maximum height, scrolls and opens with the current value centered. Optional −/+ buttons (`stepButtons`, off by default) sit left and right of the value as an extra; they are hidden when the element is too narrow for them. Only absurdly large ranges (more than 1000 values) fall back to `<input type="number">` to keep the page responsive.
- **Checkbox** is a native `<input type="checkbox">` styled via `appearance: none`. Checked, it shows a filled inner square or circle; with `checkmark` (on by default) it is filled completely and shows a checkmark instead. Inline checkboxes in textareas share this look.
- `name` is required for number, checkbox, select and radio group, optional for textarea. New input elements get a unique default name (`number_1`, `checkbox_1`, `select_1`, `choice_1`, …) so they work right away.
- Option keys are required and unique within their element; every option also has a stable `id`.
- `min`/`max`/`step` are expressions evaluated with all variables (e.g. `strength * 2`), so ranges can depend on other inputs. Like in templates they may also be written as `${strength * 2}`. They must evaluate to numbers, `max >= min` and `step > 0`; otherwise the element has an error (shown by its error badge) and displays its current value without dropdown and buttons – the value itself is not marked with `?`.

### 4.3 Values and defaults

`values` holds only what the user actually entered. Missing or mistyped values fall back to a default:

| Element | Default value |
|---|---|
| Textarea | `""` |
| Number | the evaluated `min` (`0` if `min` is invalid) |
| Checkbox | `false` |
| Select / radio group | the first option's key, or `""` without options; a stored key that no longer exists also falls back (removing an option also removes its stored value) |

Number values are not clamped to their range in the data; ranges may depend on other variables, and a value outside the current range is kept as is.

Later: image, box/frame, divider.

## 5. Layout

- **Page size** in millimeters: presets A4, A5, Letter, or custom width/height.
- **Grid cell size** in millimeters (default 5 mm). Columns/rows are `floor(page size / cell size)`; leftover space becomes an even page margin.
- **Pages:** `pages[]`, shown stacked vertically. Pages can be added, removed, renamed and reordered in the sheet settings.
- **Page names:** every page has a `name`, shown above it in the editor. A new page gets "Page n" with the next number not taken yet (the first page of a new sheet is "Page 1"). The name is fixed from then on – reordering never renumbers pages – and the user can change it freely. A switch per page (`showName`, on for new pages) controls whether the caption is shown. Without a caption – switched off or an empty name – assistive technology still hears the name, or "Page n" by position when it is empty.
- **Rendering:** each page is a native CSS grid (`grid-template-columns: repeat(var(--columns), var(--cell-size))`), each element sets `grid-area`. TypeScript only converts pointer positions to cells while dragging.
- **Zoom:** 25 %–400 %, relative to the base size: 100 % is the page at actual size (CSS millimeters, i.e. 96 dpi – browsers do not expose the physical pixel density and screen calibration was deliberately left out), or fitted to the viewport width when the viewport is narrower than the page (phones). Every sheet opens at 100 %. "Fit width" in the zoom menu enlarges the page to the viewport width on wide screens. Implemented in CSS: each page is scaled with `scale` inside a frame of the scaled size, so text is always laid out at its real size (line breaks never change with the zoom). CSS `zoom` is not used – Safari resizes text under it (text boosting, minimum font size).
- Ctrl+mouse wheel, trackpad pinch and two-finger pinch on touch screens zoom the sheet (continuously, around the pointer or the fingers) instead of the browser. Browser pinch and double-tap zoom are disabled app-wide (`touch-action: pan-x pan-y`, plus `maximum-scale=1` against the iOS zoom into focused fields), so there is only one zoom and fixed UI never drifts out of view. Ctrl/Cmd + `+` / `-` step through the zoom levels, Ctrl/Cmd + `0` returns to 100 %.
- The app behaves like a native app: long presses and double clicks never select UI or sheet text and do not open the iOS callout. Only inputs and the textarea editor allow text selection.
- Grid lines are not shown permanently. Design mode is marked by a construction-tape frame (yellow/black stripes) around every page instead.
- Labels are vertically centered in their box, all other text starts at the top.
- Fill mode focus order follows position (top-left to bottom-right).
- Default new sheet: A4, 5 mm grid, one page, default palette.

## 6. Editor UX

The editor is the only page. Everything else happens in dialogs, popovers and context menus.

Dropdowns (select and number elements, inline controls, dialog fields) are not native `<select>`s: their list is placed inside the content next to the dropdown, so it scrolls with the page instead of trailing behind it on iOS. It opens below the dropdown, or above it when there is no room, and stays within the visible area. Keyboard: arrows, Home/End, Page Up/Down and typing move through the list, Enter/Space choose, Escape and Tab close it; a tap or click outside closes it, scrolling does not.

### 6.1 Toolbar

Sheet name with its save location, save status and file menu, mode switch (Design/Fill), add element (design mode), undo/redo, sheet settings, variables, app settings, zoom. On narrower screens the toolbar has two rows: the name on the left and the zoom on the right on top; the mode switch on the left and undo/redo, add element, variables and sheet settings on the right below. Segmented controls show only their icons when there is not enough room for their labels; the mode switch shows its labels from 576 px on (like the save status), so it does not change when the buttons next to it change with the mode. Below 340 px the variables and the sheet settings share a menu button (☰), so the toolbar still fits down to 280 px. The sheet name is applied when its field is left (or on Enter), so renaming is one undo step.

### 6.2 Adding elements

The **Add** button opens a popover with the element types. The new element is placed with its default size at the first free spot in the visible area, selected, and its configuration dialog opens.

### 6.3 Selecting and manipulating (design mode)

- Click/tap selects; Shift/Ctrl+click toggles an element in the selection; clicking/tapping empty space clears it. On desktop, dragging on empty space draws a selection rectangle (with Shift/Ctrl it adds to the selection).
- With a mouse, pressing on an element selects it and dragging moves it right away. Dragging a selected element moves the whole selection, handles at corners/edges resize a single selected element – always snapped to the grid. Moves and resizes are previewed and written to the sheet once, when the drag ends (one undo step). Dragging onto another page moves the whole selection to that page: it is previewed there right away and placed on top of that page's elements; ids, names and values stay. In the gap between pages the last page stays the target; returning to the starting page keeps every element on its own page.
- The selection outline and the handles are drawn in a layer above all elements, so overlapping elements never hide them. Touch screens show only the bottom-right handle, larger.
- A single selected element shows a caption above its top-left corner with the type icon, the type and – for input elements – the variable name, so it is clear what the box is.
- Labels and the elements they belong to (`for`) mark each other: selecting a label lightly marks its element, selecting an element lightly marks its labels – with a dashed outline and a faint tint, unless the other side is selected itself.
- While moving or resizing, the grid becomes visible only in a circle around the pointer and fades out towards the edge (radial-gradient mask). It disappears when the drag ends.
- Mobile: swiping on empty space or on an unselected element scrolls natively; only selected elements can be dragged. A second finger cancels the drag (pinch zooms instead).
- Keyboard: elements are focusable in design mode (focusing selects), arrow keys move by one cell (Shift: five cells), Enter opens the configuration, Delete/Backspace deletes, Ctrl/Cmd+D duplicates, Escape cancels a drag or clears the selection.
- Double click/tap on any element opens its configuration dialog. There is no inline editing in design mode – texts and labels are edited in the dialog like every other property.

### 6.4 Context menu

Opened by right click or long press (~500 ms). Built with `popover` and CSS anchor positioning.

- On an element (right click selects it first): Configure…, Add label (input elements), Cut, Copy, Duplicate, Bring to front, Send to back, Delete. Actions apply to the whole selection where it makes sense; Configure… needs a single element.
- On empty space: Add element ▸ (placed at the clicked cell), Paste (placed at the clicked cell), Sheet settings…
- Add element menus (toolbar and context menu) group the types under headings: **Static** (text, label – content is fixed and only edited in design mode) and **Fillable** (textarea and the input elements – their values are filled in).
- **Duplicate** copies the elements together with their filled-in values (the copy looks like the original), one cell down and right – further while that spot is taken by an element of the same size, like pasting; variable names get a `_2` (`_3`, …) suffix when they are taken (by any variable, including declarations in textareas). The same goes for `@{}` declarations inside copied textareas (`@{damage = 3}` becomes `@{damage_2 = 3}`). References between the duplicated elements follow the renames (duplicating `a` and a text with `${a * 2}` gives `a_2` and `${a_2 * 2}`); references to variables that were not duplicated stay. Labels duplicated together with their target point to the copy.
- **Add label** places a label left of the element (or above it when there is no room), pre-filled with the variable name, selects it and opens its configuration dialog.

### 6.5 Dialogs

All configuration happens in modal `<dialog>`s (styled as a bottom sheet on small viewports): element configuration, sheet settings (page size, grid, pages, palette), variables overview, open/save, app settings.

- On small viewports the bottom sheet grows with its content up to the bottom edge of the app header (CSS anchor positioning on the toolbar), never above it. Only the body scrolls; header and footer stay put. On open the dialog itself is focused, not its first button.
- Field labels in dialogs only name their fields (for assistive technology too): clicking a label does nothing – no focus, no toggled checkbox, no opened dropdown. The layout makes clear which label belongs to which field. iOS Safari still focuses the field of a tapped label; that browser default is accepted. On touch screens checkboxes and switches get a larger invisible hit area of their own instead.
- **Done applies, closing discards:** changes in the element configuration and the sheet settings are shown on the sheet right away (live preview, including errors), but only "Done" keeps them. Closing the dialog any other way (X, Escape, click outside) with changes asks "Discard changes?" – "Discard" restores the sheet as it was when the dialog opened, "Keep editing" returns to the dialog. Without changes the dialog simply closes. For a newly added element the dialog remembers the sheet from before the element was added, so discarding removes it again. "Delete" in the element dialog is applied immediately. The variables overview is read-only and closes without asking.
- **Element configuration:** problems of the element, content and "label for" (text, label), variable name with validation (input elements, optional for textareas), min/max/step expressions (number), appearance and checkmark (checkbox), options with key and label template, reorder and remove (select, radio group), orientation (radio group), text style, position and size in cells. "Delete" removes the element.
- **Renaming:** variable names and option keys are applied when their field is left (or on Enter), and only when they are valid – while typing the field shows the problem, an invalid value snaps back to the stored one. A rename updates every reference: renaming a variable rewrites its identifiers in all expressions (texts, labels, option labels, min/max/step and textarea contents, including inline control options); renaming an option key updates the stored value and every `variable == "key"` / `!=` comparison with that variable. References are only rewritten while the old name has exactly one definition, so ambiguous names never steal references. Templates with syntax errors are only rewritten in their valid parts.
- **Sheet settings:** size preset (A4, A5, US Letter, custom) and orientation, width/height in mm, grid cell size in mm, pages (reorder, add, remove – removing a page with elements asks first), palette colors. Page size and cell size apply when the field is left, so intermediate values while typing never squeeze the layout.
- **Variables:** every variable with name, current value or error, and source. A button scrolls to its element: in design mode it selects it; in fill mode the element lights up briefly, and a variable declared inside a textarea opens the textarea's editor with the caret right after the declared value (`@{name = value|}`). The variable of a named textarea itself only lights up, like every other element.

### 6.6 Undo/redo

One timeline for everything – a dialog session that ends with "Done" is a single step – layout changes and value changes alike, independent of the current mode. Undoing never switches the mode (in fill mode one may see an element move back). Snapshot based, 100 steps: every user action commits a step explicitly when it is finished, so what belongs to one action is one step no matter how long it takes.

- Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z and Ctrl+Y redo; the toolbar has buttons for both. Inside text fields (including the textarea editor) the shortcuts keep their native meaning for the text.
- A step is recorded after every change: all changes made by one action form one step (a drag, a paste, a textarea edit, a toggled checkbox). While an editing dialog is open nothing is recorded; "Done" records the whole session as one step, discarding records nothing.
- **Merging:** the same action on the same target repeated within 2 s of the previous one joins its step: moving the same selection (arrow keys or dragging), resizing the same element, changing the value of the same element or inline control. Different actions always stay separate steps. A merged step that ends where it started (a checkbox toggled twice) disappears.
- Undoing while the textarea editor is open applies the edit first, then undoes it.
- A new change after undoing drops the steps that could be redone. Opening another sheet starts a new timeline.

### 6.7 Clipboard and shortcuts

Ctrl/Cmd+C, X, V, D and Delete for elements in design mode; the context menu offers the same actions (on phones it is the only way).

- Copying writes the selected elements and their filled-in values to the system clipboard as JSON (`{ "format": "dynamic-sheet-elements", "version": 1, "elements": [...], "values": { "<elementId>": … } }`), so they can be pasted into other sheets. Cut copies and then deletes.
- Pasting creates new elements like Duplicate does: new ids, values carried over, `_2` suffixes for taken names (element names and textarea declarations), references inside the pasted group follow the renames, labels pasted together with their target point to the copy. A label whose target is not part of the paste keeps it if that element exists in the sheet, otherwise it points to nothing. Pasted elements are placed on top and selected; text that is not a list of elements is ignored.
- **Placement** (the group keeps its arrangement and stays inside the page):
  - From the context menu: the group's top-left corner at the clicked cell.
  - Ctrl+V with the mouse over a page: the group's top-left corner at the cell under the mouse.
  - Otherwise: on the most visible page at the copied position. If elements of the same size already sit exactly there (the originals), the group moves one cell down and right until the spot is free, so pasting repeatedly cascades. If the copied position is not in view, the group goes to the top-left of the visible area.
- Ctrl+V uses the browser's `paste` event, which needs no permission. The context menu reads the clipboard with `navigator.clipboard.readText()`; the browser may ask for permission (Chrome) or show its own paste button (Safari).

### 6.8 Toasts

Runtime messages that need no answer (e.g. a sheet that could not be opened) appear as **toasts**: at the top of the screen on phones (where dialogs are bottom sheets), at the bottom center on larger screens. A toast has a message, an optional icon and a tone that sets its background (`neutral`, `primary`, `success`, `warning`, `danger`; errors use `danger` with an alert icon). It disappears after 6 s or when closed (✕); at most three are shown, and a repeated message replaces the earlier one. Toasts stay above open dialogs, but everything outside a modal dialog is inert, so while one is open a toast can only time out.

## 7. Theming

- **User settings** (persisted in the browser, not in the sheet): autosave on/off (8.3); editor theme and sheet theme, each `system | light | dark`. Both dark means everything is dark.
- **Sheet palette** (stored in the sheet): a few base colors – `primary`, `accent`, `paper`, `ink`, `border`. Dark variants are derived automatically with relative color syntax (`oklch(from …)`) and applied via `light-dark()` / `color-scheme` on the sheet container; each dark variant can be overridden manually. Example: a vampire character uses a red primary.
- No per-element colors in the MVP.
- Editor tokens are CSS custom properties (`src/assets/styles/_tokens.scss`).

## 8. Persistence

### 8.1 File format

```json
{
  "format": "dynamic-sheet",
  "version": 1,
  "name": "Order form",
  "layout": {
    "page": { "width": 210, "height": 297 },
    "grid": { "cellSize": 5 },
    "palette": { "primary": "#4f46e5", "accent": "…", "paper": "…", "ink": "…", "border": "…" },
    "pages": [{ "id": "…", "name": "Page 1", "showName": true, "elements": [{ "id": "…", "type": "number", "x": 2, "y": 4, "w": 3, "h": 2, "z": 0, "name": "quantity", "min": "1", "max": "20", "step": "1", "stepButtons": false, "style": { "fontSize": 10, "fontWeight": "regular", "textAlign": "start" } }] }]
  },
  "values": { "<elementId>": 5 }
}
```

- `values` is keyed by element id, so renaming a variable keeps its value.
- All element, page and option ids must be unique within the file.
- Palette colors are `#rrggbb` hex values: `{ "light": "#…", "dark"?: "#…" }`.
- Schemas, validation and inferred types are defined with **zod**. Loading runs a migration chain from the file's `version` to the current one, then validates.
- File extension: `.sheet.json`.

### 8.2 Storage providers

All providers implement the same interface (open, save, save as).

| Provider | Technology |
|---|---|
| Browser | IndexedDB via `idb-keyval` (one record per sheet: id, name, text, last use) |
| Disk | File System Access API (`showOpenFilePicker`, `showSaveFilePicker`, Chromium only); the file handle is kept in IndexedDB to reopen recent files (after a permission prompt). Without the API (Safari, Firefox) "Open file…" uses a file input and the opened sheet becomes the draft; there is no disk location there. |
| Google Drive | See 8.4 |

### 8.3 Saving behavior

- **Start:** the app reopens the last sheet. A browser sheet opens right away. A file opens right away when the browser still grants access; otherwise the sheet area shows a prompt ("Open “Name” again?") with **Open file** (asks for permission – browsers only allow that after a click), **Other sheet…** and **New sheet**. When the last sheet cannot be found, the draft is restored, or an empty A4 sheet opens with status **Not saved**.
- **Draft:** until the user picks a location, the sheet is silently kept as the **draft** in IndexedDB (written 2 s after the last commit) and restored on reload. There is only one draft; an empty, never edited sheet leaves no draft.
- **Leaving a draft:** opening another sheet or creating a new one while the draft was edited asks "Save the current sheet?" with **Save…**, **Discard** and **Cancel** (closing the dialog cancels).
- **Saving:** Save (when the sheet has no location yet) and Save as… ask where to save: **In this browser** (immediately, named after the sheet) or **As a file** (the system save dialog; only with the File System Access API). From then on **autosave** writes 2 s after the last commit (6.6) – also after undo and redo; a commit made while writing is saved right after. Only committed state is ever written (draft and autosave alike): changes in an open dialog are saved only after "Done", and a reload in between drops them. Leaving a sheet writes pending changes first; when that fails (status `Could not save`, e.g. the file access was revoked), it asks "Save the changes?" with **Save** (tries again, asking for permission), **Discard** and **Cancel** instead of dropping the changes. With **autosave off**, commits only mark the sheet `Unsaved changes`; Save (or clicking the status) writes it, leaving it asks "Save the changes?" (Save, Discard, Cancel), and turning autosave on again saves pending changes. Drafts are kept either way.
- **Status** next to the sheet name: `Not saved` (draft), `Saved`, `Unsaved changes`, `Saving…`, `Could not save`. On phones only its icon is shown. While there is something to save, clicking it saves. A file whose access was revoked cannot be autosaved (`Could not save`); saving by hand asks for permission again. Between the name and the status an icon shows where the sheet is saved (globe: in this browser, file: as a file); a draft has none.
- **File menu** (next to the status): New sheet (Alt/⌥+N – Ctrl/Cmd+N is reserved by the browsers for a new window; ignored while typing in a text field, where ⌥N types characters on a Mac), Open… (Ctrl/Cmd+O), Save (Ctrl/Cmd+S), Save as… (Ctrl/Cmd+Shift+S), **Autosave** (a check item, on by default, a user setting), **Download a copy**. Downloading works in every browser and is not a location: the sheet stays where it is. The shortcuts do nothing while a dialog is open (the browser's own save/open is still suppressed).
- **Open dialog:** **Open file…** and one **Recent** list with all sheets stored in this browser and the recently opened files (at most 20), sorted by last use, each with its location and date. A segmented control filters the list: **All**, **Browser**, **Disk** (shown only where files can be opened; later Google Drive). New sheet is only in the file menu. Browser sheets can be deleted (after a confirmation), files removed from the list; the open sheet is marked and cannot be removed. Errors while opening (missing sheet, no permission, unreadable or invalid file), also from the reopen prompt, are shown as an error toast (6.8); the current sheet and the dialog stay as they are.
- **Closing the tab** (`beforeunload`) warns only while a change has not been written yet (pending draft or autosave, saving, error) or is not committed yet (an open dialog with changes). When the page is hidden, pending writes are flushed.
- Only one sheet is open at a time. The last opened location, the recent files and the editor mode (Design/Fill) are persisted (`pinia-plugin-persistedstate`, validated with zod when read).

### 8.4 Google Drive

- The user sees the usual "Sign in with Google / allow Dynamic Sheets to access …" consent.
- Auth via Google Identity Services token client (script from Google, not an npm package); REST calls via plain `fetch` against Drive API v3.
- Scope `drive.file`: the app only sees files it created or the user explicitly opened with it. Non-sensitive scope, no Google verification process.
- The **Google Picker** is used to open files and to choose the target folder on save – the user decides where files go.
- No backend means no refresh token: after ~1 h a new token is requested, usually silently.
- A Google Cloud project with an OAuth client ID is required; setup steps are documented in phase 9.
- Later: `?drive=<fileId>` links to open a shared sheet directly.

## 9. PWA

Installable and usable offline via `vite-plugin-pwa`.

## 10. Architecture

### 10.1 Folder structure

```
src/
  components/
    ui/          reusable component library (AppDialog, IconButton, SegmentedControl, PopoverMenu, ContextMenu, form fields, …)
    sheet/       page and element renderers
    dialogs/     feature dialogs
    toolbar/
  script/        lexer, parser, evaluator, dependency graph, inline controls, completion – pure TypeScript, no Vue
  model/         zod schemas, inferred types, defaults, migrations
  persistence/   storage providers
  stores/
  composables/
  i18n/          vue-i18n setup and locales/*.json
  assets/styles/
```

### 10.2 Stores (Pinia setup stores)

| Store | Responsibility | Persisted |
|---|---|---|
| `sheet` | the document: layout, pages, elements, palette, values; mutations only; serializable | as the sheet file |
| `script` | evaluation of the sheet: variables, values, errors, dependency graph (derived) | no |
| `editor` | mode, zoom, inline-edit state, fill actions (values, sheet name) | mode (`localStorage`) |
| `design` | selection, move/resize gestures with preview, design actions (add, duplicate, paste, restack, delete) | no |
| `dialog` | which dialog is open | no |
| `toast` | the toasts shown, with their timers | no |
| `settings` | user settings (autosave) | `localStorage` |
| `history` | undo/redo timeline; the actions of `design`, `editor` and `dialog` commit its steps | no |
| `persistence` | current location, save status, autosave, draft, open/save flows | draft in IndexedDB |
| `google-auth` | token and sign-in state | no |
| `recent` | the last opened location and the recently opened files | yes |
| `settings` | editor/sheet theme, later language | yes |

### 10.3 Libraries

Runtime: `vue`, `pinia`, `pinia-plugin-persistedstate`, `@vueuse/core`, `@vueuse/components`, `@vueuse/integrations`, `idb-keyval`, `vue-i18n`, `zod`.
Build/dev: `vite`, `unplugin-icons` with `@iconify-json/lucide` and `@iconify-json/logos`, `vitest`, `vite-plugin-qrcode` and `@vitejs/plugin-basic-ssl` (`pnpm dev:phone`: HTTPS dev server with QR code for testing on phones), `vite-plugin-pwa` (phase 10), plus the existing lint/format tooling.

### 10.4 Internationalization

All user-visible text goes through `vue-i18n` keys. Locale files live in `src/i18n/locales/*.json` and are picked up automatically; currently only `en.json` exists.

## 11. Roadmap

| Phase | Scope | Status |
|---|---|---|
| 0 | Foundation: cleanup, dependencies, structure, tokens, i18n, docs | done |
| 1 | Script language with tests | done |
| 2 | Model (zod v1, migrations) and `sheet` / `script` stores | done |
| 3 | UI component library | done |
| 4 | Rendering and fill mode | done |
| 5 | Design mode, including the sheet settings dialog where the user sets page size and the **grid cell size** (default 5 mm, freely adjustable) | done |
| 6 | History and clipboard | done |
| 7 | Local persistence (draft, browser, disk, recent, autosave) | done |
| 8 | Theming | open |
| 9 | Google Drive | open |
| 10 | PWA | open |

The **MVP is complete after phase 10**.

Later: images, icons, functions and buttons, boxes/dividers, PDF export and printing, `?drive=` links, text formatting (markdown-lite), number formatting, more languages.

### 11.1 After the MVP: images

Images come in two flavors that share one mechanism: the image element only ever holds a **URL**.

- **Image element:** its single source property is a URL. The sheet renders whatever the URL points to; the element never stores image data itself. Size and position work like every other element (grid cells).
- **External images:** an `https://…` URL is loaded directly by the browser. Nothing is copied into the sheet, so the sheet file stays small.
- **Embedded images:** inserting an image file (picking a file, pasting, drag & drop) stores the file in the sheet's new **Resources** tab and fills the element's URL with an internal URL that points there (resolved by the app's own routing, e.g. `resource:<id>`). Embedded images are part of the sheet file, so they travel with it (disk, Drive) and always work offline.
- **Resources tab:** lists the sheet's embedded files with preview, name and size, and shows which elements use them; unused files can be removed.
- **Offline and broken links:** when an external image cannot be loaded – offline, or the link is dead – the element shows a placeholder with an offline/unavailable warning instead. Nothing else breaks: layout, values and scripts are unaffected, and the image appears as soon as it can be loaded again.
- **To decide later:** the exact internal URL scheme, size limits and compression for embedded files, supported formats, how the image fills its box (contain/cover), and alt text for accessibility.

### 11.2 After the images: icons

A small, built-in icon set that works everywhere text does.

- **Icon set:** a curated list of about 100 icons suited to tabletop sheets (heart, shield, sword, arrows, dice, …), taken from Lucide and game-icons. Each icon has a stable `snake_case` key (`heart`, `shield`, `arrow_up`). The icons are bundled with the app, so they always work offline; there is no way to add custom icons (images cover that).
- **Syntax:** `#{key}` is part of the template syntax next to `${}` and `@{}` and works in **every template**: text and label content, textareas, option labels of select and radio group elements, and the label of the button element (11.3). `\#{` renders the literal characters.
- **Rendering:** an icon is drawn inline at the size of the surrounding text and in its color (`currentColor`), so it follows the text style and the theme. Dropdown lists show the icons of their option labels, since they are rendered by the app (`ListboxSelect`).
- **Errors:** an unknown key is a template error (`unknownIcon`) with a span, reported like other template errors.
- **Editing:** after `#{` the completion lists the icon keys with a preview of each icon. Dialog fields that edit templates (content, option labels, button label) get an icon picker that inserts `#{key}` at the caret.
- **To decide later:** the exact list of icons, and what an icon becomes where a template is reduced to plain text (the value of a named textarea).

### 11.3 After the images: functions and buttons

Functions are named procedures, written by the sheet author, that **change values** of the sheet. They run only when a **button element** is pressed in fill mode – never while the sheet is evaluated. Expressions stay pure: user functions cannot be called from `${}` or `@{}`, and the built-in functions of 3.4 are unaffected. Functions change values only, never the layout or the configuration of elements.

Example: a sheet declares `HP: @{health = 12}` in a textarea and has a button "Take 3 damage" that runs `take_damage(health, 3)`:

```
function take_damage(ref target, amount) {
  target -= amount
  if (target <= 0) {
    target = 0
    @unconscious = true
  }
}
```

Pressing the button rewrites the textarea text to `HP: @{health = 9}`.

#### Language

A small statement language in the style of JavaScript/C, built on the expression language (3.2–3.4): the same literals, operators, types and built-in functions. One statement per line.

| Statement | Meaning |
|---|---|
| `let name = expression` | declares a local variable, visible in its block |
| `name = expression`, `+=`, `-=`, `*=`, `/=` | assigns a local variable or a `ref` parameter |
| `@name = expression`, `@name += …` | assigns a sheet variable |
| `if (condition) { … } else if (condition) { … } else { … }` | the condition must be a boolean |
| `other_function(argument, …)` | runs another function (functions return no value) |

- **Names:** `@name` always means a **sheet variable** – for reading (`let total = @strength_mod + bonus`) and for writing. Names without `@` are only parameters and local variables. Nothing shadows anything, and a function shows at a glance what it reads from and writes to the sheet.
- **Assignable sheet variables:** only values that can also be changed by hand – number, checkbox, select and radio group elements, and declarations with a fixed value in textareas (`@{health = 3}`, the same as inline controls in 3.10). Assigning a computed declaration (`@{max_hp = con * 2}`), a named textarea or an unknown variable is an error. Writing a declaration rewrites its literal in the textarea text; writing an element sets its stored value.
- **Types when writing:** the new value must have the type of the current one (number, boolean, string). A select or radio group only accepts one of its keys. Numbers are not clamped to a range, like stored values (4.3).
- **Random numbers:** `random(min, max)` returns a random integer between `min` and `max` (both included). It is available only inside functions – expressions stay deterministic – and the result is usually stored in a variable shown on the sheet, e.g. `@last_roll = random(1, 20) + @attack_bonus`.
- **No loops** for now, and no return values. There is no other output than changed values: results that should be seen are written to a variable on the sheet.

#### Parameters

- A parameter list like `(ref target, amount)` has two kinds of parameters:
  - **Value parameters** (`amount`) receive a value. The argument can be any expression, evaluated when the button is pressed (`3`, `@level * 2`, `"fire"`). Assigning a value parameter is an error.
  - **Reference parameters** (`ref target`) stand for an assignable sheet variable: reading `target` reads that variable, assigning `target` writes it. The argument must name an assignable sheet variable, or – when one function calls another – a `ref` parameter of the calling function.
- Parameters are untyped; type errors show up when the function runs.
- `@name` and reference parameters do the same thing; a reference parameter makes a function reusable for several variables (`decrease(health, 1)`, `decrease(arrows, 1)`).

#### Running

- **When:** a function runs when its button is pressed in fill mode. In design mode pressing a button selects it, like every element.
- **Sequential:** statements run in order, and every assignment is visible to the following statements right away – including values derived from it (the dependency graph is evaluated again on the function's working copy).
- **All or nothing:** a function runs on a working copy of the values. Only when it finishes without an error are all changes applied at once, as **one undo step**. On an error nothing changes.
- **Calls:** functions may call other functions. Direct and indirect recursion is detected while editing and is an error, so a function always ends.
- **Errors while editing** (shown in the function editor like template errors, and as an error badge on every button that uses the function): syntax errors, unknown sheet variables, parameters or functions, assigning something that is not assignable, wrong argument counts, recursion.
- **Errors while running** (type errors, division by zero, a value that is none of a select's keys): nothing changes, the button shakes briefly and a short message names the function, the line and the error.

#### Resources tab: functions

- The Resources tab (11.1) gets a **Functions** section: a list of the sheet's functions, each with its own editor and its own errors. Functions can be added, removed (when buttons use a function, they are listed first) and renamed.
- **Editor:** the author never types the frame `function …(…) { … }`. It is shown greyed out; the editable parts are a **name** field, a **parameter list** field (`ref target, amount`) and the **body**, a code field indented one level between the greyed-out braces. The body has syntax highlighting and completion: `@` lists the sheet variables (assignable ones first when assigning), plain names list parameters, locals and functions.
- **Names:** a function is identified by its name alone, like a variable – there is no separate id. Names are identifiers, unique among the functions and not reserved (built-in functions, `true`, `false`, `let`, `if`, `else`, `ref`, `function`). Functions have their own namespace, separate from variables, because they are only called as statements. A new name is applied like a variable name (6.4): only when it is valid and not taken, so two functions never share a name.

#### Button element

A new element type `button`, rendered as a native `<button>`. It has no name and no value; it is not a variable source.

| Setting | Meaning |
|---|---|
| Label | a template: may use `${…}` and icons `#{…}` (11.2), e.g. `#{heart} Heal (${heal_amount})` |
| Function | picked from the list of the sheet's functions |
| Arguments | one field per parameter: a dropdown of the assignable variables for `ref` parameters, an expression field for value parameters |
| Enabled when | optional expression (normal expression syntax, without `@`) with a boolean result; the button is disabled while it is `false`, e.g. `arrows > 0` |
| Confirmation | optional question; when set, pressing the button asks it in a confirmation dialog before running (e.g. "Take a long rest?") |

- The button stores its function by name and its arguments by parameter name. Renaming the function rewrites the name in every button (see below); a button whose function no longer exists shows an error, like an expression with an unknown variable. When the parameter list changes, a missing argument is an error on the button until it is configured; arguments of removed parameters are dropped.

#### Renaming, clipboard, file

- **Renaming** (6.4) also covers functions: renaming a sheet variable rewrites `@name` in function bodies and the variable in button arguments and conditions; renaming a function rewrites its calls in other functions and its name in every button; renaming a parameter rewrites it in the body.
- **Clipboard** (6.7): copying a button also copies the functions it uses and the functions those call. When pasting, a function with the same name and the same definition is reused; otherwise the function is added, with a `_2` suffix if the name is taken, and the pasted buttons and calls follow the rename.
- **File:** the sheet gets a `functions` list (`{ name, params: { name, ref }[], body }`), migrated like every other format change (8.1).

#### To decide later

Loops (with a limit on iterations), comments in function bodies, a limit on executed statements, descriptions for functions shown in the button dialog, and how comfortable the body editor is on phones.
