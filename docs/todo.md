# Dynamic Sheets – Todo

Planned features that are not part of the app yet. [spec.md](spec.md) describes only what the app does today; when a feature is implemented, its section moves from here into the spec. The order of work is the roadmap in the [README](../README.md#roadmap).

Each section lists what is **decided** and what is still **open**.

## 1. Resources tab

One place for everything a sheet defines besides its pages and elements. It is organized in tabs:

| Tab | Content | Section |
|---|---|---|
| **Variables** | every variable with name, current value or error, and source – the content of today's Variables dialog | 1.1 |
| **Functions** | procedures run by buttons | 12 |
| **Icons** | the built-in icon set, read-only | 4 |
| **Images** | images embedded in the sheet | 5 |
| **Colors** | named colors, including the former palette | 3 |
| **Tables** | value tables for lookups | 7 |
| **Groups** | named groups of elements with a visibility condition | 10 |

Decided:

- **Every resource has a key** – an identifier (`[a-zA-Z_][a-zA-Z0-9_]*`), unique within its tab. The key is how the sheet refers to it (section 2).
- Renaming a key rewrites every reference to it, like renaming a variable (spec 6.5).
- Each resource shows where it is used. Removing a resource that is in use lists its uses first.
- The Variables tab replaces the Variables dialog, so the toolbar needs one button less.
- Icons are read-only at first; adding custom icons stays possible later.
- Images are images only – the sheet does not store arbitrary files.
- The settings are not part of the resources: they keep their own toolbar button (section 11).
- The **Resources** button takes the place of today's Variables button in the toolbar.

Open:

- Dialog or side panel? (A side panel would let the user look at the sheet and the resources at the same time.)
- Clipboard: what happens to resources used by copied elements when they are pasted into another sheet (functions already have a rule in section 12: reuse when equal, add with `_2` otherwise – the same rule could apply to all tabs).
- Undo: is a resource edit one step per dialog session, like the element dialog?

### 1.1 Variables tab

Takes over the Variables dialog (spec 6.5) unchanged: name, current value or error, source, and the button that scrolls to the element (selects it in design mode, highlights it or opens the textarea editor at the declaration in fill mode).

## 2. Resource references

A reference to a resource is written `#tab.key` inside expressions. The tab name decides the **type** of the value, so every reference is checked while editing, like a variable.

```
${#icon.heart} HP: @{hp = 12}
${hp < hp_max / 2 ? #icon.heart_crack : #icon.heart}
${#icon.shield; color: #color.blue}
${#table.spell_slots.slots_2[level: level]}
```

Decided:

- **Tabs and types:** `#icon.key` (type `icon`), `#color.key` (`color`), `#image.key` (`image`), `#table.key` (`table`, only usable in lookups, section 7). `#group.key` is reserved for later.
- Not referenced with `#`: **variables** keep their bare names (`strength`, `@strength` in functions), **functions** are only called from function bodies and chosen in button settings.
- References are values: they can be stored in variables and chosen with conditions (`@{mood_icon = happy ? #icon.smile : #icon.frown}`).
- **`${…}` renders any value**: an icon value renders as the icon, an image value as the image. The template form `#{key}` planned earlier is dropped – there is one rule: `#` is a resource, `${}` renders a value, `@{}` declares a variable.
- **Render options** follow a `;` inside `${…}`, the same syntax as the options of inline controls (spec 3.10): `${value; option, option: expression}`. They drive icon colors (section 4), text markup (section 6) and later number formatting (section 16).
- **No hex color literals** (`#ff0000`): colors are always resources, so they always have a dark variant. A new color is added in the Colors tab.
- `#` has a meaning only inside expressions; `#hashtag` in plain text stays text, so no escape is needed.
- **Errors:** an unknown tab or key is a template error with a span (e.g. `unknownResource`). Using a value of the wrong type (an icon where a color is expected) is a type error.
- **Completion:** after `#` the tabs are offered, after `#color.` the colors with a swatch, after `#icon.` the icons with a preview, after `#table.key.` the columns.
- `==` / `!=` compare references by tab and key.

Open:

- The full list of render options per value type, and which options are errors for which type.
- What a resource value becomes where a template is reduced to plain text (option labels, the value of a named textarea): its key, nothing, or an error?

## 3. Colors

The sheet's colors live in the **Colors** tab. They replace the palette of the sheet settings.

Decided:

- A color has a **key**, a **light value** and a **dark value**. The dark value is derived from the light one (relative color syntax, `oklch(from …)`) and can be overridden.
- Many **standard colors** are predefined (red, orange, yellow, green, blue, purple, …); they have the same value in light and dark.
- The **palette becomes part of it**: `primary`, `accent`, `paper`, `ink` and `border` are ordinary colors that the app uses for the sheet's theme. They cannot be removed.
- `color` is a **value type** in expressions, written as a reference (`#color.red`), so colors can be dynamic: `color: hp < max_hp / 2 ? #color.red : #color.ink`.
- The old `layout.palette` is replaced; no migration before 1.0.0 (see CLAUDE.md).

Open:

- The list of standard colors and their values; can the standard colors be changed or removed?
- Whether a dark value is still derived automatically when the light value is a standard color.
- Contrast warnings when text and background colors are too close.

## 4. Icons

A curated, built-in icon set that works wherever a value can be rendered.

Decided:

- **Icon set:** about 100 icons suited to tabletop sheets (heart, shield, sword, arrows, dice, …), taken from Lucide and game-icons, bundled with the app so they always work offline.
- Each icon has a stable `snake_case` key (`heart`, `shield`, `arrow_up`) and is referenced as `#icon.heart` (section 2).
- The **Icons tab** lists all icons with key and preview, read-only. Custom icons may be added later.
- **Rendering:** an icon is drawn inline at the size of the surrounding text, in its color (`currentColor`) – or in the color of the render option `color`: `${#icon.shield; color: #color.blue}`. Dropdown lists show the icons of their option labels (`ListboxSelect` renders them).
- Works in every template: text and label content, textareas, option labels, the label of buttons (section 12).
- Dialog fields that edit templates get an icon picker that inserts `${#icon.key}` at the caret.

Open:

- The exact list of icons.
- How custom icons would be added (SVG upload? an image used as an icon?).

## 5. Images

Images come in two flavors that share one mechanism: the image element only ever holds a reference to an image, never image data itself.

Decided:

- **Image element:** a new element type that shows one image. Size and position work like every other element (grid cells).
- **Embedded images:** inserting an image file (picking a file, pasting, drag & drop) stores it in the **Images** tab under a key. Embedded images are part of the sheet file, so they travel with it and always work offline.
- **External images:** an `https://…` URL is loaded directly by the browser; nothing is copied into the sheet.
- **Images tab:** lists the embedded images with preview, key and size, and shows which elements use them; unused images can be removed.
- **Offline and broken links:** when an external image cannot be loaded, the element shows a placeholder with a warning instead. Layout, values and scripts are unaffected, and the image appears as soon as it can be loaded again.
- Images can be rendered inline in templates with `${#image.key}`.

Open:

- Is the element's source an expression (`wild_shape ? #image.bear : #image.portrait`)? Are external URLs resources too (an Images entry that links instead of embeds), so every image has a key?
- Size limits and compression for embedded images, supported formats.
- How the image fills its box (contain/cover), size of inline images, alt text.

## 6. Text markup

Make entries stand out at a glance – e.g. telling attacks, bonus actions and reactions apart in a list of actions. Markup uses the render options of `${…}` (section 2) instead of a separate markdown syntax.

```
${"Off-hand attack"; bold, color: #color.orange}
${"Bonus"; tag, color: #color.orange}
${"Opportunity attack"; marker: #color.yellow}
```

Decided:

- Options: **bold**, **italic**, **text color**, **marker** (colored background behind the text) and **tag** (a small colored box with short text, e.g. "Bonus" or "Reaction"). Colors come from the Colors tab.
- Option values are expressions, so markup can be dynamic.
- Works in every template (text, label, textarea, option labels, button labels).

Open:

- Exact option names (`bold`, `italic`, `color`, `marker`, `tag`) and how they combine.
- What markup becomes where a template is reduced to plain text.
- Whether markup of plain text without an expression needs a shorter form than `${"text"; bold}`.

## 7. Tables

Copy value tables from rulebooks and look values up in expressions – e.g. character level to spell slots per spell level, or level to proficiency bonus.

```
Table spell_slots (threshold)
level | slots_1 | slots_2 | slots_3
    1 |       2 |       0 |       0
    3 |       4 |       2 |       0
    5 |       4 |       3 |       2

${#table.spell_slots.slots_2[level: level]}
```

Decided:

- Tables are a resource (**Tables** tab) and **data only** – there is no table element on the sheet.
- A table has **any number of columns**. Columns have keys (identifiers) so references can be checked; a column may have a separate display label (`2nd`).
- **Lookup:** `#table.key.value_column[key_column: expression]` – the value of `value_column` in the row whose `key_column` matches the expression. Key and value column are chosen per lookup, so one table serves several values and can also be looked up backwards (`#table.xp.level[xp: current_xp]`).
- **Matching** is chosen per table:
  - *exact* – the key must occur;
  - *threshold* – the row with the largest key ≤ the value (for the proficiency bonus the rows 1, 5, 9, 13 and 17 suffice).
- A missing key is a regular script error (e.g. `unknownKey`): `?` in fill mode, error badge, and it propagates to dependent values.
- Data is entered in a **grid editor** (edit cells, add and remove rows and columns) or by **CSV import**.

Open:

- Cell types: detected per column or per cell (number, string, boolean)? What about mixed columns?
- Threshold lookup with a value below the smallest key: error?
- CSV import errors: duplicate column names, rows of different length, column names that are no identifiers.

## 8. Anonymous inline controls

An inline control in a textarea without a variable name, when all one needs is a quick checkbox, number or selection.

```
Spell slots: @{false} @{false} @{false}
Arrows: @{12; min: 0, max: 20, buttons}
Armor: @{"light"; options: {light, medium, heavy}}
```

Decided:

- All three kinds exist without a name: checkbox, number and selection, with the same options as named inline controls (spec 3.10; selections with the syntax of section 9.2).
- Only **literal values** (`true`, `3`, `"a"`) can be anonymous. `@{x}` and `@{a + 1}` stay errors; the message points to `${…}` and `@{name = …}`.
- Anonymous values are **local**: they declare no variable and cannot be read, counted or written by functions from anywhere else. Whoever needs that gives them a name.
- Completion offers **both forms**: e.g. "Checkbox" as `@{true}` and "Named checkbox" as `@{… = true}`, likewise for number and selection.

Open:

- The exact wording of the error for `@{x}`.

## 9. Choice element

### 9.1 Merging select and radio group

- `select` and `radio-group` become **one element type** `choice`. How it is shown is its `display`:
  - `dropdown` (today's `select`, the default for new elements),
  - `radio` (today's `radio-group`, with its orientation),
  - `segment` (new: a segmented control on the sheet, like the app's `SegmentedControl`).
- **`display` is the general name** for how an element is shown. Other elements get it the same way later (e.g. the number element gets further displays besides today's dropdown).
- Value and variable stay the same: the key of the chosen option (spec 3.6).
- Only `radio` has an orientation. A segment is always horizontal. Switching the display keeps the stored orientation.
- A choice can be labeled in every display. Clicking the label focuses the chosen option (the first one when none is chosen).
- **Segment on the sheet:** segments of equal width fill the element; the chosen one is filled with the palette's `primary`, the others have the thin sheet control frame. A label that does not fit is truncated with an ellipsis (no wrapping, no scrolling).
- **Configuration dialog:** `display` is a segmented control with icons and labels (Dropdown | Radio | Segment), like today's orientation field; the orientation is shown only for `radio`.
- **New element:** one "Choice" entry in the add menu, display `dropdown`, default name `choice_1`, size 8×2. Switching the display does not change the size.
- No migration (see CLAUDE.md): old files with `select`/`radio-group` and old clipboard contents become invalid.

### 9.2 Inline selections with an options map

Inline selections get the same three displays. Their options move into a required `options` map, the display is chosen with `display`:

```
@{size = "m"; display: "segment", options: {s: "Small", m, l: "Large (" + fee + " EUR)"}}
```

- `options` is **required**. An entry is `key: expression` (the label) or `key` alone, which uses the key as label.
- `display` is optional, default `dropdown`. Its value is a fixed string (`"dropdown"`, `"radio"`, `"segment"`), not an expression; another value is a syntax error that lists the allowed ones. Completion offers them after `display:`.
- Inline radios and segments are always horizontal (they sit in running text); an inline segment is as wide as its content.
- A text value with options but without `options` is a syntax error ("options required"); so are `@{x = "a";}` and an empty `options: {}`. An `options` expression that evaluates to an empty map (`options: empty`) is an evaluation error ("no options"); like other evaluation errors of inline controls, the value is then rendered as plain text.
- **Completion:** the ready-made selection in the `@` list becomes `@{… = "a"; options: {a, b}}`. After the `;` of a text declaration it offers `display:` and `options:`, after `display:` the three displays.
- **Breaking change:** the current form `@{x = "a"; a, b: "Label"}` is no longer valid. No migration (see CLAUDE.md).

### 9.3 Map values

- `map` is a new **value type** (spec 3.2), written as a literal `{key: expression, …}`. It is a general expression, not only syntax of `options`, so later features can use it too. There is no array literal; it can come later when something needs it (loops, picking from a list).
- **Keys** are identifiers or strings in double quotes, never numbers (`"1"` works). A key listed twice is a syntax error. A trailing comma is allowed. Maps keep the order of their entries (dropdowns list options in that order).
- **Shorthand:** `{m}` means `{m: "m"}` – the key as a string, not the value of a variable `m` (unlike JavaScript).
- **Access:** `sizes.s` and `sizes[key]` with any expression that results in a string. A missing key is a regular script error (`unknownKey`, like table lookups in section 7).
- **Rendering:** like the literal, e.g. `{s: "Small", m: "m"}` – a map declared in a textarea (`@{sizes = {…}}`) is no error, and the Variables dialog shows its content. `+` with a string concatenates this rendering, like for every other value.
- **Equality:** `==`/`!=` compare structurally: same keys and equal values, regardless of the order. Other operators do not accept maps.
- **`options` takes any expression with a map result** (e.g. `options: sizes`); another type is an evaluation error. The labels are the rendered values of the entries. Completion of the keys (after `==`/`!=` and inside the value) uses the evaluated map.
- **Completion:** after `sizes.` the keys of the evaluated map are offered.

### 9.4 `display` for checkboxes

- The checkbox's `appearance` becomes `display` (`square` | `circle`), so every element uses the same name.
- Inline checkboxes: `display: "circle"` replaces the switch `circle`; `checkmark` stays a separate option. Completion offers `display:` and `checkmark:` after the `;`, and `"square"` and `"circle"` after `display:`.
- The configuration dialog's appearance field becomes the `display` field.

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
- Clipboard: are groups copied with their elements, and how are key conflicts resolved?
- Printing (section 15): only the current state?

## 11. App settings and themes

- **One settings dialog** with its own toolbar button (not part of the resources, section 1). A **segmented control** switches between two categories:
  - **Sheet** – today's sheet settings, stored in the sheet: page size, grid cell size, pages. The palette moves to the Colors tab (section 3). As today, changes are previewed live and "Done" commits them as one undo step; closing discards them.
  - **App** – user settings in the `settings` store, persisted in the browser, not in the sheet: editor theme and sheet theme, each `system | light | dark` (both dark means everything is dark); autosave on/off; later the language (section 17). They apply **immediately**, are not part of the history and are not discarded when the dialog closes.
- **Autosave** is shown in both places: in the App category and, as today, as a check item in the file menu, so it is quick to find.
- **Sheet in dark mode:** the sheet container uses `color-scheme` and `light-dark()` with the light and dark values of the Colors tab (section 3). Today the sheet always uses the light values.

Open:

- Which category the dialog opens with (always Sheet, or the last one used).
- "Discard changes?" when closing with sheet changes must not suggest that app settings are discarded too.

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

| Statement | Meaning |
|---|---|
| `let name = expression` | declares a local variable, visible in its block |
| `name = expression`, `+=`, `-=`, `*=`, `/=` | assigns a local variable or a `ref` parameter |
| `@name = expression`, `@name += …` | assigns a sheet variable |
| `if (condition) { … } else if (condition) { … } else { … }` | the condition must be a boolean |
| `other_function(argument, …)` | runs another function (functions return no value) |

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

| Setting | Meaning |
|---|---|
| Label | a template: may use `${…}`, including icons, e.g. `${#icon.heart} Heal (${heal_amount})` |
| Function | picked from the list of the sheet's functions |
| Arguments | one field per parameter: a dropdown of the assignable variables for `ref` parameters, an expression field for value parameters |
| Enabled when | optional expression with a boolean result; the button is disabled while it is `false`, e.g. `arrows > 0` |
| Confirmation | optional question; when set, pressing the button asks it in a confirmation dialog before running (e.g. "Take a long rest?") |

- The button stores its function by name and its arguments by parameter name. Renaming the function rewrites the name in every button; a button whose function no longer exists shows an error, like an expression with an unknown variable. When the parameter list changes, a missing argument is an error on the button until it is configured; arguments of removed parameters are dropped.

### 12.6 Renaming, clipboard, file

- **Renaming** (spec 6.5) also covers functions: renaming a sheet variable rewrites `@name` in function bodies and the variable in button arguments and conditions; renaming a function rewrites its calls in other functions and its name in every button; renaming a parameter rewrites it in the body.
- **Clipboard** (spec 6.7): copying a button also copies the functions it uses and the functions those call. When pasting, a function with the same name and the same definition is reused; otherwise the function is added, with a `_2` suffix if the name is taken, and the pasted buttons and calls follow the rename.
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

Richer rendering of numbers than "at most 2 fraction digits", as render options of `${…}` (section 2): e.g. `${gold; decimals: 0}`, a sign like `signed()`, thousands separators, units.

Open: the option names; whether formatting follows the app language (section 17) or is fixed per sheet.

## 17. More languages

- More locale files next to `en.json` (German first), picked up automatically.
- Language setting in the app settings (section 11), defaulting to the browser language.

Open: whether script error messages and the built-in names of standard colors are translated.

## 18. Boxes and dividers

New static elements for structuring a sheet visually:

- **Box:** a frame around an area, with border width, corner radius and optional background – colors from the Colors tab.
- **Divider:** a horizontal or vertical line.

Open: border styles (solid, dashed, double, decorative), whether a box can have a title in its border, and how both render in dark mode.

## 19. Element styling

Every element can be styled individually beyond today's text style (`fontSize`, `fontWeight`, `textAlign`, spec 4.1), so a sheet can set basic visual properties per element.

Decided:

- Basic box properties per element: **border** (width, style, color), **border radius**, **background**, **padding**, **text color**.
- Colors come from the Colors tab (section 3), so every style works in light and dark mode. No free color values.
- Styles are set in the element configuration dialog, in the same place as the text style today.

Open:

- The exact list of properties and their units (grid-friendly mm/pt values or a few presets like thin/medium/thick).
- Do style values accept expressions (`background: hp < 5 ? #color.red : #color.paper`), like the render options of section 2?
- Reusable styles: named styles in the resources (a **Styles** tab) that several elements share, instead of setting the same border on each element.
- Defaults per element type, and whether input elements keep their own frame (`sheet-control-frame`) or it becomes a style.
- Multiple selection: changing a style for all selected elements at once.
- Does this make the box element of section 18 redundant (a text element with a border and no content)?

## 20. Progress bar for numbers

A number can be shown as a progress bar instead of a dropdown – e.g. hit points or ammunition – and changed by dragging its fill.

Decided:

- Number elements and inline number controls get a **display**, like the choice element (section 9): `dropdown` (today's behavior, the default) and `progress`.
  - Element: a setting in the configuration dialog, next to the range fields.
  - Element and inline use the same name `display` as the choice element (section 9): `@{hp = 7; display: "progress", max: 20}`.
- The bar is a native `<input type="range">`, styled as a plain filled bar **without a visible thumb**. Dragging changes the value, tapping a position jumps there, arrow keys step; the value snaps to `step` within `min`…`max`. The fill shows the value relative to `min`…`max`.
- The bar shows **no number**. Whoever wants to see the value writes `${hp}` next to it.
- **Orientation:** horizontal or vertical (filled from the bottom), a setting of the element. Inline bars are always horizontal.
- `min`, `max` and `step` stay the same expressions with the same errors (spec 4.2). A value outside the range is shown as an empty or full bar; the stored value is kept as is (spec 4.3).
- The fallback to `<input type="number">` for more than 1000 values (spec 4.2) does not apply – a range input handles any number of values.
- Own phase right after the choice element, so it takes over the display concept established there.

Open:

- `stepButtons` / `buttons` with a progress bar: −/+ beside the bar, or not available?
- What the bar shows when the range has an error (today the element falls back to its plain value).
- Size of inline bars: a fixed width, or an option like `width`; height relative to the text line.
- Touch: dragging the bar versus scrolling the page (`touch-action`), especially for a vertical bar in a vertically scrolling page.
- Bar color: a fixed accent color at first, later from the Colors tab (section 3) or element styling (section 19) – possibly by expression (red when low)?
- Is there a read-only bar for computed numbers, e.g. as a render option `${hp; display: "progress", max: max_hp}` (section 2), like `${…}` with a boolean result renders a disabled checkbox?
