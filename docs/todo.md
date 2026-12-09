# Dynamic Sheets – Todo

Planned features that are not part of the app yet. [spec.md](spec.md) describes only what the app does today; when a feature is implemented, its section moves from here into the spec. The order of work is the roadmap in the [README](../README.md#roadmap).

Each section lists what is **decided** and what is still **open**.

## 1. Resources tab

The Resources dialog with its Variables, Icons, Images and Colors tabs, the uses of variables and the paste dialog exist (spec 6.9). The other tabs are there as placeholders ("Not yet implemented"); later phases fill them:

| Tab           | Content                                              | Section |
| ------------- | ---------------------------------------------------- | ------- |
| **Functions** | procedures run by buttons                            | 12      |
| **Tables**    | value tables for lookups                             | 7       |
| **Groups**    | named groups of elements with a visibility condition | 10      |

Decided for every new tab:

- **Every resource has a key** – an identifier (`[a-zA-Z_][a-zA-Z0-9_]*`), unique within its tab. The key is how the sheet refers to it (`#tab.key`, spec 3.11).
- Renaming a key rewrites every reference to it, like renaming a variable (spec 6.5).
- Each resource shows where it is used, with the tree and locate buttons of the Variables tab (spec 6.9.2). Removing a resource that is in use lists its uses first.
- The search in the dialog header filters every tab with `fuzzySearch` (spec 6.9), on its key at least; which other texts a tab matches is settled with the tab.
- The settings are not part of the resources: they have their own toolbar button (spec 6.10).
- A tab whose resources can be pasted registers a `ResourceKind` in `RESOURCE_KINDS` (spec 6.9.3) and, where it has one, a preview component in `resourceTabInfo`. Copied elements carry the resources they reference and pasted ones follow the renames (spec 6.9.3): a new tab's `ResourceKind` names its reference tab.
- Every change in a tab is an undo step of its own, and undoing it shows the undo toast with the tab's resource name ("Color red restored", spec 6.6) – a new tab adds its `undoToast.subject`, `undoToast.count` (and `undoToast.order` when it can be reordered) messages. Lists that can be reordered use `ReorderHandle` (spec 6.6). The tab marks its rows with `data-highlight-key`, so the toast's Show can highlight a row (spec 6.9).

## 7. Tables

Copy value tables from rulebooks and look values up in expressions – e.g. character level to spell slots per spell level, or level to proficiency bonus.

```
Table spell_slots (threshold)
level | slots_1 (1st) | slots_2 (2nd) | slots_3 (3rd)
    1 |             2 |               |
    3 |             4 |             2 |
    5 |             4 |             3 |             2

${#table.spell_slots.slots_2[level: level]}
${#table.proficiency.bonus[level]}
@{slots = #table.spell_slots[level: level]}  →  {level: 5, slots_1: 4, slots_2: 3, slots_3: 2}
```

Decided:

**Model**

- Tables are a resource (**Tables** tab) and **data only** – there is no table element on the sheet. The generic rules of todo 1 apply (key, uses, renames, search, `ResourceKind`, undo toast, highlight).
- A table has a **key**, a **matching** (Exact or Threshold, below), any number of **columns** and any number of **rows**.
- A column has a **key** (an identifier, unique within the table), an optional **label** (any text, e.g. `2nd`; shown in the grid header and the completion) and a **type**: Number, Text, Yes/No, Color, Icon or Image.
- A **cell** holds a value of its column's type or is **empty** – every column type allows empty cells, Yes/No included. Only plain values: numbers, text, `true`/`false`, and in Color, Icon and Image columns the key of a resource of that tab – no expressions. Empty is not the same as `""`, `0` or `false`: those are values, an empty cell has none.
- **References in cells** (Color, Icon, Image columns) are uses of the resource like references in expressions (spec 6.9.2; the place reads like "Table `spell_slots`, column `icon`"), are renamed with it, and travel along when a table is pasted (the indirect resources of spec 6.9.3). Removing a used resource asks first as always; the cell keeps the now unknown key – marked invalid in the grid, an error on lookup.
- File format (own decision): `resources.tables`, each `{ key, matching: "exact" | "threshold", columns: [{ key, label?, type }], rows: [[cell, …], …] }`, a cell a number, string, boolean or `null` (empty); a reference cell stores the resource key. Only valid typed values are stored (see Grid editor).

**Lookup**

- `#table.key.value_column[key_column: expression]` – the value of `value_column` in the row whose `key_column` matches the expression. Key and value column are chosen per lookup, so one table serves several values and can also be looked up backwards (`#table.xp.level[xp: current_xp]`). `[expression]` without a key column looks in the **first column**.
- `#table.key[key_column: expression]` (or `[expression]`) – the **whole row as a map** of column key → value (`slots.slots_2`). Empty cells are left out of the map, so reading one is the usual `unknownKey`.
- The result has the column's type: number, string, boolean, or a color, icon or image reference.
- **Matching** is chosen per table:
  - _exact_ – strict like `==`: text is case-sensitive, `3` ≠ `"3"`;
  - _threshold_ – the row with the largest key ≤ the value (for the proficiency bonus the rows 1, 5, 9, 13 and 17 suffice). It needs a Number key column and a number value, otherwise a type error. The order of the rows does not matter for finding the largest key.
- **Several matching rows:** the first from the top wins (for threshold: the first of the rows with the largest key). Never an error – the row order decides. Rows with an empty key cell never match.
- **Errors** (regular script errors: `?` in fill mode, error badge, propagated to dependent values; codes are own decisions): no matching row – a missing exact key or a value below the smallest threshold key – is `noTableRow`; looking up an empty cell `emptyTableCell`; an unknown table `unknownResource` (like other tabs); an unknown column `unknownTableColumn` (span on the column). `#table.key` or `#table.key.column` without `[…]` is an error too (own decision: a table is not a value, only its lookups are).
- **Completion** (own decision): after `#table.` the tables, after `#table.key.` its columns (with their labels), and after `[` the columns as `column: `.
- **Renaming** a table key or a column key rewrites every reference on Save – `#table.old…`, `.old_column` and `[old_column: …]` – as one undo step. Map access on a row map (`slots.slots_2`) is not touched, like other access keys.
- **Moving or removing the first column** keeps the meaning of lookups without a key column: on Save they are rewritten to name the old first column (`[level]` → `[level: level]`), like a rename, so moving columns never changes a result. If that column was removed, they become errors (and count as its uses, below).
- **Removing a used column:** when Save removes columns that lookups use (`.column`, `[column: …]`, or the default first column), it asks first like removing a used resource – a confirmation lists their uses (the uses tree with locate buttons); "Save anyway" saves, and those lookups become `unknownTableColumn` errors.

**Tables tab**

- A row per table: table icon, key, size ("4 columns · 5 rows"), matching (Exact/Threshold) and the uses (tree). Tables are reorderable with `ReorderHandle`. The search matches the key, the column keys and the column labels. Unknown tables (referenced but missing) are listed in their own group like unknown colors (`UnknownResourceGroup`, add or rename). "Add table" below the list.
- A press on a row opens the **Edit table** dialog: key, matching (Exact/Threshold) and the grid, **Remove** (asks first when the table is used). Like Edit color/icon/image it has **Save/Cancel** (`useEditedResource`): the grid is a draft, Save applies everything as one undo step, Cancel drops it.
- **Pasting** (own decision): the `ResourceKind` of tables (reference tab `table`) previews a table by its size; two tables have the same content when matching, columns (key, label, type) and cells are equal. Copied tables carry the resources their reference cells use.
- **Add table** opens the dialog with the first free key (`table`, `table_2`, …), Exact matching, the Number columns `key` and `value` and 3 rows (prefilled with `0`, below).

**Grid editor**

- Everything happens in the grid – no tabs in the dialog. The **header row** shows each column's label (or its key without one) and a horizontal `ReorderHandle` (below).
- A press on a header opens the **Edit column** dialog, a small dialog on top (like Edit image on top of Resources): key (checked live with `keyProblem` – "There already is a column named …"), label and type (`ListboxSelect`). Changing the type says what it does before it is applied ("3 cells do not fit Number and will be marked"). It edits the table's draft directly – no Save of its own, "Done" closes it; only Save or Cancel of Edit table decide. A key problem disables that Save.
- Each **row** starts with a `ReorderHandle` and ends with a remove button; "Add row" below the grid (an empty-looking table needs an obvious start). There is no "Add column" button – columns are inserted from the context menu.
- **Horizontal `ReorderHandle`:** `ReorderHandle` gets an orientation (`vertical` by default, as today; `horizontal` for columns) instead of a second component. Horizontal, it shows Move left / Move right buttons with a mouse or trackpad and a grip (`grip-horizontal`) with a coarse pointer; the grip moves its item with ArrowLeft / ArrowRight, announces the move like today, and the drag (`useReorderDrag` with an axis) follows the finger sideways, slides the other items aside and scrolls the container at its left and right edges. The header cells are the marked items (`data-reorder-item`); the whole column – header and cells – follows the drag and moves on drop.
- **Cells are plain text fields:** Tab/Shift+Tab move right/left (native), Enter and ↑/↓ move down/up a row, Enter in the last row adds a row. Yes/No cells are checkboxes; Color, Icon and Image cells take a key with completion and show its swatch, silhouette or thumbnail. The header row and the first column stay visible while the grid scrolls (sideways on phones).
- **Prefilled values:** cells the grid creates (new rows, new columns, a new table) start with the empty value of their type – `0` in Number, `""` in Text, `false` (unchecked) in Yes/No – and empty in Color, Icon and Image columns. Erasing the text of a Number cell makes it `0` again (when the field is left); an erased Text cell is the text `""`.
- **Empty cells** show a muted "—" placeholder in their field (a Text cell with `""` shows nothing); typing gives them a value. An empty Yes/No cell is the native indeterminate checkbox (a dash in the box); a click makes it checked (`true`).
- **Context menu:** right click on a cell, or a long press (~500 ms) on phones, opens one menu for the whole grid (`useContextMenuTrigger`, like the sheet's context menu, spec 6.4), in three groups: **Delete value** (the cell becomes empty); **Insert row above**, **Insert row below**, **Remove row**; **Edit column…**, **Insert column left**, **Insert column right** (a Text column `column_n`), **Remove column**. On a header it shows only the column group. So every action is reachable by a long press on any cell, without hitting the thin header row.
- **Invalid cells:** changing a column's type keeps every cell's text; cells that do not fit (`1o` in a Number column, an unknown key in an Icon column) are marked with the reason, and **Save is disabled** until they are fixed or emptied. A cell that became invalid later (its resource was removed) is marked when the dialog opens.
- Numbers typed in the grid are written with a dot (`1.5`).

**CSV import**

- "Import CSV" in the dialog takes a **file** or **text pasted** into a field; the delimiter (comma, semicolon, tab) is detected. Importing **replaces the whole grid** (Cancel brings the old one back).
- The **first row is always the header:** its texts become the column labels, the keys are derived from them with `keyFromName` (`2nd` → `column_2nd`, duplicates get `_2`, an empty header `column_3`).
- **Rows of different length:** shorter rows get empty cells at the end, a longer row adds columns (`column_5`, …). Nothing is refused – the result is visible in the grid before Save.
- **Types are detected per column:** Number when every non-empty cell is a number, Yes/No when every non-empty cell is `true`/`false`/`yes`/`no` (case ignored; own decision), otherwise Text. Reference columns are never detected. Empty CSV cells and cells that are only a dash (`-`, `–`, `—`) become empty cells in every column type – a gap in a book table means "no value"; the prefilled values are only for cells the grid creates. A **decimal comma** (`1,5`) is a number only in semicolon-separated CSV (the usual German export).
- **Pasting into the grid:** cells copied from a spreadsheet (tab-separated) and pasted into a cell fill the cells from that one on, adding rows and columns as needed (new columns get their type detected like on import, and empty or dash-only pasted cells become empty).

## 8. Anonymous inline controls

An inline control in a textarea without a variable name, when all one needs is a quick checkbox, number or selection.

```
Spell slots: @{false} @{false} @{false}
Arrows: @{12; min: 0, max: 20, buttons}
Armor: @{"light"; options: {light, medium, heavy}}
```

Decided:

- All three kinds exist without a name: checkbox, number and selection, with the same options as named inline controls (spec 3.10, including `display` and the `options` map).
- Only **literal values** (`true`, `3`, `"a"`) can be anonymous. `@{x}` and `@{a + 1}` stay errors; the message points to `${…}` and `@{name = …}`.
- Anonymous values are **local**: they declare no variable and cannot be read, counted or written by functions from anywhere else. Whoever needs that gives them a name.
- Completion offers **both forms**: e.g. "Checkbox" as `@{true}` and "Named checkbox" as `@{… = true}`, likewise for number and selection.

Open:

- The exact wording of the error for `@{x}`.

## 10. Visibility and groups

Switch parts of the sheet in fill mode – e.g. tabs "Attacks | Spells | Notes" on the same area, controlled by a choice element shown as `segment`. There is no accordion element: collapsing is covered by visibility.

### 10.1 Visibility condition

- **Every element** and **every named group** may have an optional **visible when** expression with a boolean result: `tab == "spells"`, `wild_shape`, `level >= 3`.
- An element in a group is visible only when **both** its own condition and the group's are `true`.
- Hidden means **not shown only**: variables of hidden elements still exist, keep their values and are evaluated as usual. Switching a tab never changes a calculation.

### 10.2 Groups

- **Anonymous groups** (no key) only move several elements together.
- **Named groups** live in the **Groups** tab and may have a visibility condition.
- Groups can also be created in design mode, and elements added to or removed from them there.
- A group holds any number of elements. **An element belongs to at most one group**, and groups are **flat** (no groups in groups).

Open:

- **Design mode UX:** elements of different tabs usually overlap. How are they selected and edited? Ideas: switch the controlling values in design mode too, assign new elements to the "current" group, a badge showing the group, a "show everything" switch.
- Selecting a group by click (whole group or single element?), an outline around the group, group/ungroup in the context menu and with shortcuts (Ctrl+G).
- Groups across pages?
- Hidden elements with errors: does their error badge count, and how are they found?
- Labels whose `for` element is hidden.
- Clipboard: are groups copied with their elements? Key conflicts follow the paste dialog (spec 6.9.3).
- Printing (section 15): only the current state?

## 12. Functions and buttons

Functions are named procedures, written by the sheet author, that **change values** of the sheet. They run only when a **button element** is pressed in fill mode – never while the sheet is evaluated. Expressions stay pure: user functions cannot be called from `${}` or `@{}`, and the built-in functions are unaffected. Functions change values only, never the layout or the configuration of elements.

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

### 12.1 Language

A small statement language in the style of JavaScript/C, built on the expression language (spec 3.2–3.4): the same literals, operators, types and built-in functions. One statement per line.

| Statement                                                   | Meaning                                           |
| ----------------------------------------------------------- | ------------------------------------------------- |
| `let name = expression`                                     | declares a local variable, visible in its block   |
| `name = expression`, `+=`, `-=`, `*=`, `/=`                 | assigns a local variable or a `ref` parameter     |
| `@name = expression`, `@name += …`                          | assigns a sheet variable                          |
| `if (condition) { … } else if (condition) { … } else { … }` | the condition must be a boolean                   |
| `other_function(argument, …)`                               | runs another function (functions return no value) |

- **Names:** `@name` always means a **sheet variable** – for reading (`let total = @strength_mod + bonus`) and for writing. Names without `@` are only parameters and local variables. Nothing shadows anything, and a function shows at a glance what it reads from and writes to the sheet.
- **Assignable sheet variables:** only values that can also be changed by hand – number, checkbox and choice elements, and declarations with a fixed value in textareas (`@{health = 3}`, the same as inline controls in spec 3.10). Assigning a computed declaration (`@{max_hp = con * 2}`), a named textarea or an unknown variable is an error. Writing a declaration rewrites its literal in the textarea text; writing an element sets its stored value.
- **Types when writing:** the new value must have the type of the current one (number, boolean, string). A choice only accepts one of its keys. Numbers are not clamped to a range, like stored values (spec 4.3).
- **Random numbers:** `random(min, max)` returns a random integer between `min` and `max` (both included). It is available only inside functions – expressions stay deterministic – and the result is usually stored in a variable shown on the sheet, e.g. `@last_roll = random(1, 20) + @attack_bonus`.
- **No loops** for now, and no return values. There is no other output than changed values: results that should be seen are written to a variable on the sheet.

### 12.2 Parameters

- A parameter list like `(ref target, amount)` has two kinds of parameters:
  - **Value parameters** (`amount`) receive a value. The argument can be any expression, evaluated when the button is pressed (`3`, `@level * 2`, `"fire"`). Assigning a value parameter is an error.
  - **Reference parameters** (`ref target`) stand for an assignable sheet variable: reading `target` reads that variable, assigning `target` writes it. The argument must name an assignable sheet variable, or – when one function calls another – a `ref` parameter of the calling function.
- Parameters are untyped; type errors show up when the function runs.
- `@name` and reference parameters do the same thing; a reference parameter makes a function reusable for several variables (`decrease(health, 1)`, `decrease(arrows, 1)`).

### 12.3 Running

- **When:** a function runs when its button is pressed in fill mode. In design mode pressing a button selects it, like every element.
- **Sequential:** statements run in order, and every assignment is visible to the following statements right away – including values derived from it (the dependency graph is evaluated again on the function's working copy).
- **All or nothing:** a function runs on a working copy of the values. Only when it finishes without an error are all changes applied at once, as **one undo step**. On an error nothing changes.
- **Calls:** functions may call other functions. Direct and indirect recursion is detected while editing and is an error, so a function always ends.
- **Errors while editing** (shown in the function editor like template errors, and as an error badge on every button that uses the function): syntax errors, unknown sheet variables, parameters or functions, assigning something that is not assignable, wrong argument counts, recursion.
- **Errors while running** (type errors, division by zero, a value that is none of a choice's keys): nothing changes, the button shakes briefly and a short message names the function, the line and the error.

### 12.4 Functions tab

- The **Functions** tab of the resources (section 1) lists the sheet's functions, each with its own editor and its own errors. Functions can be added, removed (when buttons use a function, they are listed first) and renamed.
- **Editor:** the author never types the frame `function …(…) { … }`. It is shown greyed out; the editable parts are a **name** field, a **parameter list** field (`ref target, amount`) and the **body**, a code field indented one level between the greyed-out braces. The body has syntax highlighting and completion: `@` lists the sheet variables (assignable ones first when assigning), plain names list parameters, locals and functions.
- **Names:** the function's key is its name. Names are identifiers, unique among the functions and not reserved (built-in functions, `true`, `false`, `let`, `if`, `else`, `ref`, `function`). Functions have their own namespace, separate from variables, because they are only called as statements. A new name is applied like a variable name (spec 6.5): only when it is valid and not taken.

### 12.5 Button element

A new element type `button`, rendered as a native `<button>`. It has no name and no value; it is not a variable source.

| Setting      | Meaning                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Label        | a template: may use `${…}`, including icons, e.g. `${#icon.heart} Heal (${heal_amount})`                                       |
| Function     | picked from the list of the sheet's functions                                                                                  |
| Arguments    | one field per parameter: a dropdown of the assignable variables for `ref` parameters, an expression field for value parameters |
| Enabled when | optional expression with a boolean result; the button is disabled while it is `false`, e.g. `arrows > 0`                       |
| Confirmation | optional question; when set, pressing the button asks it in a confirmation dialog before running (e.g. "Take a long rest?")    |

- The button stores its function by name and its arguments by parameter name. Renaming the function rewrites the name in every button; a button whose function no longer exists shows an error, like an expression with an unknown variable. When the parameter list changes, a missing argument is an error on the button until it is configured; arguments of removed parameters are dropped.

### 12.6 Renaming, clipboard, file

- **Renaming** (spec 6.5) also covers functions: renaming a sheet variable rewrites `@name` in function bodies and the variable in button arguments and conditions; renaming a function rewrites its calls in other functions and its name in every button; renaming a parameter rewrites it in the body.
- **Clipboard** (spec 6.7): copying a button also copies the functions it uses and the functions those call; pasting follows the paste dialog (spec 6.9.3).
- **File:** the sheet gets a `functions` list (`{ name, params: { name, ref }[], body }`), no migration before 1.0.0 (see CLAUDE.md).

### 12.7 Open

Loops (with a limit on iterations), comments in function bodies, a limit on executed statements, descriptions for functions shown in the button dialog, and how comfortable the body editor is on phones.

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

Open: hidden elements (section 10) – print the current state only, or offer all tabs; how scrolling content that does not fit its element is printed; light colors only, even in dark mode.

## 16. Number formatting

Richer rendering of numbers than "at most 2 fraction digits", as options of `${…}` in the one option system (spec 3.12): e.g. `${gold; decimals: 0}`, a sign like `signed()`, thousands separators, units.

Open: the option names; whether formatting follows the app language (section 17) or is fixed per sheet.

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
