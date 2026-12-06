# Dynamic Sheets – Todo

Planned features that are not part of the app yet. [spec.md](spec.md) describes only what the app does today; when a feature is implemented, its section moves from here into the spec. The order of work is the roadmap in the [README](../README.md#roadmap).

Each section lists what is **decided** and what is still **open**.

## 1. Resources tab

The Resources dialog with its Variables and Colors tabs, the uses of variables and the paste dialog exist (spec 6.9). The other tabs are there as placeholders ("Not yet implemented"); later phases fill them:

| Tab           | Content                                              | Section |
| ------------- | ---------------------------------------------------- | ------- |
| **Functions** | procedures run by buttons                            | 12      |
| **Icons**     | the built-in icon set, read-only                     | 4       |
| **Images**    | images embedded in the sheet                         | 5       |
| **Tables**    | value tables for lookups                             | 7       |
| **Groups**    | named groups of elements with a visibility condition | 10      |

Decided for every new tab:

- **Every resource has a key** – an identifier (`[a-zA-Z_][a-zA-Z0-9_]*`), unique within its tab. The key is how the sheet refers to it (section 2).
- Renaming a key rewrites every reference to it, like renaming a variable (spec 6.5).
- Each resource shows where it is used, with the tree and locate buttons of the Variables tab (spec 6.9.2). Removing a resource that is in use lists its uses first.
- The search in the dialog header filters every tab with `fuzzySearch` (spec 6.9), on its key at least; which other texts a tab matches is settled with the tab.
- Icons are read-only at first; adding custom icons stays possible later.
- Images are images only – the sheet does not store arbitrary files.
- The settings are not part of the resources: they keep their own toolbar button (section 11).
- A tab whose resources can be pasted registers a `ResourceKind` in `RESOURCE_KINDS` (spec 6.9.3) and, where it has one, a preview component in `resourceTabInfo`. Collecting the resources referenced by copied elements and renaming `#tab.key` references in pasted elements come with the reference syntax (section 2).
- Every change in a tab is an undo step of its own, and undoing it shows the undo toast with the tab's resource name ("Color red restored", spec 6.6) – a new tab adds its `undoToast.resource` and `undoToast.count` messages. Lists that can be reordered use `ReorderHandle` (spec 6.6). The tab marks its rows with `data-resource-key`, so the toast's Show can highlight a row (spec 6.9).

## 2. Resource references

A reference to a resource is written `#tab.key` inside expressions. The tab name decides the **type** of the value, so every reference is checked while editing, like a variable.

```
${#icon.heart} HP: @{hp = 12}
${hp < hp_max / 2 ? #icon.heart_crack : #icon.heart}
${#icon.shield; style: {color: #color.blue}}
${!cb_blessed; display: "square", style: {color: #color.red}}
${#table.spell_slots.slots_2[level: level]}
```

Decided:

- **Tabs and types:** `#icon.key` (type `icon`), `#color.key` (`color`), `#image.key` (`image`), `#table.key` (`table`, only usable in lookups, section 7). `#group.key` is reserved for later. Phase 12 brings `#color` only; the other tabs come with their phases, until then they are unknown tabs.
- Not referenced with `#`: **variables** keep their bare names (`strength`, `@strength` in functions), **functions** are only called from function bodies and chosen in button settings.
- References are values: they can be stored in variables and chosen with conditions (`@{mood_icon = happy ? #icon.smile : #icon.frown}`). Theme colors are colors like the others (`#color.primary`).
- **`${…}` renders any value**: an icon value renders as the icon, an image value as the image, a **color value as a swatch** (a small square in the color, as large as an inline checkbox and aligned like it; its accessible name is the key). The template form `#{key}` planned earlier is dropped – there is one rule: `#` is a resource, `${}` renders a value, `@{}` declares a variable.
- **No hex color literals** (`#ff0000`): colors are always resources, so they always have a dark variant. A new color is added in the Colors tab.
- **Rendered colors** use the light value until the sheet gets a dark mode (phase 13).
- **Plain text:** where a template is reduced to plain text (the value of a named textarea), options are dropped – a styled value or a read-only progress bar becomes its plain value. A color cannot become text: there, and in `+` with a string, it is an error (a type error for `+`). A **map** renders like its literal, so a color inside it shows as its reference: `${ {hp: #color.red} }` renders `{hp: #color.red}`.
- `#` has a meaning only inside expressions; `#hashtag` in plain text stays text, so no escape is needed.
- **Errors:** an unknown tab or key is a template error with a span (e.g. `unknownResource`). Using a value of the wrong type (a color where a number is expected) is a type error.
- **Completion:** after `#` the tabs that exist are offered, after `#color.` the colors with a swatch, after `#icon.` the icons with a preview, after `#table.key.` the columns. Inside a `style` map literal the style properties are offered, after `color:` the colors.
- `==` / `!=` compare references by tab and key.

**Options of rendered values** – one system for `${…}` and `@{…}`:

- Options follow a `;` inside the braces with the syntax of the inline control options (spec 3.10): `${value; option, option: expression}`. There is **one option system**: every option is defined once (name, the value types and displays it applies to, the type of its value, whether its value must be fixed) and the parser, the validation, the evaluation, the completion and the error messages all read that definition – inline control options become entries of it. Later options (icon size, number formatting in section 16, …) are added there, never as a parallel mechanism. `DISPLAYS` (`src/script/displays.ts`) stays the one place for the displays.
- **`style`** – an option for every rendered value, in `${…}` and in every `@{…}` declaration (plain values and inline controls; unlike control options, it does not need a fixed value, so `@{total = a + b; style: …}` works). Its value is any expression with a **map** result, so a sheet can define a style once and reuse it like a CSS class: `@{danger = {color: #color.red}}`, `${hp; style: hp < 5 ? danger : {}}`. Properties are camelCase identifiers (`borderColor`, not `border-color`), so access (`danger.color`) and completion work. The properties are checked when the style is evaluated: an unknown property or a value of the wrong type is an evaluation error (shown in the element's error badge, with a span when the map is a literal).
- **Style properties in phase 12: only `color`** (a `color` value), the main color of what is rendered. Text markup (section 6) and element styling (section 19) add their properties to the same map later. What `color` colors:

  | Rendered as                        | `color` colors                 |
  | ---------------------------------- | ------------------------------ |
  | text, number, map                  | the text                       |
  | number control (dropdown, stepper) | the number's text              |
  | progress bar                       | the filled part                |
  | checkbox                           | the checked fill and checkmark |
  | radio buttons                      | the dot of the chosen option   |
  | segmented control                  | the selected segment           |
  | choice dropdown                    | the text of the selected label |
  | color swatch                       | the swatch itself              |

  Without a style everything keeps its theme colors.

- **`display` in `${…}`:** a boolean takes `display` like an inline checkbox (`"square-checkmark"`, `"square"`, `"circle-checkmark"`, `"circle"`) for its disabled checkbox. A number takes `display: "progress"` and is rendered as a **read-only progress bar** with the options of the inline bar – `min`, `max`, `width`, `segments` (expressions, same defaults: `min: 0`, `max: 20`, `width: 6`, `segments: 0`): `${hp; display: "progress", max: hp_max}`. Without `display` a number stays text.
- **Element style:** every element gets a **Style** field in the configuration dialog, next to the text style – an expression with a map result (`ƒx` marker, expected type `map`), empty by default, with the same properties and the same meaning of `color` as the table above (a text, label or textarea element: its text; a number, checkbox or choice element: its control). The element's `color` is the main color of everything rendered in it, including the inline controls of a textarea (like CSS inheritance); a style inside the content (`${…; style: …}`) wins over it for what it renders. The Style field is a place of uses (6.9.2) and a locate target like min/max/step.
- **Option labels render rich:** option labels use the same renderer as text, so swatches and styled values show in the element, in inline controls and in the open dropdown list (`ListboxSelect`); icons in labels (section 4) follow the same way.

**Colors as referenced resources** – the Colors tab works like the Variables tab, with the same building blocks (one shared system, not a copy):

- **Uses:** every `#color.key` in an expression is a use – also inside style maps, variable values and the Style field. Each color row shows the number of uses, unfolding into the same uses tree with locate buttons (spec 6.9.2); the undo toast's Show and the search work as today.
- **Renaming** a key in the Edit color dialog rewrites every reference (like a variable rename, one undo step, the undo toast names it).
- **Removing a used color** asks first: Remove in the Edit color dialog opens a confirmation that lists the uses (the same tree with locate buttons); "Remove anyway" removes it and its references become unknown-color errors. Unused colors are removed right away as today.
- **Unknown colors:** keys that are referenced but match no color are listed like unknown variables – in a third list "Unknown colors" below the others, sorted by key, not reorderable – with the error, no swatch and their uses. Pressing the row opens the Add color dialog with that key, so adding the color fixes every reference; a rename action changes the key in every reference at once, also to an existing color (fixes a typo).
- **Unknown variables follow suit:** the Variables tab (spec 6.9.1) moves the unknown variables out of the sorted table into their own group "Unknown variables" at the end, sorted by name, with the same columns, error and uses as today – so every tab of the Resources dialog shows its unknown references the same way (one shared building block for the group, not two copies).
- **Copy and paste:** copied elements carry the colors they reference in the clipboard, so the paste dialog (spec 6.9.3) opens for real; pasted elements follow the key renames it makes.

Open: –

## 4. Icons

A curated, built-in icon set that works wherever a value can be rendered.

Decided:

- **Icon set:** about 100 icons suited to tabletop sheets (heart, shield, sword, arrows, dice, …), taken from Lucide and game-icons, bundled with the app so they always work offline.
- Each icon has a stable `snake_case` key (`heart`, `shield`, `arrow_up`) and is referenced as `#icon.heart` (section 2).
- The **Icons tab** lists all icons with key and preview, read-only. Custom icons may be added later.
- **Rendering:** an icon is drawn inline at the size of the surrounding text, in its color (`currentColor`) – or in the color of its style (section 2): `${#icon.shield; style: {color: #color.blue}}`. Dropdown lists show the icons of their option labels (`ListboxSelect` renders them).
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

Make entries stand out at a glance – e.g. telling attacks, bonus actions and reactions apart in a list of actions. Markup uses the `style` map of rendered values (section 2) instead of a separate markdown syntax; the text color is its `color` property, which exists since phase 12.

```
${"Off-hand attack"; style: {fontWeight: "bold", color: #color.orange}}
${"Opportunity attack"; style: {background: #color.yellow}}
```

Decided:

- Markup: **bold**, **italic**, **text color** (`color`, phase 12), **marker** (colored background behind the text) and **tag** (a small colored box with short text, e.g. "Bonus" or "Reaction"). Colors come from the Colors tab. They are properties of the `style` map (camelCase), defined in the one option system of section 2.
- Option values are expressions, so markup can be dynamic.
- Works in every template (text, label, textarea, option labels, button labels).

Open:

- Exact property names and values (`fontWeight: "bold"`, `fontStyle: "italic"`, `background`, and how a tag is expressed – a property like `tag: true` or a display) and how they combine.
- What markup becomes where a template is reduced to plain text.
- Whether markup of plain text without an expression needs a shorter form than `${"text"; bold}`.
- Contrast warnings (postponed from the Colors tab, spec 6.9.4) when a text color and a marker or tag color, or the paper, are too close – in light and dark.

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
  - _exact_ – the key must occur;
  - _threshold_ – the row with the largest key ≤ the value (for the proficiency bonus the rows 1, 5, 9, 13 and 17 suffice).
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

## 11. App settings and themes

- **One settings dialog** with its own toolbar button (not part of the resources, section 1). A **segmented control** switches between two categories:
  - **Sheet** – today's sheet settings, stored in the sheet: page size, grid cell size, pages. The palette already moved to the Colors tab (spec 6.9.4). As today, changes are previewed live and "Done" commits them as one undo step; closing discards them.
  - **App** – user settings in the `settings` store, persisted in the browser, not in the sheet: editor theme and sheet theme, each `system | light | dark` (both dark means everything is dark); autosave on/off; later the language (section 17). They apply **immediately**, are not part of the history and are not discarded when the dialog closes.
- **Autosave** is shown in both places: in the App category and, as today, as a check item in the file menu, so it is quick to find.
- **Sheet in dark mode:** the sheet container uses `color-scheme` and `light-dark()` with the light and dark values of the Colors tab (spec 6.9.4). Today the sheet always uses the light values.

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

Richer rendering of numbers than "at most 2 fraction digits", as render options of `${…}` (section 2): e.g. `${gold; decimals: 0}`, a sign like `signed()`, thousands separators, units.

Open: the option names; whether formatting follows the app language (section 17) or is fixed per sheet.

## 17. More languages

- More locale files next to `en.json`, picked up automatically.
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
- Colors come from the Colors tab (spec 6.9.4), so every style works in light and dark mode. No free color values.
- The element's **Style** field (an expression with a map result, phase 12, section 2) carries them: they are further properties of the same `style` map, so style values are expressions and a style can be reused through a variable (`@{card = {borderColor: #color.gray}}`).

Open:

- The exact list of properties and their units (grid-friendly mm/pt values or a few presets like thin/medium/thick).
- Whether a **Styles** tab in the resources is still needed for named styles, now that a variable can hold a style map.
- Whether the existing text style (`fontSize`, `fontWeight`, `textAlign`) moves into the style map.
- Defaults per element type, and whether input elements keep their own frame (`sheet-control-frame`) or it becomes a style.
- Multiple selection: changing a style for all selected elements at once.
- Does this make the box element of section 18 redundant (a text element with a border and no content)?
- Contrast warnings (postponed from the Colors tab, spec 6.9.4) when an element's text color and background are too close – in light and dark.
