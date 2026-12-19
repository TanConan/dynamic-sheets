# Dynamic Sheets – Specification

Dynamic Sheets is a client-only web app for building and filling in **dynamic sheets**: fixed-size pages (A4, custom, …) with freely placed input elements whose content reacts to other inputs through a small template language. A typical use case is a tabletop RPG character sheet, but nothing in the app is specific to any game.

There is no backend. The app creates, edits, renders and stores `*.sheet.json` files in the browser or on disk.

## 1. Core concepts

| Term         | Meaning                                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| **Sheet**    | One document: page settings, pages with elements, resources (colors), and the filled-in values. Serialized as a single `*.sheet.json`. |
| **Page**     | One physical page. All pages of a sheet share the same size and grid.                                                                  |
| **Element**  | A box on a page grid: static text, label, textarea, number, checkbox, choice, image or button.                                         |
| **Variable** | A named value that can be used in expressions. Declared via `@{name = …}` inside a textarea or by an input element's `name`.           |
| **Template** | Text that can contain `${expression}` and `@{name = expression}` parts.                                                                |
| **Resource** | Something a sheet defines besides its pages and elements, listed in the Resources dialog (6.9): variables, functions, icons, images, … |
| **Function** | A named procedure of the sheet that changes values. It runs when a button is pressed in fill mode (3.15).                              |

## 2. Modes

There are exactly two modes, toggled in the toolbar.

- **Design** – build the layout. Templates are rendered like in fill mode, with every rendered expression **tinted** subtly, so a designer sees what is calculated; expressions with errors show their source.
- **Fill** – use the sheet. Templates are rendered; inputs are interactive.

Who may change what:

| Element                    | Design                                                  | Fill                 |
| -------------------------- | ------------------------------------------------------- | -------------------- |
| Text (static)              | Rendered and tinted, edited in the configuration dialog | Rendered only        |
| Label                      | Rendered and tinted, edited in the configuration dialog | Rendered only        |
| Textarea                   | Rendered and tinted, **not** editable                   | Editable (see below) |
| Number / Checkbox / Choice | Not interactive, configurable                           | Interactive          |
| Button                     | Rendered, configurable (a press selects it)             | Runs its function    |

**Textarea editing in fill mode:** tapping/clicking a textarea starts editing it with the cursor at the tapped place, in the **live-preview editor** (3.16): expressions stay rendered, only the one the cursor touches shows its source. Like every other input it has no extra buttons: the text is applied when the field is left (click/tap elsewhere, Tab) – the native `change` semantics – and the content renders again. Switching to another tab or app does not end the edit. A tap on an inline control (3.10) – also on the label of an inline radio button or segment – operates the control and never starts editing.

- Editing is inline on all viewports. If the text would render smaller than 12 px, the view zooms in (at most until the element fills the viewport width) and returns to the previous zoom afterwards. On touch screens the text being edited is always rendered at least 16 px.

## 3. Template and expression language

### 3.1 Template syntax

- `${expression}` – evaluates the expression and renders its value. `${expression; option, option: expression, …}` renders it with options (3.12).
- `@{name = expression}` – declares the variable `name` and renders its value. Allowed **only in textareas** (their content is part of the values). Static text, labels and option labels may use `${}` but not `@{}`.
- `@{name = value; option, option: expression, …}` – a declaration with a fixed value can become an **inline control** (see 3.10).
- `\${` and `\@{` render the literal characters.
- **Every string literal is a template** (3.2): `${…}` and `@{…}` inside `"…"` are evaluated, at any depth and anywhere an expression is allowed – `${"A bullet with @{3;} daggers"; style: #style.bullet1}`, `tooltip: "Costs ${cost} gold"`, `options: {s: "${#icon.sword} Sword"}`. Inside a string `\${` and `\@{` are a literal `${`/`@{`; `\"` and `\\` stay. There is one string syntax. A string may span lines; a newline in it is a line break when rendered.
- **Controls** inside a string follow the rules of the field the source is in: they work where controls are allowed (textarea contents, template cells of tables, 3.14) and stay operable, because a control's value is written to its place in the source; elsewhere `@{…}` is the error it is outside strings. **Declarations** (`@{name = …}`, named controls included) count only inside a **wrapper string** – a string that is the whole expression of a `${…}`/`@{…}` in a textarea (`${"Arrows: @{arrows = 12;}"; style: #style.bullet1}`), through any depth of wrappers. A declaration in any other string (a branch of a condition, a map, a variable, an argument, a table cell) is `declarationNotFixed`, so a variable never exists only sometimes. In function bodies `${…}` in a string follows the names of bodies (parameters and locals, sheet variables as `@name`); `@{…}` there is an error.
- `#tab.key` inside an expression is a reference to a resource of the sheet (3.11). `#` has a meaning only inside expressions: `#hashtag` in plain text stays text.

Example (inventory textarea): `Daggers: @{daggers = 3}` renders `Daggers: 3`. To change the amount, the user edits the text to `@{daggers = 2}`. There is no "default value" concept for declarations – the text _is_ the value.

Example (weapon text): `Dagger, piercing: 2D6 + ${strength * 2}` renders `Dagger, piercing: 2D6 + 10` when `strength` is `5`.

### 3.2 Values and types

- Types: `number`, `string`, `boolean`, `map`, `color`, `icon`, `image` and `table` (references to a color, an icon, an image or a table of the sheet, 3.11, 3.14). A string may contain references and markup (below).
- Literals: `12`, `1.5`, `"text"` (double quotes, `\"` and `\\` escapes; a template, 3.1), `true`, `false`, and maps `{key: expression, …}`. A string without `${…}`/`@{…}` is a plain string; with them it is a **string with markup** (below): `"${#color.red} Red!"` is the same value as `#color.red + " Red!"`.
- No implicit coercion except `+` with a string or a reference operand, which concatenates the rendered values (see **Strings with references** below).
- Rendering: numbers with at most 2 fraction digits (trailing zeros trimmed) and the decimal separator of the app language (`Intl.NumberFormat` with the vue-i18n locale, `setNumberLocale`; the number options of 3.12 change the rest), booleans as `true`/`false`, strings as is, maps like their literal (`{s: "Small", m: "m"}`, a reference inside it as its literal: `{hp: #color.red}`), a color as a **swatch** and an icon as its **silhouette** (3.11). In fill mode, a boolean in text, labels and textareas is shown as a checkbox (see 3.10).
- **Strings with references:** `+` keeps references when it concatenates: `#color.red + " Red!"` is a **string** that renders as a swatch followed by " Red!" – in text, in option labels (`@{pick = "r"; options: {r: #color.red + " Red!", g: #color.green}}`) and in dropdown lists. Icons work the same way: `#icon.heart + " Heal"` renders the icon followed by " Heal". `+` concatenates when either side is a string or a reference: `#color.red + #color.blue` gives two swatches, `3 + #color.red` "3" and a swatch; adjacent text is joined and empty text dropped, so a string without references is an ordinary string. `==` compares such strings part by part (text and references). Inside a map it is written like its source (`{r: #color.red + " Red!"}`); the Variables tab shows it rendered (6.9.1). A swatch always shows its own color; an icon takes the text color, like a lone icon. **Images are never joined:** `+` with an image on either side – also inside a string with references or markup – is an error (`imageNotJoinable`); an image stands on its own (3.11).
- **Strings with markup:** the value of a named textarea (3.6) is its rendered content: text, references and every rendered value with its presentation – its `style`, a tag (3.12) and the display of a value. `${notes}` renders it like the textarea, read-only: a checkbox is a disabled checkbox, a progress bar a read-only bar, a number control or a selection its value as text (the chosen option's label with its markup); no −/+ buttons, no dropdown. `+` joins such strings like strings with references, `==` compares them part by part – text, references and markup must all match. The Variables tab shows them rendered (6.9.1).
- **Plain text** remains only where text is all there is – accessible names and the detail of a completion item: markup is dropped, a tag becomes its text, a read-only checkbox `true`/`false` and a bar its number. Blocks (3.17) stay on lines of their own and a list item starts with its marker (`• Dagger`, `1. Draw`), counted like on the sheet (`partsText` lays the parts out with `layoutFlow`). A color, an icon or markup cannot be a map access key (`fees[#color.red + "a"]` is `referenceAsText`, a string with markup `markupAsKey`). Where a fixed string is expected (`display`, a style value like `fontWeight`), a string with a reference is never a valid value.

**Maps** are a general value, e.g. `@{fees = {none: 0, small: 1, large: 2}}`:

- **Keys** are identifiers or strings in double quotes, never numbers (`"1"` works). A key listed twice is a syntax error. A trailing comma is allowed. Maps keep the order of their entries (dropdowns list options in that order). `{}` is an empty map.
- **Shorthand:** `{m}` means `{m: "m"}` – the key as a string, not the value of a variable `m` (unlike JavaScript).
- **Access:** `fees.small` and `fees[size]` with any expression that results in a string. A missing key is an error (`unknownKey`); reading from a value that is no map is a type error.
- **Equality:** `==`/`!=` compare maps structurally: same keys and equal values, regardless of the order.
- **Merging:** `map + map` merges two maps: the result has the entries of both, the right side wins for a key in both (shallow, by top-level key). This is how a named style is combined with changes: `#style.card + {borderColor: #color.red}`. Other operators do not accept maps; `+` with a string concatenates the rendering.
- Map keys and access keys are no variable references: renaming a variable never touches them.
- There is no array literal yet.

### 3.3 Operators (lowest to highest precedence)

| Precedence | Operators                                         | Operand types                                                                                                     |
| ---------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 1          | `? :` (right-associative)                         | condition must be boolean                                                                                         |
| 2          | `\|\|`                                            | boolean                                                                                                           |
| 3          | `&&`                                              | boolean                                                                                                           |
| 4          | `==` `!=`                                         | any; strict, values of different types are unequal, maps are compared by their entries, references by tab and key |
| 5          | `<` `<=` `>` `>=`                                 | number                                                                                                            |
| 6          | `+` `-`                                           | number; `+` concatenates if either side is a string or a reference, merges two maps (3.2)                        |
| 7          | `*` `/` `%`                                       | number; division or modulo by zero is an error                                                                    |
| 8          | unary `!` `-`                                     | boolean / number                                                                                                  |
| 9          | calls, parentheses, map access `.key` and `[key]` | access needs a map and a string key                                                                               |

### 3.4 Built-in functions

`floor(x)`, `ceil(x)`, `round(x)`, `abs(x)`, `min(a, b, …)`, `max(a, b, …)`. An explicit sign (`+3`) is the `sign` option of a rendered number (3.12), not a function.

Expressions are pure: the functions of the sheet (3.15) run only from buttons and cannot be called in `${}` or `@{}`, and `random(min, max)` exists only inside them – an expression never rolls dice.

### 3.5 Identifiers and scope

- Identifiers match `[a-zA-Z_][a-zA-Z0-9_]*` and are case-sensitive.
- Built-in function names and `true`/`false` are reserved.
- All variables live in **one global scope per sheet**. A name may be declared only once – by an element `name` or by an `@{}` declaration. Duplicates are errors.
- `@name` names a sheet variable only inside function bodies (3.15); anywhere else `@` before a name is an error (`sheetVariableOutsideFunction`).

### 3.6 Variable sources

| Source                         | Variable type  | Value                                                       |
| ------------------------------ | -------------- | ----------------------------------------------------------- |
| `@{name = expr}` in a textarea | type of `expr` | evaluated expression                                        |
| Number element                 | number         | selected number                                             |
| Checkbox element               | boolean        | checked state                                               |
| Choice element                 | string         | **key** of the selected option                              |
| Textarea element with a `name` | string         | the rendered content of the textarea, with its markup (3.2) |

Example: `${athletics_proficient ? strength_mod + 2 : strength_mod}`.

### 3.7 Evaluation

- The sheet is evaluated as a whole: all declarations form a **dependency graph**, evaluated in topological order and recomputed reactively when a value changes.
- Cycles (`a = b + 1`, `b = a + 1`) are detected; every variable in the cycle is an error.
- The language is implemented as a hand-written lexer and Pratt parser in `src/script`. **No `eval`, no `Function`** – sheets are shared as files and must never execute code.

### 3.8 Errors

Error kinds: syntax error, unknown variable, unknown function, wrong argument count, the errors of function bodies and buttons (3.15, 4.2), type error, division by zero, invalid or reserved name, duplicate declaration, cycle, error in a dependency, unknown resource tab or resource (3.11), table lookup errors (3.14), a color, an icon or markup as a map access key, style errors (unknown property, a property only for elements, an invalid value, a font size not above 0) and a display that does not fit the value (3.12).

Errors are data, not text: each has a `code`, typed `params` and an optional `span` into the template source. The UI translates them via `script.errors.<code>`.

- **Design mode:** the faulty template part shows its source, marked red with a wavy underline; the message is shown in a tooltip/popover. The live-preview editor (3.16) shows it the same way.
- **Fill mode:** a subtle `?` is rendered instead of the value.
- **Configuration dialog:** the problems of the element are listed at the top, and every field that causes one is marked as invalid with the message below it (text, option labels, minimum, maximum, step, style). A range error belongs to the field that breaks it: "maximum below minimum" to the maximum, "step not positive" to the step.
- In both modes every element with errors shows a red **error badge** with the number of problems in its top-right corner. Tapping/clicking it opens a popover with all messages – this is how errors are read on touch devices, where hover tooltips do not exist.
- An error in one variable propagates as an error to all variables depending on it.
- The **Variables tab** of the Resources dialog (6.9.1) lists all variables with source, current value or error, and their uses – and, in a group of their own, names that are used but declared nowhere. The **Colors tab** (6.9.4) lists the referenced colors that do not exist the same way.
- **Script field markers:** dialog fields that take script show what they expect at the start of the input. `${}` marks text with embedded expressions (text of text and label elements, option labels): only `${…}` parts are calculated. `ƒx` marks fields that are an expression as a whole (min/max/step of numbers, the Style field). Tapping or clicking the marker opens a small popover with an explanation, an example and the expected type of the result (`string` for text, `number` for min/max/step, `map` for the style); the same text is the field's accessible description.

### 3.9 Autocomplete

Available in every field that takes script: the textarea editor in fill mode, the text of text and label elements, option labels, min/max/step/segments of numbers, the Style field of every element, Visible when and Enabled when, the fields of a button and function bodies.

- **Ctrl+Space** opens the suggestions at any time. The list also opens by itself: right after typing `$` (or `@` in textareas) it offers the braces, and while typing a name inside `${…}` it offers matching names. On touch screens suggestions are tapped.
- **Braces:** accepting `${…}` inserts `${}` with the caret inside and immediately lists the variables; `@{…}` inserts `@{}` for a new declaration.
- **Inside `${…}`** (and after the `=` of `@{name = …}`): all variables with their current value, the built-in functions (inserted as `name()` with the caret between the parentheses) and `true`/`false`. After `==` or `!=` following a choice variable (element or inline selection), its option keys are offered as strings (`"express"`). After `name.` the keys of the map in `name` are offered (also nested: `fees.large.`). Inside a map literal, no names are suggested for the keys.
- **In plain text**, Ctrl+Space lists the braces, one entry `${#icon.…}` and the variables; a variable is inserted wrapped as `${name}`, replacing the word before the caret. `${#icon.…}` inserts `${#icon.}` and reopens the list with the icons, so an icon is picked from the completion (there is no separate picker).
- Matches are case-insensitive, names starting with the typed text first. Arrow keys choose, Enter or Tab accepts, Escape closes the list (without closing a dialog).
- **Inline controls** (textareas only): after `@` the list also offers ready-made controls in pairs, each kind without a name first: "Checkbox" `@{true;}`, "Named checkbox" `@{… = true;}`, "Number" `@{0; min: 0, max: 10}`, "Named number" `@{… = 0; min: 0, max: 10}`, "Choice" `@{"a"; options: {a, b}}` and "Named choice" `@{… = "a"; options: {a, b}}` – inserted with the caret after the value (without a name) or where the name goes. After the `;` it lists the options of the control not used yet: `display:`, `min:`, `max:`, `step:`, `buttons` for a number (plus `width:` and `segments:` once `display: "progress"` precedes them), `display:` for a checkbox, `display:` and `options: {}` (caret inside the braces) for a selection. Accepting `display:` lists the displays of the control right away (`"dropdown"`, `"radio"`, `"segment"`, or `"square-checkmark"`, `"square"`, `"circle-checkmark"`, `"circle"`, or `"dropdown"`, `"progress"`); after another option's `:` the usual expression suggestions apply. Ctrl+Space right after a fixed number, boolean or text value (named or not) offers `; …` to start the option list. Inside the value of a selection (`@{size = "|"; options: {s, m, l}}`) its keys are offered – from the literal, or from the evaluated map when the options come from an expression.
- **References:** after `#` the tabs are offered (`color`, `icon`, `image` and `table`, inserted as `color.` with the list reopened), after `#color.` the colors of the sheet, each with a swatch of the value the sheet renders, after `#icon.` the icons with their silhouette – the sheet's own icons first (in their order), then the built-in ones in category order –, after `#image.` the images with a thumbnail (`CompletionPreview`).
- **Table lookups** (3.14): after `#table.` the tables (inserted as `key.` with the list reopened), after `#table.key.` its columns with their labels as detail (inserted as `column[]` with the caret inside the brackets and the list reopened), and right after `[` the columns as `column: `, followed by the usual expression suggestions.
- **Options of rendered values:** after the `;` of a `${…}` (or of a declaration without a fixed value) its options are listed: `display` and `style`, plus `min`, `max`, `width` and `segments` once `display: "progress"` precedes them, and `tooltip` once `display: "tag"` does. The displays offered are those of every value type (the checkbox displays, `"progress"` and `"tag"`). `style:` is inserted as `style: {}` with the caret inside. After the option names, every option list also offers the variables that hold a map, as option maps (3.12).
- **Style maps:** inside the map literal of a `style` option, and inside the Style field of an element, the style properties not used yet are offered (`color`, `background`, `fontSize`, `fontWeight`, `fontStyle`, and `textAlign` for elements). After `color:` and `background:` the colors are offered as references (`#color.red`, with a swatch), after `fontWeight:`, `fontStyle:` and `textAlign:` their values as strings.
- **Function bodies** (3.15, mode `body`): after `@` the sheet variables, the assignable ones first; plain names offer the parameters, the locals declared above, the other functions of the sheet (inserted as `name()`), the built-in functions with `random` and `true`/`false`; `#` the resources as everywhere. Nothing is offered inside a comment.
- The logic is pure TypeScript (`src/script/completion.ts`); the list is a `CompletionList` popover in the top layer.

### 3.10 Inline controls

A declaration inside a textarea can render as a small control in fill mode, so a value can be changed without editing the text. Operating the control rewrites the value in the textarea text – the text stays the single source of truth.

| Declaration                                                                                     | Rendered in fill mode                                                                                      |
| ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `@{gift = true;}` / `@{gift = false;}`                                                          | checkbox; `@{gift = true; display: "circle"}` changes its look                                             |
| `@{gift = other;}` – any other expression with a boolean result, with an option list            | disabled checkbox showing the result (derived, not editable)                                               |
| `${gift}`, `${total > 100}` – any `${…}` with a boolean result, also in text and label elements | disabled checkbox showing the result                                                                       |
| `@{amount = 3; min: 0, max: 100, step: 2, buttons}`                                             | number: tapping the number lists all values from `min` to `max` in `step`s; `buttons` adds −/+             |
| `@{hp = 7; display: "progress", max: hp_max, width: 10, segments: 5}`                           | number as a progress bar: dragged or tapped to a position                                                  |
| `@{size = "m"; display: "segment", options: {s: "Small", m, l: "Large (" + fee + " EUR)"}}`     | selection of the keys, showing their labels, as a dropdown (default), radio buttons or a segmented control |
| `@{true;}`, `@{12; buttons}`, `@{"light"; options: {light, heavy}}` – without a name            | the same controls without a variable (anonymous)                                                           |
| `@{amount = 3}`, `@{gift = true}`, `@{name = "Bob"}`, any declaration without `;`               | plain value as text (`true`/`false` for booleans)                                                          |

- **Syntax:** options follow a `;` inside the braces: `@{name = value; entry, entry, …}` – the same syntax as the options of `${…}` (3.12), from the same option system. Each entry is `name`, `name: expression` or an option map (3.12); a name is an identifier or a string in double quotes. A trailing comma is allowed. The value's type decides the control and its options: a number value takes number options, a boolean value checkbox options, a text value selection options. Positional arguments or options after the closing brace are not supported – `@{x = 3} (approx.)` stays plain text.
- **The `;` makes the control:** a declaration is only rendered as a control when its value is followed by `;` (with or without options); without it, every declaration – booleans included – is a plain value shown as text (`@{gift = true}` shows `true`, `@{ready = level > 3}` shows `true` or `false`). `@{gift = other;}` (or with `display`/`style`) shows the disabled checkbox. `${…}` has no such rule: a boolean there is always a disabled checkbox.
- **Fixed value:** control options require a literal value (`3`, `-3`, `true`, `"a"`); `display` and `style` also work without one (3.12).
- **Anonymous controls:** without a name, `@{…}` takes a literal value followed by `;` and the options of its kind – `Spell slots: @{false;} @{false;}`, `Arrows: @{12; min: 0, max: 20, buttons}`, `Armor: @{"light"; options: {light, medium, heavy}}`. They work like named controls (operating one rewrites its literal in the text, a named textarea keeps them in its value) but declare no variable: nothing else can read, count or write them, and the Variables tab does not list them. Their accessible name is their kind ("Checkbox", "Number", "Choice"); named controls use the variable name. `@{x}`, `@{a + 1}` and other values that are no literal are syntax errors ("A declaration must look like name = expression, or be a fixed value followed by ;"), and so is a literal without `;` (`@{true}`: "A control without a name needs a ; after its value, like true;").
- **`display`** chooses how a control is shown, with the same name and values as the `display` of the elements (4.2): `"square"` or `"circle"` for checkboxes, `"dropdown"`, `"radio"` or `"segment"` for selections, `"dropdown"` or `"progress"` for numbers. Its value is a fixed string, not an expression; another value is a syntax error that lists the allowed ones. Without it the control uses the element's default (`"square"`, `"dropdown"`, `"dropdown"`).
- **`style`** is an option of every control and of every plain declaration too (3.12).
- **`enabled`** is an option of every control, named or anonymous: `@{arrows = 5; min: 0, buttons, enabled: has_bow}`. Its value is an expression with a boolean result; while it is `false` the control is disabled (4.5). It needs a value; on a plain declaration without `;` and in `${…}` it is an unknown option. Its occurrences are uses ("`enabled` of arrows") and locate into the textarea editor.
- **Checkbox options:** `display` (4.2), default `"square-checkmark"` like the checkbox element. Checkboxes from expressions (`@{gift = other}`, `${…}`) always use the default.
- **Number options:** `display`, `min`, `max`, `step` (expressions with a number result, like the fields of a number element), `buttons` (shown −/+ buttons; `buttons` alone means `buttons: true`) and the number formatting options `decimals`, `sign`, `grouping` and `unit` (3.12): `@{gold = 12500; grouping, unit: #icon.coin}`. Every number the control shows is formatted – the field, the list and the −/+ stepper; a focused field shows the plain number to type into and the formatted one again when it loses focus. Missing options use the number element's defaults: dropdown, `min: 0`, `max: 20`, `step: 1`, no buttons. `@{amount = 3;}` with an empty list is a number control with all defaults. The −/+ buttons step within the range.
- **Progress bar options:** with `display: "progress"` a number also takes `width` – the length of the bar in `em`, an expression, default `6` – and `segments` (4.2), default `0`. On any other number both are unknown options. Inline bars are always horizontal.
- **Selection options:** `display` and the required `options` – any expression with a map result (3.2), usually a literal: `options: {s: "Small", m}` or `options: sizes`. The keys are the choices, the rendered values of the entries their labels (`m` alone uses the key as label). The variable's value is the selected **key** (a string), like for choice elements. Inline radio buttons and segments are always horizontal (they sit in running text); an inline segment is as wide as its content needs, with equal segments.
- **Errors** (syntax, reported like other template errors): options without a fixed value, unknown option (the message lists the options of that control), an option listed twice, an option without its value (`min`, `max`, `step`, `display`, `options`), an invalid `display`, a selection without `options` (also `@{x = "a";}`), an empty `options: {}`, `width` or `segments` without `display: "progress"`. **Evaluation errors:** `min`/`max`/`step`/`width`/`segments` not numbers, maximum below minimum, step not positive, `width` not above 0, `segments` below 0, `buttons` not boolean, `options` not a map or an empty map, a selection value that is none of its keys. On an evaluation error the value is still declared and rendered as plain text; the error shows in the element's error badge.
- **Layout in the text:** a control takes the font and line height of the text around it and sits on its baseline; a framed control (number, dropdown, segment) is exactly one line high, so a line with a control is as high as any other line. The value inside a control is centered, whatever the text alignment of the element. A checkbox is as large as the font and centered on the height of capital letters; radio buttons are as large as the font. A progress bar is as high as capital letters and sits on the baseline; its −/+ buttons are one line high like those of the number.
- In design mode and in the textarea editor the declaration is shown as text, with or without a name.

### 3.11 Resource references

A reference to a resource of the sheet is written `#tab.key` inside expressions; the tab decides the type of the value. Four tabs are values (`REFERENCE_TABS` in `src/script/values.ts`): `#color.key` (type `color`), the keys of the Colors tab (6.9.4), theme colors included (`#color.primary`), `#icon.key` (type `icon`), the built-in icons and the sheet's own icons, which share one namespace (6.9.5), and `#image.key` (type `image`), the images of the Images tab (6.9.6). `#table.key` (type `table`) names a table of the Tables tab (6.9.7), shown whole in rich text or looked up (3.14). `#style.key` is a named style (6.9.10). Other tabs are unknown tabs.

- References are values: they can be stored in variables and chosen with conditions (`@{mood = happy ? #color.green : #color.red}`), compared with `==`/`!=` (by tab and key), used in maps and joined with text by `+` (3.2). There are no hex color literals: colors are always resources.
- **Rendered,** a color is a **swatch**: a square in the color, as large as an inline checkbox and aligned like it; its accessible name is the key. An icon is drawn in the same box and aligned the same way, so icons, swatches and checkboxes line up and a line never gets taller (`SheetIcon`). Every icon – built-in or custom – is a **silhouette**: a CSS mask of its SVG (`MaskedIcon`, `iconMaskImage` adds the SVG namespace a file may lack) filled with the text color, or with the style color of its value (`${#icon.shield; style: {color: #color.blue}}`); multi-colored files lose their colors, and the file content never runs. Its accessible name is its key.
- **Images** are values like the other references – stored in variables, chosen with conditions (`wild_shape ? #image.bear : #image.portrait`), kept in maps and compared by key – but never joined with `+` (3.2). They keep their own colors (no silhouettes). `${#image.key}` is a part of its template like an inline control, with text before and after it (`Map: ${#image.map} (north up)`); a named textarea keeps the image in its value, so `${notes}` renders it too. An image may also be the whole value of a tooltip (`tooltip: #image.map`, never wider than the tooltip) and of an option label (`options: {bear: #image.bear}`, in dropdowns, radio buttons and segments). Inline, an image has its **natural size** – 1 image pixel is 1 CSS px of the page, scaling with the sheet – but never wider than the text box it sits in (aspect ratio kept); the options `width`, `height` and `fit` (3.12) size it. The option `verticalAlign` (3.12) places an image of any size in its line: at its `"bottom"`, its `"center"` (default) or its `"top"`, the text of the line with it. An image taller than the line makes the line grow to the next half grid line, like a larger `fontSize`, so the following lines stay on the grid. (`SheetImage` puts an empty line of the surrounding text – a strut – into the image box at the same place as the image; the line's text lines up with it, so the line is exactly as high as the box, which is rounded up to half grid lines.) The image is drawn by `SheetImage` (an `img` whose alt text is the image's description, or its key), which the image element uses too (4.2). A link that cannot be loaded and a missing file show a **placeholder** instead: a dashed box with a crossed-out image icon in the text color, as large as the image would be (1 em without a size). Layout, values and scripts are unaffected.
- **Errors:** an unknown tab (`#colour.red`, `unknownResourceTab`, span on the tab) or key (`#color.crimson`, `unknownResource`) is an evaluation error like an unknown variable; a color where another type is expected is a type error.
- **Parsing:** `#`, an identifier, `.` and a key (an identifier, also `true`/`false`). A key after `.` may be `true` or `false` in map access too.
- References are uses of the resource (6.9.2) and are renamed with it (6.9.4).

### 3.12 Options of rendered values and style

**Options** follow a `;` inside the braces of `${…}` and `@{…}`, with the syntax of the inline control options (3.10). There is **one option system** (`OPTIONS` in `src/script/options.ts`): every option is defined once – its name, the values and displays it applies to, whether it needs a value and a fixed value – and parsing, validation, evaluation, completion and the error messages all read that definition.

- **`display` in `${…}`:** a boolean takes the checkbox displays for its disabled checkbox (`${!tired; display: "circle"}`). A number takes `display: "progress"` and is rendered as a **read-only progress bar** with the options of the inline bar – `min`, `max`, `width`, `segments` (expressions, defaults `0`, `20`, `6`, `0`): `${hp; display: "progress", max: hp_max}`. Without `display` a number stays text. Strings (also with icons, swatches or markup), references and numbers take `display: "tag"` (`VALUE_DISPLAYS` in `src/script/displays.ts`): a **tag**, a pill of 0.85em semibold text with a little horizontal padding and a small radius, in the `background` color (default `primary`) with its text in the `color` (default: paper or ink, whichever contrasts more with the box). Like code in running text it has `line-height: 0`, so it never makes a line taller. Tags exist only for rendered values, not as a display of elements or of inline controls with a fixed value.
- **`tooltip`** is an option of tags only (`${"Bonus"; display: "tag", tooltip: "One bonus action per turn"}`; on any other value it is an unknown option). Its value is any expression – rich text comes from `+` with icons and swatches or from a named textarea with markup (`tooltip: bonus_notes`); an evaluation error is an error of the value, and the tag is shown without the tooltip. Like the field markers of the dialogs, a tap or click on the tag opens the tooltip (a popover in the top layer, below the tag or above it when there is no room, with the content rendered like sheet text in the sheet's colors) and closes it again; a tap outside, Escape or scrolling close it. The tag gets lighter on hover and while its tooltip is open, nothing else marks it. It is a button for assistive technology (Enter and Space open it), and a tap on it never starts the textarea editor. Tags in option labels – in a choice element or an inline selection – stay plain, since they sit inside a control (`provideStaticTags`). A named textarea keeps the tooltips of its tags; plain text drops them. Another display is an error (`displayNotForType`, e.g. a tag of a boolean or a map); the value is rendered as text.
- **`width`, `height`, `fit` and `verticalAlign`** size and place an **image** (3.11): `width` and `height` are numbers in `em` above 0 (`sizeNotPositive`), `${#image.map; width: 12}`; with only one of them the other follows the aspect ratio, with both `fit` decides how the image fills the box – `"contain"` (default, the whole image), `"cover"` (filled, cropped) or `"stretch"` (`invalidFit` otherwise). `verticalAlign` places it in its line: `"bottom"`, `"center"` (default) or `"top"` (`invalidVerticalAlign` otherwise). These options are bound to the type of the value (`valueTypes` of the option definition): they are accepted when the template is parsed, and evaluation reports them on a value of another type as `optionNotForType` (`${hp; height: 2}`) – except `width` with `display: "progress"`, which is the width of the bar. An image takes no `display` (`displayNotForType`). Completion offers them after an `#image` reference or a variable that holds an image, the three fits as values of `fit` and the three alignments as values of `verticalAlign`. The keyword options of images are listed once (`IMAGE_KEYWORD_OPTIONS` in `src/script/image-size.ts`).
- **Number formatting** (`src/script/number-format.ts`, `NUMBER_FORMAT_OPTIONS`): options bound to numbers (`valueTypes: ["number"]`, so on another value they are `optionNotForType`), for rendered values, tags of numbers and number controls (3.10, 4.2):
  - `decimals: n` – a fixed number of fraction digits, rounded, trailing zeros kept: `${weight; decimals: 2}` → "3.50". Whole numbers from 0 to 10 (`MAX_DECIMALS`); anything else is `invalidDecimals` (a value that is no number `expectedType`), and the number renders as without the option. Without it numbers render with at most 2 fraction digits, trailing zeros trimmed.
  - `sign` – a switch for an explicit sign; the value stays a number: `${bonus; sign}` → "+3", "+0", "-1".
  - `grouping` – a switch for thousands separators: `${gold; grouping}` → "12,500".
  - `unit: …` – a unit after the number, always separated by a no-break space: `${weight; unit: "kg"}` → "3.5 kg", `${gold; unit: #icon.coin}`, `unit: "%"` → "12 %". A string, an icon or a string with references and markup; an image is `imageNotJoinable`, a map `expectedType`.
  - The separators follow the app language, like every rendered number (3.2); source text and literals keep their syntax. Switches are completed without `: ` (`isSwitchOption`).
- **`style`** is an option of every rendered value, in `${…}` and in every `@{…}` (plain values and inline controls; it needs no fixed value, so `@{total = a + b; style: …}` works). Its value is any expression with a **map** result, so a style can be defined once and reused: `@{danger = {color: #color.red}}`, `${hp; style: hp < 5 ? danger : {}}`.
- **Option maps:** besides `name` and `name: expression`, an entry of the option list may be any expression with a **map** result whose entries are options – a variable, a map literal or a condition: `@{rare = {display: "tag", style: {background: #color.purple}}}`, `${"Sword"; rare}`, `@{hp = 3; meter, buttons}`, `${"Low"; hp < 3 ? rare : {}}`. An entry without `:` that is a known option name (`buttons`, `display`, …) stays that option; every other entry without `:` is an option map, so `${x; circle}` reads the variable `circle`. Entries apply **from left to right, later ones win**; `style` merges by property, so `${"A"; rare, style: {fontWeight: "bold"}}` keeps the map's background and adds bold. The control kind still comes from the fixed value (3.10). Written entries are checked when the template is parsed (unknown option names, an option listed twice, a missing value, an invalid literal `display`); with an option map, the checks that depend on the whole set – options that do not fit the value or its display, a missing `options`, options without a fixed value – run when the value is evaluated, on the merged options. An option map that is no map, an unknown option in it, a `display` in it that is no valid display text or a wrong style value is an evaluation error (with the span of the entry when the map is a literal); the value is rendered without its options, and the error shows in the element's error badge. Renaming and uses (6.5, 6.9.2) cover option maps; a use in one is listed as "Option map of `name`".
- **Style properties** (camelCase, checked when the style is evaluated – an unknown property or a wrong value is an evaluation error with a span when the map is a literal, shown in the element's error badge; the value is rendered without the style):

  | Property     | Value                                | Where                                                                                     |
  | ------------ | ------------------------------------ | ----------------------------------------------------------------------------------------- |
  | `color`      | a color (`#color.key`)               | elements and values: the foreground                                                       |
  | `background` | a color (`#color.key`)               | elements and values: the fill                                                             |
  | `fontSize`   | a number above 0, in pt (default 10) | elements and values; inline, the line grows to the next half grid line                    |
  | `fontWeight` | `"regular"` or `"bold"`              | elements and values                                                                       |
  | `fontStyle`  | `"normal"` or `"italic"`             | elements and values                                                                       |
  | `textAlign`  | `"start"`, `"center"` or `"end"`     | elements and blocks (3.17); default `"start"`, numbers `"center"`                         |
  | `underline`  | `true` or `false`                    | elements and values; separate from `strikethrough`, so `#style.underline + #style.strike` keeps both |
  | `strikethrough` | `true` or `false`                 | elements and values                                                                       |

  The **box properties** style elements and blocks (3.17); a span ignores them. All lengths are pt, like `fontSize`; a negative length is `negativeLength`:

  | Property        | Value                                           | Notes                                                                                     |
  | --------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------- |
  | `borderWidth`   | a number ≥ 0, in pt                             | `0` removes a default border                                                              |
  | `borderStyle`   | `"solid"`, `"dashed"`, `"dotted"` or `"double"` | default `"solid"` (`BORDER_STYLES`); `"double"` needs about 3 pt to show                  |
  | `borderColor`   | a color (`#color.key`)                          | default `border`                                                                          |
  | `borderRadius`  | a number ≥ 0, in pt                             | rounds the box's corners (an image is clipped to them); on a line it rounds its corners   |
  | `boxBackground` | a color (`#color.key`)                          | fills the element's whole box; `background` keeps its meaning (marker, control fills)     |
  | `padding`       | a number ≥ 0, in pt                             | moves the content inward on all sides (a block uses only the horizontal padding)          |
  | `borderSides`   | a map of `top`, `end`, `bottom`, `start`        | the drawn sides, written with the map shorthand: `{start, bottom}`; without it every side. `borderRadius` rounds only corners between two drawn sides, `ShapeOutline` draws the open path of the drawn sides |
  | `arrowStart`    | `true` or `false`                               | an arrowhead at the first point of an open line; its size follows the border width        |
  | `arrowEnd`      | `true` or `false`                               | an arrowhead at the last point of an open line                                            |

  The **block properties** make a rendered value a block and a list item (3.17); elements ignore them:

  | Property      | Value                 | Notes                                                                                                                                            |
  | ------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
  | `block`       | `true` or `false`     | puts the value on lines of its own                                                                                                               |
  | `marker`      | a string or an icon   | the marker of a list item. `"1"`, `"a"`, `"A"`, `"i"` and `"I"` are counters (`COUNTER_MARKERS`); any other string or an icon is drawn as written |
  | `markerStart` | a whole number ≥ 1    | where a counter starts, default 1                                                                                                                |
  | `indent`      | a whole number ≥ 0    | moves the block in by that many grid cells; a marker sits in the last of them                                                                    |

  - **Nothing in a style is an error because of where it is used:** spans, blocks and elements each use what they can (3.17).
  - **Properties an element cannot use are ignored silently** (`appliedStyleProperties` in `src/model/elements.ts`; `block`, `marker`, `markerStart` and `indent` on every element): font properties on a shape or an image, `padding` on a shape, `borderRadius` on an ellipse, arrowheads on anything but an open line, the text properties but `color` and `background` on a checkbox. So a named style can be shared between kinds. Unknown property names and wrong values stay errors.
  - **The border is drawn over the element's edge** and never moves the content, so text stays on the grid lines. Only `padding` moves the content inward (then text may leave the grid lines – the user's choice). Border and fill are drawn by `ShapeOutline`, an SVG in the element's box in CSS px of the sheet (no viewBox), the same drawing as the shapes (4.2).
  - **Default border:** textarea, number (dropdown) and choice (dropdown) have the default style `borderWidth: 0.5`, `borderRadius: 3`, `borderColor` `border` – the frame they used to draw themselves; a style recolors, thickens or removes it (`borderWidth: 0`). Inline controls in text keep their fixed frame (`sheet-control-frame`); `SheetChoice` and `SheetNumberInput` draw it only inline (`layout`). All other elements have no border by default.

- **One color model – `color` is always the foreground, `background` always the fill:**

  | Rendered as       | `color` (foreground)                         | `background` (fill)                 |
  | ----------------- | -------------------------------------------- | ----------------------------------- |
  | text, number, map | the text                                     | a marker behind the text            |
  | icon              | the icon                                     | a marker behind it                  |
  | tag               | the tag text (default: contrast color)       | the tag box                         |
  | number control    | the number's text and −/+                    | a marker behind the number          |
  | progress bar      | –                                            | the filled part                     |
  | checkbox          | the checkmark (default: contrast color)      | the checked fill (or dot)           |
  | radio buttons     | the labels                                   | the dot of the chosen option        |
  | segmented control | the labels; the selected one: contrast color | the selected segment                |
  | choice dropdown   | the text of the selected label               | a marker behind it                  |
  | color swatch      | –                                            | – (a swatch always shows its color) |

  Without a style everything keeps its theme colors: an element's text has its default color (4.1), fills are `primary`. The **contrast color** of a fill is paper or ink, whichever contrasts more with it (WCAG contrast ratio of the colors the sheet renders, light or dark; `contrastColorKey` in `src/model/sheet-colors.ts`). The style of an **element** (4.1) applies to everything rendered in it, including the inline controls of a textarea, like CSS inheritance; a style inside the content wins for what it renders.

- **Marker:** a `background` behind text is an opaque light tint of the color (30 % of it over the paper), as high as the text, with slightly rounded ends, continued across line breaks. It is only a background and never makes a line taller. On an element it marks the element's text, not the whole box; radio buttons and segments use the background for their chosen option instead.
- **Technically** a style becomes CSS through `styleProperties` (`src/components/sheet/sheet-style.ts`): `color` sets `color` and `--sheet-foreground`, `background` sets `--sheet-fill`, `--sheet-on-fill` (its contrast color) and `--sheet-marker`, `fontStyle` sets `font-style`. The box properties of an element become `--element-radius`, `--element-fill` and `--element-padding` (`boxStyleProperties`), which the element's root reads; the border itself is the element's `ShapeOutline`. Sheet controls draw with the SCSS variables `$sheet-fill`, `$sheet-on-fill` and `$sheet-accent` (`_variables.scss`), which fall back to the theme colors, and text paints its marker with the `sheet-marker` mixin. Colors are custom properties `--sheet-color-<key>` and their contrast colors `--sheet-on-color-<key>`, defined by the sheet view (`colorVariables` of `useRenderedColor`).

- **Option labels** render with the same renderer as text, so swatches, icons and styled values show in the element, in inline controls and in the open dropdown list (a `label` slot of `ListboxSelect` and `SheetChoice`).

### 3.13 Markup toolbar

Markup – headings, lists, quotes, bold, italic, text color, marker and tag – is the `style` option (and `display: "tag"`) of rendered values, not a syntax of its own; there is no Markdown (`- `, `# ` and `**bold**` stay text). Every template field has a small toolbar that sets and unsets the built-in styles (3.17) and the other properties: the textarea editor, the template fields of the dialogs and the template cells of tables.

- It peeks out downwards from a header bar like an extension of it, on every screen size: centered below the header, with the header's surface, covering its bottom border, rounded only at its bottom corners, with its shadow only below and never wider than the header. For a field on the sheet that is the app header – on wide screens right below the mode switch, which sits in the middle; for a field in a dialog it is that dialog's header. It is a manual popover in the top layer, anchored to the header (`--header-anchor`, set by `AppDialog` to its own header; `--app-header` otherwise), so it lies above the dialog's content and keeps its size at every zoom. It slides in from under the header and back (without motion when the system asks for reduced motion). There is one toolbar per header: the app and every dialog own one (`provideMarkupToolbarHost`), and the field that shows markup feeds the toolbar of its nearest host (`useMarkupToolbarField`), so it still slides out after the textarea editor has closed, and moving from one template field to the next keeps it open and only changes its buttons. In **block fields** (3.17) it is shown the whole time the field is edited, also for a bare caret on a plain line; inline-only fields show it only for a selection or a caret in a value, with the text group only (and span styles in Styles). It is hidden while the completion list is open. Its buttons never take the focus from the field.
- **Block group** (block fields only): **Block style** ▾ (Normal, Heading 1–3, Quote, Callout), **Bullet list**, **Numbered list**, **Outdent**, **Indent**. They act on whole lines – every line the selection touches. Bullet and Numbered toggle (the other kind switches); Indent and Outdent switch a list item between the levels of its kind (`bullet1` ↔ `bullet2` ↔ `bullet3`) and are disabled elsewhere.
- **Text group:** **Bold**, **Italic**, **Underline**, **Strike** (toggles), **Text color** and **Marker** (the sheet's colors with swatches, plus "None"), **Tag** (sets `display: "tag"` with a background from the colors, "None" removes the tag with its tooltip), **Styles** ▾ (every named style with its preview that has no button of its own – the sheet's own styles and the built-ins like `small`; bold, the headings, the lists, quote, callout and separator are set by their buttons – as toggles; a block style acts on whole lines like the block group, a span style on the selection; a style is active when it is referenced; disabled when there is none). After a wider gap, the **end group**: **Insert** ▾ (block fields: **Separator** and every table of the sheet – each inserted on a line of its own, `${#table.key}`), **Source** (toggle, Ctrl/Cmd+/: shows the code of the whole field, 3.16) and **Clear markup** (removes the style and the tag with its tooltip; text that was only wrapped is unwrapped again; a declaration that had a `;` keeps it, so a control stays a control). A tooltip is written in the code only.
- **Bold, Italic, Underline and Strike are style references:** they add or remove `#style.bold`, `#style.italic`, `#style.underline` and `#style.strike` (Ctrl/Cmd+B, I, U in every template field, also while the toolbar is hidden), so editing a built-in changes everything that uses it. A literal property written by hand (`fontWeight: "bold"`) is no concern of theirs: they neither show it as active nor remove it. Text color, marker and the other properties are written into the literal map.
- **One source shape** for every place that writes a style: references first, then one literal map – `#style.bold + #style.italic + {color: #color.red}` (each part optional). `src/script/style-source.ts` reads and writes it; the toolbar and the style fields (6.5, 6.9.10) build on it. Any other expression disables the buttons.
- **Wrapping:** a selection becomes **one template string**, code included: `HP ${hp}` made bold is `${"HP ${hp}"; style: #style.bold}` (a `"` or `\` in the text is escaped). A selection that is exactly one value gets the style in that value; a caret inside a value styles that value (the innermost one in nested strings). A button is active when the value around the selection references its style.
- **Option maps** (3.12) are kept as written; the toolbar reads its state only from the written options and adds or changes written options after the last option map, so they win.
- A value whose style is not of the source shape, or a tag with an error, disables the buttons (Clear markup and Insert still work); no hint text is shown, so the toolbar keeps its size. Controls with a fixed value cannot become tags.
- **Layout:** one row on wider screens; on phones two rows – the block group, then the text group.
- The logic is pure TypeScript (`markupAt` and `blockKeyEdit` in `src/script/markup.ts`); `useMarkupToolbar` connects it to a field (a `TemplateTarget`) and `MarkupToolbar` (`src/components/ui`) draws it.

### 3.14 Table lookups

Tables (6.9.7) hold data copied from rulebooks; expressions look values up in them or show them whole.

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

- `#table.key.value_column[key_column: expression]` is the value of `value_column` in the row whose `key_column` matches the expression. Key and value column are chosen per lookup, so one table serves several values and can be looked up backwards (`#table.xp.level[xp: current_xp]`). `[expression]` without a key column looks in the **first column**.
- `#table.key[key_column: expression]` (or `[expression]`) is the **whole row as a map** of column key → value (`slots.slots_2`). Empty cells are left out of the map, so reading one is the usual `unknownKey`.
- The result has the column's type: a number, a string, a boolean, or a color, icon or image reference (a reference cell is checked like `#color.key` – an unknown key is `unknownResource`). A **Template** cell is rendered in the scope of the lookup into a string with markup, its controls read-only; the variables it reads are dependencies of the variable that looks it up (`evaluateVariables`).
- **Matching** is a setting of the table: **Exact** compares strictly like `==` (text is case-sensitive, `3` ≠ `"3"`); **Threshold** takes the row with the largest key that is not above the value, whatever the order of the rows (for the proficiency bonus the rows 1, 5, 9, 13 and 17 suffice). Threshold needs a Number key column and a number value, otherwise it is an error (`thresholdNeedsNumbers`, or the usual type error for the value).
- When several rows match, the first from the top wins (for Threshold the first of the rows with the largest key); rows with an empty key cell never match.
- **Errors** (regular script errors, 3.8): no matching row – a missing exact key or a value below the smallest threshold key – is `noTableRow`; a lookup of an empty cell `emptyTableCell`; an unknown table `unknownResource` (span on the key); an unknown column `unknownTableColumn` (span on the column); `#table.key.column` without `[…]` is `tableNeedsLookup`.
- **A table as a value:** `#table.key` alone is a value of the type `table` (a reference, 3.11): like an image it can be stored in variables, chosen with conditions and compared by key, but never joined with `+` (`tableNotJoinable`). Rendered, a table is always a block (3.17): in a block field it breaks around itself (indented when it sits in a block with `indent`); in an inline-only field and as a tag it is `tableNotInline` and renders as its source. A named textarea keeps it in its value.
- **Look** (`RichTable`): a full grid of 0.5 pt lines in `border` around every cell and around the table, inset shadows over the cell edges so they never add height. The header row shows each column's label (or key), bold. Number columns align to the end, the others to the start. Cells render like values: numbers formatted, Yes/No as disabled checkboxes, colors as swatches, icons, images, Template cells as rich text with blocks. Columns are as wide as their content, the table never wider than the text box (then cells wrap). A row is a whole number of text lines.
- **Template cells** are block fields: `${…}`, `@{…}`, blocks and controls; a declaration is `declarationNotFixed` (a table declares no variables, `declaresVariables: false` of the template options, `parseTemplateCell`). The `script` store renders them (`tableCellsOf`). **Controls in template cells** work where the field that shows the table allows controls (a textarea in fill mode, inheriting its Enabled when): a change rewrites the cell in the table resource as one undo step (`replaceInTableCell` of the editor store), and the undo toast names the table (with Show). The same table rendered twice shows the same values.
- **Parsing:** `#table`, `.` and the table key, an optional `.` and value column, then `[`, an optional key column followed by `:`, the expression and `]` – the `lookup` node of the AST (`src/script/parser.ts`), evaluated with `tableOf` of the scope (`src/script/tables.ts` has the matching).
- **Uses** (6.9.2): a lookup is a use of the table, of its named columns and – without a key column – of the first column; `#table.key` alone is a use of the table, renamed with it and copied along with copied elements. Completion offers it. Renaming the table or a column rewrites the lookups (6.9.7); map access on a row map (`slots.slots_2`) is not touched, like other access keys.

### 3.15 Functions

Functions are named procedures, written by the sheet author, that **change values** of the sheet. They run only when a **button element** (4.2) is pressed in fill mode – never while the sheet is evaluated. Expressions stay pure: functions cannot be called from `${}` or `@{}`. Functions change values only, never the layout or the configuration of elements. They are edited in the Functions tab of the resources (6.9.9).

Example: a sheet declares `HP: @{health = 12}` in a textarea and has a button "Take 3 damage" that runs `take_damage(health, 3)`:

```
function take_damage(ref target, amount) {
  // never below zero
  target -= amount
  if (target <= 0) {
    target = 0
    @unconscious = true
  }
}
```

Pressing the button rewrites the textarea text to `HP: @{health = 9}`. The author writes only the body; the signature line and the closing brace are the frame of the editor.

**Language** – a small statement language built on the expression language (3.2–3.4): the same literals, operators, types, resource references and table lookups (3.11, 3.14) and built-in functions.

| Statement                                                   | Meaning                                           |
| ----------------------------------------------------------- | ------------------------------------------------- |
| `let name = expression`                                     | declares a local variable, visible in its block   |
| `name = expression`, `+=`, `-=`, `*=`, `/=`                 | assigns a local variable or a `ref` parameter     |
| `@name = expression`, `@name += …`                          | assigns a sheet variable                          |
| `if (condition) { … } else if (condition) { … } else { … }` | the condition must be a boolean                   |
| `other_function(argument, …)`                               | runs another function (functions return no value) |

- **Lines:** strictly **one statement per line**, there is no `;`. `if (…) {` opens its block on the same line, `}` closes it on a line of its own, `} else {` and `} else if (…) {` continue it. Empty lines are allowed; indentation has no meaning. `//` starts a comment up to the end of the line, never inside a string.
- **Names:** `@name` always means a **sheet variable** – for reading and for writing. Names without `@` are only parameters and local variables. A `let` may not reuse the name of a parameter or of a local variable visible at that place (`shadowedName`); sibling blocks may each declare their own.
- **Assignable sheet variables** are the values that can also be changed by hand: number, checkbox and choice elements, and declarations with a fixed value in textareas (`@{health = 3}`: a literal number, string or boolean). A computed declaration, a named textarea, a variable defined more than once or an unknown variable is not assignable (`notAssignable`, `unknownVariable`). A disabled control (4.5) stays assignable. Writing a declaration rewrites its literal in the textarea text; writing an element sets its stored value.
- **Types when writing:** the new value must have the type of the current one (number, boolean, plain string – `plainTextRequired` for text with markup). A choice only accepts one of its keys. Numbers are not clamped to a range, like stored values (4.3).
- **`random(min, max)`** returns a random integer between `min` and `max`, both included – only inside functions (`randomOutsideFunction` elsewhere).
- **No loops and no return values**, so every function ends after a bounded number of statements.
- **Parameters:** **value parameters** (`amount`) receive a value – the argument is any expression, evaluated when the button is pressed; assigning one is an error (`valueParameterAssigned`). **Reference parameters** (`ref target`) stand for an assignable sheet variable: reading `target` reads it, assigning `target` writes it. Their argument must name an assignable sheet variable – in a button a variable name, in a call `@name` or a `ref` parameter of the calling function (`notAReference`). Parameter names are identifiers, unique within the function and not reserved; parameters are untyped.
- **Names of functions** are identifiers, unique among the functions and not reserved (built-in functions, `true`, `false`, `let`, `if`, `else`, `ref`, `function`). Functions have their own namespace, separate from the variables.
- **Running** (`runFunction` in `src/script/function-runner.ts`, `runButton` of the `script` store): statements run in order on a **working copy** of the values, and every assignment is visible to the following statements right away – values derived from it included, because the sheet is evaluated again on the working copy. Only when the function finishes without an error are all changes applied at once, as **one undo step** whose note names the button's label (6.6). On an error nothing changes.
- **Errors while editing** are checked for every function (`checkFunctions` in `src/script/function-check.ts`): syntax errors (`invalidStatement`, `unclosedBlock`, `unexpectedClosing`), unknown sheet variables, locals (`unknownLocal`) or functions, assigning something that is not assignable, a value parameter assigned, a shadowing `let`, wrong argument counts and **recursion** (direct or indirect, `recursion`), so a function always ends. They show in the Edit function dialog, and a button that runs a function with errors – or one of the functions it calls – is disabled with `functionHasErrors`.
- **Errors while running** (type errors, division by zero, a value that is none of a choice's keys, an unknown map key): nothing changes, the button shakes briefly (not with reduced motion) and an error toast names the function, the line and the error: "take_damage, line 3: Expected a number, got a string".
- **Technically:** a body is parsed line by line (`parseFunctionBody`, `src/script/function-body.ts`, on top of the expression parser), with spans into the body text, so errors, highlighting, uses and renames work on the source like in templates.

### 3.16 Script editor and live preview

Every field that takes script is one editor (`ScriptEditor` in `src/components/ui`, built on CodeMirror 6; `ScriptInput` adds the completion of 3.9 and the markup toolbar of 3.13): the sheet's textarea editor, the template fields of the dialogs (text and label content, option labels, button label and confirmation, the number element's unit), the expression fields (`ƒx`) and function bodies.

- **Live preview** (templates): expressions (`${…}`, `@{…}`) stay **rendered** while editing – drawn by the same components as on the sheet (`PresentedValue`, tags static) as atomic widgets – and only the expression the cursor **touches** (at either edge or inside) shows its source, in the monospace code style and tinted. Arrow keys walk through its source; it renders again when the cursor leaves. A click or tap on a rendered expression puts the cursor into it. An unfinished expression (`${foo` without `}`) is text until it is closed.
- **Selection:** expressions entirely inside a selection stay rendered – the editor draws the selection itself as one band as high as the text, through text and rendered expressions alike (tags and controls are tinted by it) – and are copied, cut or deleted as a whole; only an expression a selection starts or ends in shows its source. Extending a selection with the keyboard (Shift with the arrow keys) steps over a rendered expression as a whole, like the mouse; only a selection that starts inside an expression selects within its source. Copying copies the source text.
- **Errors:** an expression with an error always shows its source, marked red.
- **Empty renderings** (`${""}`) show a small tinted placeholder in the editor.
- **Inline controls** in the editor are rendered but not operable; a tap puts the cursor into their source.
- **Markup** behaves like every expression: touching it shows its source – except **template strings**: while the caret is in the text of a string value, its wrapper (`${"` and `"; style: …}`) stays hidden and the styled text, its marker and bar are drawn; typing goes into the string (a typed `"` is escaped, a typed `${` is code). A value's options are only edited in **Source mode** (Ctrl/Cmd+/ or the Source button of the toolbar), which shows the code of the whole field, or in its source while touched for values that are no template strings.
- **Blocks** in a block field (3.17) are drawn line by line with their indent and their (counted) list marker in front of the line (`blockLineDecorations`).
- **Block keys** (block fields, `blockKeyEdit` in `src/script/markup.ts`): **Enter** in a block starts the next one with the same style and moves the rest of the text into it; Enter in an empty one removes it and ends the list. **Shift+Enter** is a line break inside the block (a newline in its string). **Backspace** at the start of a block removes its block style (and unwraps the text when nothing else is left). **Tab / Shift+Tab** in a list item indent and outdent it; elsewhere Tab keeps moving the focus.
- **Tint:** rendered expressions are tinted in the editor and in design mode; only the sheet in fill mode shows none. On the sheet the tint is the sheet's primary color, in dialogs the UI's; dialog fields draw rendered content in the colors the sheet renders (`colorVariables`). In single-line fields images are scaled to the line height, so the field keeps its height.
- **Font:** plain text keeps the font and size around it (the sheet's on the sheet), so starting an edit moves nothing. Expression fields and function bodies are code: every character is monospace, colored by `expressionMarks`/`functionBodyMarks`, without a live preview.
- **Keys:** single-line fields stay single-line (Enter adds no line break, pasted line breaks become spaces); Ctrl/Cmd+Z inside a field undoes typing in it (the editor's history). Function bodies add the editing keys of 3.15.
- **The textarea editor** writes its text to the sheet while typing without an undo step (so the preview and everything depending on the textarea follow live); leaving the editor commits it as one step (`finishEditing`). The editor starts on a tap with the cursor at the tapped place (a value maps to the end of its source) and keeps the rest of its behavior (2).

### 3.17 Rich text: spans, blocks and built-in styles

Textareas and text elements get headings, lists, quotes, callouts, separators and tables without a syntax of their own: everything that is not plain text is a rendered value with a `style` (3.12).

- **Three levels** use the same properties; each uses what it can and **ignores the rest silently**:

  | Level       | Is                                                    | Uses                                                                                                                                                                                       |
  | ----------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | **Span**    | a rendered value without `block: true`                | the text properties (color, background, font size, weight, style, underline, strikethrough)                                                                                                |
  | **Block**   | a rendered value with `block: true`, in a block field | the text properties for its whole text, `textAlign`, the box properties (border with its sides, radius, box background, horizontal padding – vertical padding is ignored so text stays on the grid), `marker`, `markerStart`, `indent` |
  | **Element** | the element's Style                                   | as before, plus `underline`, `strikethrough` and `borderSides`; `block`, `marker`, `markerStart` and `indent` are ignored                                                                   |

- Only `block: true` makes a block – a box background or a marker never turns a span into a block.
- **Block fields:** textarea contents, the content of text elements, tooltips and the template cells of tables. Every other template field – labels, option labels, button labels and confirmations, the number unit – is inline-only: there a block renders as a span. Tags are always spans.
- **A block breaks around itself:** it always starts and ends a line – text before it on the same source line stays on the line above, text after it starts a new line. The line break written right after it belongs to it and never adds an empty line. Never an error.
- **Nesting:** a block inside a block's string nests inside its box (a quote holding a list). A block inside a span breaks the span around itself and keeps the span's text properties.
- **Lists:** a block with a `marker` is a list item: the marker in the last indent cell, the text starting at the indent and wrapping with a hanging indent (line breaks inside the item too). Wide markers (`12.`, `aa.`) may reach to the left of their cell. Runs of list items are drawn as `ul`/`ol` with `li`; every other block is a block element of its own.
- **Counting:** consecutive blocks with the same counter marker and indent count up (1, 2, 3 / a, b, c / i, ii, iii), from `markerStart`. Blocks with a greater indent in between do not interrupt the run; anything else at the same or a lower indent – an empty line too – restarts it. A counter is drawn with a period (`1.`, `a.`; `src/script/list-markers.ts`).
- **Separator:** an empty block with a bottom border, `${""; style: #style.separator}`: the rule lies on the grid line under the empty line and spans the full width.
- `textAlign` on a block aligns its text; markers stay at the start.
- **Outside the sheet** (dialog fields, tooltips, the Variables tab) an indent cell keeps its relation to the font (about 1.4 em).
- **Technically:** `layoutFlow` (`src/script/flow.ts`) turns rendered parts into lines, blocks, lists and embedded blocks (a table); `RenderedText`/`RenderedValue` with `blocks` draw them with `RichFlow`, running text with `RichInline`, values with `PresentedValue`. Inline controls get their actions from the field that renders them (`provideControlActions` in `src/components/sheet/control-actions.ts`: change, preview, cancel, disabled) – a textarea writes into its value, a template cell into its table; without a provider (previews) they do nothing.

**Built-in styles** are seeded into every sheet with fixed keys (`BUILT_IN_STYLES` in `src/model/sheet-styles.ts`): listed first in the Styles tab with a "Built-in" mark, their expressions editable, but they cannot be renamed or removed, and their keys cannot be taken by other styles. Edit style has **Reset to default** for them.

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

- Headings grow their lines to the next half grid line, as every font size does.
- **Built-in resources:** built-in styles and theme colors (6.9.4) follow one rule – Reset to default in their edit dialog, a sheet that lacks one gets it with its default when it is loaded, and a sheet whose own style already has a built-in key keeps that style's expression as the built-in. When pasted, built-in resources are never copied: the target sheet has its own (`isBuiltIn` of a `ResourceKind`).
- **Named textarea values** keep their blocks: `${notes}` in a block field renders them; in an inline-only field they render as spans.

## 4. Elements

### 4.1 Common properties

Every element has:

- `id` – `crypto.randomUUID()`
- `type`
- `x`, `y`, `w`, `h` – integer grid cells, `x`/`y` zero-based from the top left
- `z` – stacking order within the page
- `style` – an expression with a map result (3.12), `""` by default, which means the defaults: 10 pt, regular, `start` (numbers `center`), the color `ink` (checkbox, choice and number: `primary`, a checkbox the contrast color of its fill), no background (fills `primary`, 3.12), no border (textarea, number and choice dropdowns: 0.5 pt `border`, radius 3 pt; shapes: 0.5 pt `border`), no box background, no padding. Its properties are the text properties `color`, `background`, `fontSize`, `fontWeight`, `fontStyle` and `textAlign` and the box properties `borderWidth`, `borderStyle`, `borderColor`, `borderRadius`, `boxBackground`, `padding`, `arrowStart` and `arrowEnd`; an element uses the ones that apply to it (3.12). A named style (`#style.key`, 6.9.10) with errors is `styleHasErrors` at its reference. An invalid style is an error of the element (badge, Style field), and the element keeps the defaults. The style is a place of uses (6.9.2) and a locate target.
- `visibleWhen` – an expression with a boolean result, `""` by default (always visible, 4.4)
- `enabledWhen` – fillable elements only (textarea, number, checkbox, choice, button): an expression with a boolean result, `""` by default (always enabled, 4.5)
- `group` – the id of the element's group, `null` by default (4.4)
- **Line height follows the grid:** 1.25 × the font size, rounded up to a multiple of half a cell. With the default 5 mm cells, up to 11 pt get 5 mm lines (the default size fills exactly one cell per line), 12 to 17 pt 7.5 mm, 18 to 22 pt 10 mm. So lines of every element sit on the (half) grid; rows of radio buttons have no extra gap.

Elements may overlap. Content that does not fit scrolls inside the element; in design mode an overflowing element shows a warning indicator in its bottom-right corner (measured on what design mode shows, i.e. the rendered text).

### 4.2 Element types

| Type       | Configuration                                                                                                                                                                                                                                                                                                                                                                                                           | Value (in `values`)                     |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `text`     | `content` (template, `${}` only)                                                                                                                                                                                                                                                                                                                                                                                        | –                                       |
| `label`    | `content` (template, `${}` only), `for` (element id or `null`)                                                                                                                                                                                                                                                                                                                                                          | –                                       |
| `textarea` | `name` (`""` = no variable)                                                                                                                                                                                                                                                                                                                                                                                             | raw content (template, `${}` and `@{}`) |
| `number`   | `name`, `min`, `max`, `step` (expression strings, defaults `0`, `20`, `1`), `stepButtons` (default `false`), `display` (`dropdown` or `progress`), `orientation` (`horizontal` or `vertical`, only used by `progress`), `segments` (expression string, default `0`, only used by `progress`), `decimals` (expression string, `""` = automatic), `sign` and `grouping` (default `false`), `unit` (template, `""` = none) | number                                  |
| `checkbox` | `name`, `display` (`square-checkmark`, `square`, `circle-checkmark` or `circle`)                                                                                                                                                                                                                                                                                                                                        | boolean                                 |
| `choice`   | `name`, `options: { id, key, label }[]` (`label` is a template), `display` (`dropdown`, `radio` or `segment`), `orientation` (`vertical` or `horizontal`, only used by `radio`)                                                                                                                                                                                                                                         | selected key                            |
| `image`    | `source` (expression string, `""` by default), `fit` (`contain`, `cover` or `stretch`, default `contain`)                                                                                                                                                                                                                                                                                                               | –                                       |
| `shape`    | `display` (`rectangle`, `ellipse` or `line`), `closed` (default `false`, lines only), `points` (`[x, y][]` in half cells relative to the box, lines only, at least 2)                                                                                                                                                                                                                                 |
| `button`   | `label` (template), `function` (a function's name, `""` = none), `arguments` (parameter name → expression string), `confirmation` (template, `""` = none)                                                                                                                                                                                                                                                               | –                                       |

New choice elements are vertical, new number elements horizontal.

- **Label** renders a real `<label for>`, so the target is named by it. Clicking it in fill mode only **focuses** the target (with a visible focus ring) to show what it belongs to – it never toggles a checkbox, opens a dropdown or starts editing a textarea, because a label looks like empty space and must not change anything by accident. It is positioned independently and does **not** move with its target.
- **Number** (default `dropdown`):
  - `dropdown`: a dropdown listing every value of the range; its list has a maximum height, scrolls and opens with the current value centered. Only absurdly large ranges (more than 1000 values) fall back to `<input type="number">` to keep the page responsive.
  - `progress`: a bar that fills the element (its thickness is the element's size), framed like the other controls. The fill in the theme color `primary` shows the value relative to `min`…`max`, the empty part a light tint of it; a value outside the range shows an empty or full bar (the stored value is kept). Horizontal or vertical (filled from the bottom, `orientation`). The bar shows no number – `${hp}` next to it does. Dragging changes the value live, so dependent values follow; tapping a position jumps there; arrow keys step; the value snaps to `step` within `min`…`max`. One drag is one undo step. Pointer input is handled by the app on every platform, without a visible thumb: the native `<input type="range">` is invisible and stays for focus, keyboard and assistive technology. On touch the bar's axis decides: a horizontal bar takes horizontal drags and leaves vertical swipes to the page, a vertical bar the other way round. `segments` draws thin dividing lines every `segments` values, counted from `min` (`segments: 5` on 0…20 draws lines at 5, 10 and 15); `0` draws none, and lines are drawn however dense they get. No fallback for large ranges is needed.
  - **Formatting:** the Variable tab has the number formatting of 3.12 as fields (`NumberFormatSettings`): Decimals (an expression field, empty = automatic), Sign and Grouping (switches) and Unit (a template field: `kg` or `${#icon.coin}`). The number is formatted in the field, the list and the stepper; a focused field shows the plain number. Errors of Decimals and Unit mark their fields and count in the error badge.
  - Optional −/+ buttons (`stepButtons`, off by default) sit beside the value or bar as an extra – left and right, or above (+) and below (−) a vertical bar; they are hidden when the element is too small for them.
- **`display`** is the general name for how an element is shown. Elements and inline controls (3.10) use the same name and values, and each kind has one shared component for both (`SheetCheckbox`, `SheetChoice`, `SheetNumberInput`). Switching the display never changes the size of the element.
- **Checkbox** is a native `<input type="checkbox">` styled via `appearance: none`, a square or a circle (`display`, default `square-checkmark`). With a checkmark (`square-checkmark`, `circle-checkmark`) a checked box is filled completely and shows a checkmark; without (`square`, `circle`) it shows a filled inner square or circle. Inline checkboxes in textareas share this look.
- **Choice** (default `dropdown`) chooses one of its options:
  - `dropdown`: a dropdown listing the option labels.
  - `radio`: radio buttons, stacked or in a row (`orientation`, wrapping when the row is full). Switching to another display keeps the stored orientation.
  - `segment`: a segmented control – one frame around segments of equal width that fill the element; the chosen one is filled with the theme color `primary`. A label that does not fit is truncated with an ellipsis (no wrapping, no scrolling). Always horizontal.
  - A label may target a choice in every display; clicking the label focuses the chosen option (the first one when none is chosen).
- **Image** shows one image in its box (`SheetImage`, 3.11). `source` is an expression (`ƒx`, like `min`) whose result must be an image – `#image.portrait`, `wild_shape ? #image.bear : #image.portrait`; another type is `expectedType`, an unknown key `unknownResource`, both shown by the error badge and in the Source field. `fit` decides how the image fills the box: Contain (the whole image, letterboxed), Cover (filled, cropped) or Stretch. Without a valid source, design mode shows an image icon in the element's dashed box; fill mode and print show nothing. A missing file or a link that cannot be loaded shows the placeholder of 3.11, filling the box. New image elements from the toolbar are 10 × 10 cells without a source. The image element has a Style tab with the box properties only (border, radius – the image is clipped to it –, box background, padding). Its source is a place of uses (6.9.2), renamed with its references and a locate target.
- **Button** runs a function of the sheet (3.15) when it is pressed in fill mode. It is a native `<button>` with no name and no value (no variable source), element only – there is no inline button. By default it is filled with `primary` and its contrast color as text (`$sheet-fill`/`$sheet-on-fill`); the Style's `background` and `color` override it, and its text has the font size, weight and alignment of the style. It has no display variants; disabled, it is dimmed.
  - **Label:** a template (`${#icon.heart} Heal (${heal_amount})`); the undo toast and the header of the confirmation show it as rendered, with its icons, colors and styles (the function name when it renders as empty text).
  - **Function and arguments:** the function is stored by name, the arguments by parameter name: ordinary expressions with plain variable names (`level * 2`) for value parameters, a variable name for `ref` parameters. Renaming the function rewrites the name in every button; renaming parameters follows them (6.9.9).
  - **Confirmation:** optional and off by default. A button with an empty confirmation, or one that renders as empty text (`${""}`), runs its function right away. A set confirmation is asked first in a small dialog (`ButtonConfirmationDialog`): the button's rendered label as its header, the rendered question, **Cancel** and **Confirm**.
  - **Disabled by errors:** a button whose function is missing (`functionRequired`, `unknownFunction`) or has errors (`functionHasErrors`, also in a function it calls), or whose arguments have errors (`missingArgument`, wrong count, `notAssignable`, `notAReference`, evaluation errors) is disabled and shows the error badge with all its problems. An error in its Enabled when alone leaves it enabled (4.5).
  - **New button:** label "Button", no function, no confirmation – disabled with "Choose a function" until one is picked; 6 × 2 cells.
  - **Design mode:** pressing it selects it, like every element; the label is rendered like in fill mode, as the option labels of a choice are (controls look the same in both modes).
- **Shape** is a static drawing (no value, no content): a rectangle, an ellipse or a line (`display`, a segmented control with icons in its **Shape** tab; it has the tabs Shape, Style – box properties only – and Layout). Without a style it is drawn 0.5 pt solid in `border`, without fill and (rectangles) without radius; `boxBackground` fills it. An ellipse fills its cells (a circle in a square area) and ignores `borderRadius`.
  - **Adding:** the add menus list the three displays as entries of their own – Rectangle (8 × 4 cells), Ellipse (4 × 4) and Line (8 × 1, `SHAPE_SIZES`). The display can be changed afterwards: switching to Line draws a horizontal line across the current box, through the middle of its middle row, and fits the box to it (one cell high); switching away drops the points (undo brings them back).
  - **Pointer:** in design mode a shape is picked only on its drawn parts – its stroke (with a few screen px of tolerance, more on touch screens) or its fill – so a press on the empty inside reaches the elements below; the selection rectangle includes shapes as usual. In fill mode shapes never take the pointer, so controls under a shape stay usable.
  - Shapes have Visible when and groups like every element.
- **Lines** are a list of `points` (2 or more, `src/model/shapes.ts`), stored relative to the element's top-left corner in **half cells** (the half grid the text lines follow): `[[0, 1], [16, 1]]`. The box is always the smallest box of whole cells around the points (`fitLine`, kept inside the page): moving a point outside it grows the box, moving the element moves all points, and resizing it (Layout fields) scales the points, snapped to half cells again (`resizedLine`).
  - **Closed** (a switch in the Shape tab) connects the last point with the first; a closed line is a polygon filled with `boxBackground`, without arrowheads.
  - `borderRadius` rounds the corners between segments; `borderWidth`, `borderStyle` and `borderColor` draw the line; `arrowStart`/`arrowEnd` add arrowheads (open lines only), their size following the border width with a minimum.
  - **Editing points (design mode):** when a line is the only selected element it shows a handle on every point and a small "+" in the middle of every segment instead of the resize handles (`LinePointHandles`). Dragging a point moves it (snapped to half cells, previewed, one undo step when the drag ends); dragging a "+" inserts a point there. A point handle is a button: arrow keys move its point by half a cell (Shift: two cells), Delete/Backspace remove it, and its context menu (right click or long press) has "Remove point". At least two points remain. The handles keep their size on screen at every zoom and are larger on touch screens.
- `name` is required for number, checkbox and choice, optional for textarea. New input elements get a unique default name (`number_1`, `checkbox_1`, `choice_1`) so they work right away.
- Option keys are required and unique within their element; every option also has a stable `id`.
- `min`/`max`/`step` (and `segments` of a progress bar) are expressions evaluated with all variables (e.g. `strength * 2`), so ranges can depend on other inputs. Like in templates they may also be written as `${strength * 2}`. They must evaluate to numbers, `max >= min`, `step > 0` and `segments >= 0`; otherwise the element has an error (shown by its error badge) and displays its current value without dropdown, bar and buttons – the value itself is not marked with `?`. `segments` is only evaluated while the display is `progress`.

### 4.3 Values and defaults

`values` holds only what the user actually entered. Missing or mistyped values fall back to a default:

| Element  | Default value                                                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Textarea | `""`                                                                                                                                                   |
| Number   | the evaluated `min` (`0` if `min` is invalid)                                                                                                          |
| Checkbox | `false`                                                                                                                                                |
| Choice   | the first option's key, or `""` without options; a stored key that no longer exists also falls back (removing an option also removes its stored value) |

Number values are not clamped to their range in the data; ranges may depend on other variables, and a value outside the current range is kept as is.

### 4.4 Visibility and groups

Parts of the sheet can be switched in fill mode – e.g. tabs "Attacks | Spells | Notes" on the same area, controlled by a choice element shown as `segment`. There is no accordion element: collapsing is covered by visibility.

#### 4.4.1 Visibility condition

- **Every element** and **every named group** may have a **visible when** expression with a boolean result: `tab == "spells"`, `wild_shape`, `level >= 3`. `""` (the default) means always visible.
- An element in a group is visible only when **both** its own condition and the group's are `true`.
- Hidden means **not shown only**: variables of hidden elements still exist, keep their values and are evaluated as usual, so switching a tab never changes a calculation. Hidden elements are not rendered, so their inputs are not reachable with Tab either.
- A condition with an error or without a boolean result (`tab == `, `level`) **keeps the element or group visible** and shows the error in its badge (`expectedType` for a result of another type), so nothing disappears silently.
- **Element field:** "Visible when" in the **Layout** tab of the element configuration, below position and size – an `ƒx` field with type `boolean` and completion. It is a place of uses (6.9.2, "Visible when") and a locate target like the other expression fields.
- **Labels** follow only their own condition: a label whose `for` element is hidden stays visible unless it is hidden itself (group it or give it the same condition).
- **Design mode** hides the same elements as fill mode, so overlapping tabs do not pile up. The toolbar switch **Show hidden elements** (design mode only, 6.1) shows them dimmed; dimmed elements can be selected and edited like any other, and their accessible name ends with "(hidden)". The switch is kept for the session only (off at every app start); turning it off drops hidden elements from the selection.
- **Switching tabs while designing** works through fill mode: change the controlling value there and go back to design mode. Inputs stay non-interactive in design mode.
- **Locate** (Variables tab, problems, uses, the undo toast's Show) to a hidden element switches to design mode, turns on Show hidden elements and selects and highlights the element; a hidden textarea is not edited in fill mode but selected like that.
- **Printing** (todo 15) prints the current state, like fill mode shows it.

#### 4.4.2 Groups

- **Anonymous groups** (no key) only move several elements together. They have no configuration dialog and no condition. An anonymous group **always has at least 2 elements**: whatever leaves it with fewer – Remove from group, deleting or cutting elements, dragging an element to another page, an element joining a named group – dissolves it (its last element becomes ungrouped) in the same undo step (`settleGroups` of the sheet store).
- **Named groups** (`resources.groups`, 8.1) have a key and an optional visibility condition and are listed in the **Groups** tab (6.9.8). A named group may exist without elements (it stays when its last element leaves or is deleted) and can get elements again later.
- A group holds any number of elements. **An element belongs to at most one group**, and groups are **flat** (no groups in groups). All elements of a group lie on **one page**; an empty named group belongs to no page until it gets an element. Elements store the group's id (`group`), anonymous groups exist only as that id.
- **Creating and dissolving** (design mode): context menu **Group** (Ctrl/Cmd+G) makes an anonymous group of the selection – disabled for fewer than 2 selected elements, while the selection contains an element that already belongs to a group (ungroup first) or elements of several pages. **Ungroup** (Ctrl/Cmd+Shift+G) removes the elements of the selected groups from them; an anonymous group disappears, a named one stays empty.
- **Naming:** the context menu of a selected anonymous group offers **Name group…**, which opens the **Edit group** dialog with an empty, required key; saving makes it a named group with the same id. A selected named group's context menu offers **Edit group…** instead.
- **Edit group** (`EditGroupDialog`, logic in the `group` store) is a resource edit dialog like Edit color (`useEditedResource`, Save/Cancel, one undo step): **Key**, **Visible when** (`ƒx`, `boolean`, checked live against the sheet), the group's **elements** as its uses (with locate), and **Remove**, which ungroups the elements and keeps them (asks first when the group has elements, listing them).
- **Joining and leaving:** the Layout tab has a **Group** dropdown (None, the element's anonymous group as "Unnamed group", and the offered named groups), the context menu **Add to group ▸** (the offered named groups) and **Remove from group** (while no whole group is selected). Only named groups on the element's page and empty groups are offered, so a group stays on one page. Elements dragged to another page without the rest of their group leave it.
- **Selecting (group first):** a click on an element of a group selects the whole group; a second click on an element of the already selected group selects only that element, and while a single element of a group is selected, a click on another element of that group selects just that one. Shift/Ctrl+click toggles whole groups, and a selection rectangle that touches an element of a group selects the whole group. Focusing a grouped element with the keyboard selects its group like a click. Dragging moves what is selected; a selected group of several elements has **no resize handles** (to resize an element, select it inside the group). A **double click** always opens the configuration of the element under the pointer – Edit group opens only from the context menu, the group's problems and the Groups tab.
- **Look in design mode:** a selected group of several elements gets one outline around all its shown elements and, when it is the whole selection, a caption with a group icon, "Group" and its key. While a single element of a group is selected, the group's outline is dashed and the element's caption names the group (its key or "Unnamed group").
- **Group badge:** a group whose condition has an error shows an **error badge of its own** at the top-right corner of its shown elements, in both modes. Its problems panel (`ProblemsPanel`, shared with elements) lists the problem with a locate button that opens Edit group.
- **Actions on a selected group** apply to all its elements: Cut, Copy, Duplicate, Bring to front, Send to back, Delete. Deleting a named group's elements keeps the (empty) named group.
- **Duplicate and paste always create new groups:** copies of a group's elements form a new group – an anonymous group a new anonymous group (a single copy stays ungrouped), a named group a new named group with the same condition (variables renamed like the copies, 6.4) and the key with a `_2` (`_3`, …) suffix when it is taken. Copies never join an existing group, so groups do not go through the paste dialog. The clipboard carries the named groups of the copied elements (`groups`, 6.7).
- Groups are no values: there is no `#group.key` reference. Renaming a variable rewrites the conditions of elements and groups like every other expression (6.5).

### 4.5 Enabled when

One system for every fillable control: **number, checkbox, choice, textarea and button elements** and the **inline controls** of textareas (3.10) can be disabled by a condition.

- **Elements:** `enabledWhen`, an expression with a boolean result (`has_bow`, `arrows > 0`), `""` by default (always enabled). The field **Enabled when** (`ƒx`, `boolean`) sits in the **first tab** of the configuration – Variable or Button –, below the element's own fields. Text, label and image elements have nothing to fill and do not have it.
- **Inline controls:** the option `enabled` (3.10).
- **Disabled:** while the condition is `false`, the control is a native disabled control, dimmed in the disabled look of the shared components (`SheetCheckbox`, `SheetNumberInput`, `SheetChoice`, the button): not focusable, no dropdown, no drag, no −/+; a label targeting it does nothing. The value stays readable and counts for the sheet as before. Design mode is unaffected.
- **Textarea:** a disabled textarea is locked as a whole – the textarea editor does not open, and every inline control inside it is disabled too, whatever its own `enabled` says. Its rendered text stays readable. Locate (6.9) still opens the editor, so a place inside it can be shown.
- **Functions** may still write a disabled value (3.15): Enabled when only blocks changes by hand, so `enabledWhen: false` makes a value that only buttons change.
- **Errors:** a condition that is not a boolean or has an error leaves the control **enabled** and shows the error in the element's badge and at the field – a typo never locks a value. A button is still disabled by errors of its function or its arguments (4.2).
- **Independent of visibility:** Visible when (4.4.1) hides, Enabled when locks; an element can have both.
- **Uses and renaming:** the condition is a place of uses ("Enabled when"), renamed with variables and resources, and a locate target (6.9.2). `script.isDisabled` decides it for elements; inline controls carry `disabled` (`presentDeclaration` in `src/script/controls.ts`).

## 5. Layout

- **Page size** in millimeters: presets A4, A5, Letter, or custom width/height.
- **Grid cell size** in millimeters (default 5 mm). Columns/rows are `floor(page size / cell size)`; leftover space becomes an even page margin.
- **Pages:** `pages[]`, shown stacked vertically. Pages can be added, removed, renamed and reordered in the Pages tab of the settings (6.10).
- **Page names:** every page has a `name`, shown above it in the editor. A new page gets "Page n" with the next number not taken yet (the first page of a new sheet is "Page 1"). The name is fixed from then on – reordering never renumbers pages – and the user can change it freely. A switch per page (`showName`, on for new pages) controls whether the caption is shown. Without a caption – switched off or an empty name – assistive technology still hears the name, or "Page n" by position when it is empty.
- **Rendering:** each page is a native CSS grid (`grid-template-columns: repeat(var(--columns), var(--cell-size))`), each element sets `grid-area`. TypeScript only converts pointer positions to cells while dragging.
- **Zoom:** 25 %–400 %, relative to the base size: 100 % is the page at actual size (CSS millimeters, i.e. 96 dpi – browsers do not expose the physical pixel density and screen calibration was deliberately left out), or fitted to the viewport width when the viewport is narrower than the page (phones). Every sheet opens at 100 %. "Fit width" in the zoom menu enlarges the page to the viewport width on wide screens. Implemented in CSS: each page is scaled with `scale` inside a frame of the scaled size, so text is always laid out at its real size (line breaks never change with the zoom). CSS `zoom` is not used – Safari resizes text under it (text boosting, minimum font size).
- Ctrl+mouse wheel, trackpad pinch and two-finger pinch on touch screens zoom the sheet (continuously, around the pointer or the fingers) instead of the browser. Browser pinch and double-tap zoom are disabled app-wide (`touch-action: pan-x pan-y`, plus `maximum-scale=1` against the iOS zoom into focused fields), so there is only one zoom and fixed UI never drifts out of view. Ctrl/Cmd + `+` / `-` step through the zoom levels, Ctrl/Cmd + `0` returns to 100 %.
- The app behaves like a native app: long presses and double clicks never select UI or sheet text and do not open the iOS callout. Only inputs and the textarea editor allow text selection.
- Grid lines are not shown permanently. Design mode is marked by a construction-tape frame (yellow/black stripes) around every page instead.
- In design mode every element shows its box as a thin dashed line inside its grid area, so empty elements can be found. Elements with a frame of their own (textarea, number, choice as dropdown or segment) show only that frame; the dashed line appears on hover.
- Labels are vertically centered in their box, all other text starts at the top.
- Fill mode focus order follows position (top-left to bottom-right).
- Default new sheet: A4, 5 mm grid, one page, the default theme colors and the standard colors (6.9.4).

## 6. Editor UX

The editor is the only page. Everything else happens in dialogs, popovers and context menus.

Dropdowns (choice elements shown as `dropdown`, number elements, inline controls, dialog fields) are not native `<select>`s: their list is placed inside the content next to the dropdown, so it scrolls with the page instead of trailing behind it on iOS. It opens below the dropdown, or above it when there is no room, and stays within the visible area. Keyboard: arrows, Home/End, Page Up/Down and typing move through the list, Enter/Space choose, Escape and Tab close it; a tap or click outside closes it, scrolling does not.

### 6.1 Toolbar

Sheet name with its save location, save status and file menu, mode switch (Design/Fill), add element (design mode), Show hidden elements (design mode, an eye toggle, 4.4.1; in the menu with resources and settings on the narrowest screens), undo/redo, resources (lucide `library-big`), settings (lucide `settings`, 6.10), zoom. On narrower screens the toolbar has two rows: the name on the left and the zoom on the right on top; the mode switch on the left and undo/redo, add element, resources and settings on the right below. Segmented controls show only their icons when there is not enough room for their labels; the mode switch shows its labels from 576 px on (like the save status), so it does not change when the buttons next to it change with the mode. Below 340 px the resources and the settings share a menu button (☰), so the toolbar still fits down to 280 px. The sheet name is applied when its field is left (or on Enter), so renaming is one undo step.

### 6.2 Adding elements

The **Add** button opens a popover with the element types. The new element is placed with its default size at the first free spot in the visible area, selected, and its configuration dialog opens.

### 6.3 Selecting and manipulating (design mode)

- Click/tap selects (a whole group first, 4.4.2); Shift/Ctrl+click toggles an element (or group) in the selection; clicking/tapping empty space clears it. On desktop, dragging on empty space draws a selection rectangle (with Shift/Ctrl it adds to the selection).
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

- On an element (right click selects it first, its group first like a click): Configure…, Add label (input elements), Group / Ungroup, Name group… or Edit group… (a selected group), Add to group ▸, Remove from group (4.4.2), Named style ▸ (the named styles as toggles, each checked when every selected element references it: adds or removes `#style.key` in the Style expression of every selected element, as one undo step), Cut, Copy, Duplicate, Bring to front, Send to back, Delete. Actions apply to the whole selection where it makes sense; Configure… needs a single element.
- On empty space: Add element ▸ (placed at the clicked cell), Paste (placed at the clicked cell), Sheet settings…
- On a point handle of a line (4.2): Remove point.
- Add element menus (toolbar and context menu) group the types under headings: **Static** (text, label, image and the shapes Rectangle, Ellipse and Line – content is fixed and only edited in design mode) and **Fillable** (textarea, the input elements and the button – used in fill mode).
- **Duplicate** copies the elements together with their filled-in values (the copy looks like the original), one cell down and right – further while that spot is taken by an element of the same size, like pasting; variable names get a `_2` (`_3`, …) suffix when they are taken (by any variable, including declarations in textareas). The same goes for `@{}` declarations inside copied textareas (`@{damage = 3}` becomes `@{damage_2 = 3}`). References between the duplicated elements follow the renames (duplicating `a` and a text with `${a * 2}` gives `a_2` and `${a_2 * 2}`); references to variables that were not duplicated stay. Labels duplicated together with their target point to the copy.
- **Add label** places a label left of the element (or above it when there is no room), pre-filled with the variable name, selects it and opens its configuration dialog.

### 6.5 Dialogs

All configuration happens in modal `<dialog>`s (styled as a bottom sheet on small viewports): element configuration, settings (6.10), resources (6.9), pasting resources (6.9.3), open/save, save target, leaving a sheet.

- **Tabs structure bigger dialogs** (`tabs` and `v-model:tab` of `AppDialog`): the element configuration, the settings and the resources. The tab bar sticks to the top of the body, and a tabbed dialog keeps its height, so switching tabs never changes its size. A tab whose content has problems shows a small danger dot (`tone: "danger"` of the tab). Content above the tab bar (`aboveTabs` slot) belongs to every tab.

- On small viewports the bottom sheet grows with its content up to the bottom edge of the app header (CSS anchor positioning on the toolbar), never above it. Only the body scrolls; header and footer stay put. On open the dialog itself is focused, not its first button. A dialog whose first field is the one to fill in (the key of a resource, a rename) focuses that field with its text selected instead – only with a fine pointer: on touch screens (`pointer: coarse`) no dialog focuses a field by itself, so the keyboard only opens when the user taps a field. The same goes for "Add row" in Edit table, which focuses the new row's first cell only with a fine pointer.
- Field labels in dialogs only name their fields (for assistive technology too): clicking a label does nothing – no focus, no toggled checkbox, no opened dropdown. The layout makes clear which label belongs to which field. iOS Safari still focuses the field of a tapped label; that browser default is accepted. On touch screens checkboxes and switches get a larger invisible hit area of their own instead.
- **Changes apply at once:** the element configuration, the settings and the resources apply each change to the sheet right away, as an undo step of its own (6.6). None of them holds a draft of the sheet, so closing one (X, "Done", Escape, click outside) never asks and never takes anything back; Undo does. Only the small dialogs that ask for one thing (renaming, editing a color) keep their fields until their confirm button applies them as one step; closing them cancels. Fields that are typed into (texts, numbers, expressions) apply while typing, so the sheet and the problems follow every keystroke. A destructive action confirmed in its own prompt (removing a page with elements, a color) is applied with the confirmation. Adding an element is a step of its own too, so closing its dialog keeps the element. The paste dialog (6.9.3) is the one exception: it belongs to a paste that is only finished by its confirmation, so closing it undoes the paste.
- **Element configuration** has tabs: first the element's own settings – **Content** (text, label), **Variable** (textarea, number, checkbox, choice) or **Button** (button) – then **Options** (choice), **Style** and **Layout** (lucide `type`, `variable`, `mouse-pointer-click`, `list`, `palette`, `layout-grid`); images have Image, Style and Layout, shapes Shape (`shapes`), Style and Layout. A new button opens on its Button tab. The **problems** of the element are listed above the tab bar, in every tab (`DialogProblems`, shared with Edit function); a problem of a field has a locate button that switches to the tab of the field and focuses it (`problemsOf` of the `script` store, which lists the same error in two fields twice), and a tab whose fields have errors shows the danger dot. It opens on the tab used last (for any element, this session) if the element type has it, otherwise on its first tab; a newly added element starts on its first tab. Opened from a locate button (6.9) it shows the tab of the field in question and focuses it – the name, or the text field of an occurrence with the caret right after it. Fields: content and "label for" (text, label), variable name with validation (input elements, optional for textareas), display (Dropdown, Progress bar), min/max/step expressions and – for a progress bar – the orientation and segments (number), display (icons only, named in their tooltip: Square with checkmark, Square, Circle with checkmark, Circle – checkbox), display (Dropdown, Radio, Segment) and the orientation, shown only for `radio` (choice) – displays and orientations are segmented controls with icons and labels – options with key and label template, reorder (`ReorderHandle`) and remove (choice), label, function (a dropdown of the functions with their signatures, the function's description below it), one argument field per parameter – a dropdown of the assignable variables for a `ref` parameter, an `ƒx` field for a value parameter – and the confirmation (button), **Enabled when** (every fillable element, at the end of the first tab, 4.5), **style**, position and size in cells. Template fields have the markup toolbar (3.13). "Delete" removes the element.
- **Style** (every element): friendly fields above the **Style expression** (`ƒx`, type `map`, with completion of the style properties), shared with Edit style (`StyleFields`, logic in `useStyleFields`):
  - **Named styles:** a list of toggles, each with its preview – an element may use several (`#style.callout + #style.h2`). They read and write the source shape of 3.13 (references first, then one literal map); the fields below then show the merged named styles' values as their defaults and write only the changes into the map literal.
  - **Text:** font size, alignment, color and background (dropdowns of the sheet's colors with their swatches; without a value they show the default – color `ink` for text, label and textarea, `primary` for choice and number, "Automatic" (the contrast color of its fill) for the checkbox; background "None" for text, label and textarea, `primary` for checkbox, choice and number), and the toggles Bold, Italic, Underline and Strike, which add or remove the built-in style references (3.17) – only in Edit style of the built-in itself does its toggle edit the literal property, since a style cannot reference itself.
  - **Box:** border width, border style, border color, the border sides (toggle chips), radius, box background, padding and – for open lines – the arrowheads.
  - **Block** (Edit style only): the block switch, the marker (None, `•`, `◦`, `▪`, `–`, `✓`, `→` and the counters), the marker start and the indent.
  - Only the fields that apply to the element are shown (`appliedStyleProperties`): a shape has no Text group and no padding, an image only the Box group, a checkbox only the colors of the Text group.
  - The fields write into the expression while it is a map literal, `#style.key + {…}`, `#style.key` or empty: an entry with the default value is removed, so an untouched style stays `""`. When the expression has another shape, or a property's entry is no literal of the right type (`fontSize: base + 2`), that field is disabled with the hint "Set by the style expression" (`src/script/style-source.ts`, `src/script/map-literal.ts`).
- **Renaming:** variable names and option keys are applied when their field is left (or on Enter), and only when they are valid – while typing the field shows the problem, an invalid value snaps back to the stored one. A rename updates every reference: renaming a variable rewrites its identifiers in all expressions (texts, labels, option labels, min/max/step/segments, styles, Visible when and Enabled when, button labels, arguments and confirmations, and textarea contents, including the options of `${…}` and `@{…}`) and `@name` in function bodies; renaming an option key updates the stored value and every `variable == "key"` / `!=` comparison with that variable. References are only rewritten while the old name has exactly one definition, so ambiguous names never steal references. Templates with syntax errors are only rewritten in their valid parts.

### 6.6 Undo/redo

One timeline for everything – layout changes and value changes alike, independent of the current mode. Undoing never switches the mode (in fill mode one may see an element move back). Snapshot based, 100 steps: every user action commits a step explicitly when it is finished, so what belongs to one action is one step no matter how long it takes.

- Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z and Ctrl+Y redo; the toolbar has buttons for both. Inside text fields (including the textarea editor) the shortcuts keep their native meaning for the text.
- A step is recorded after every change: all changes made by one action form one step (a drag, a paste, a textarea edit, a toggled checkbox, a drag on a progress bar). Every change in a dialog is a step of its own (6.5).
- **Merging:** in design mode, the same action on the same target repeated within 2 s of the previous one joins its step: moving the same selection (arrow keys or dragging), resizing the same element (also through the position and size fields of its configuration), and changing the same field of a dialog – so typing into a field is one step as long as it pauses less than 2 s (an element property, the style, an option label, the page size, the cell size, a page name). Different actions always stay separate steps. A merged step that ends where it started disappears. Values never merge: every toggled checkbox, chosen option and number step is a step of its own, however quickly they follow each other.
- Undoing while the textarea editor is open applies the edit first, then undoes it.
- A new change after undoing drops the steps that could be redone. Opening another sheet starts a new timeline.
- **Reordering** (pages, choice options, colors) uses `ReorderHandle` (`src/components/ui`): with a coarse primary pointer (`@media (pointer: coarse)`: phones and tablets without a trackpad) a drag handle, otherwise Move up and Move down buttons. The drag starts as soon as the finger moves on the handle (the handle takes no pan gestures); the row follows the finger, lit up and lifted with a shadow (a dragged table row or column lights up the same way, is framed on every side and casts one shadow along its whole length), the other rows slide aside to show the gap – a row makes way as soon as the dragged row covers half of it (`reorderTarget`), so dragging a row all the way past its neighbor always swaps them – and the scrolling container scrolls when the finger nears its top or bottom edge. Lifting the finger drops the row; a cancelled touch drops nothing. The handle is a focusable button: Arrow Up and Arrow Down move the row by one, the move is announced ("Moved to position 3 of 10") and the focus stays on the handle. The list marks its rows with `data-reorder-item` (`use-reorder-drag.ts`).
- **Undo toast:** every undo and redo shows a toast that says what it did – many changes are invisible where one looks (another page, a closed dialog, a resource). There is only ever one undo toast: undoing several steps in a row replaces its text instead of stacking toasts (`replaces` of the toast store). The text names what changed and says what undo or redo **does** to it, and the tone follows it: brought back (undo of a remove, redo of an add) "Color red restored", "Text element restored" (`success`); made to disappear (undo of an add, redo of a remove) "Number hp removed" (`warning`); otherwise "… changed back" / "changed again", "… moved back" / "moved again" (position, size or page of an element), "Color crimson renamed back to red" / "Color red renamed to crimson again", "Color order changed back" / "again" (`neutral`). What changed is named like this:
  - **Elements** by type and variable name, "Number hp", or "Text element" without a name. Moving, resizing or moving to another page is "moved"; every other configuration change (including the layer) is "changed".
  - **Values** as "Value of Number hp" – only when the element itself did not change, too.
  - **Pages** by position, "Page 2 restored"; a rename names the new name, "Page 1 renamed back to “Page 1”"; "Page order changed back". The elements of a removed or restored page are not counted separately.
  - **Settings:** "Page size changed back", "Cell size changed back", "Sheet name changed back". A step that changes the page size or cell size only names that, not the elements it moved to fit.
  - **Button runs** by the button's label: a run is committed with an `action` note (`history.commit(undefined, { action: { label, elementId } })`, the rendered label as rich text and the button), so undoing and redoing it reads "Take 3 damage undone" / "Take 3 damage redone" – with the icons of the label. Its Show goes to the button (in fill mode, like a value) instead of the changes, since a function may change many elements at once.
  - **Resources** by tab and key, "Color red", "Function heal restored", "Variable hp renamed back to health". A step that renames (a variable – from its element or the Resources dialog –, a color or an icon) only names the rename, not the references it rewrote.
  - Several changes in one step are counted ("2 colors restored", "Changes to 3 elements undone"; several kinds: "2 elements and 1 color removed"). A step without a recognizable change says "Change undone" / "Change redone".
- **Show** on the undo toast goes to the first change that still exists, to the place where it is edited, and pulses everything of the step there (like locate): elements are selected in design mode, scrolled into view and pulse; values are scrolled into view in fill mode and pulse; pages open the Pages tab of the settings with their rows highlighted; the page size and the cell size open the Page tab with their fields highlighted; the sheet name pulses in the toolbar; resources open the Resources dialog at the tab and clear the search, with the rows of all affected resources of that tab highlighted – restored, changed, renamed or moved. Removed things have no Show. Highlighting is one mechanism (`useHighlight`, `highlightIn`): a dialog request carries `highlight` keys, the targets are marked with `data-highlight-key` (`highlightKey` of `FieldGroup` marks its fields as one target, without the legend – the page size fields pulse as one box below their heading), the first one is scrolled into view and all of them pulse – sheet elements, too. Every highlight looks the same (`pulse()`, `--highlight-*` tokens): the marked box is tinted, reaches a little beyond the element with rounded corners and gets a ring; on the sheet these lengths are counter-scaled, so a highlight has the same size at every zoom.
- The changes are found by comparing both snapshots (`sheetChanges` in `src/model/sheet-changes.ts`). Elements and pages have ids, so they are recognized after any change; resources are identified by their key, so a rename cannot be told from a removal and an addition, and a swap of two neighbors does not say which one was moved – a step records both as a note (`history.commit(mergeKey, { renames, moves })`; moving a page records its move, too).

### 6.7 Clipboard and shortcuts

Ctrl/Cmd+C, X, V, D, G (group), Shift+G (ungroup) and Delete for elements in design mode; the context menu offers the same actions (on phones it is the only way).

- Copying writes the selected elements and their filled-in values to the system clipboard as JSON (`{ "format": "dynamic-sheet-elements", "version": 1, "elements": [...], "values": { "<elementId>": … }, "groups": [{ "id", "key", "visibleWhen" }], "resources": { "<tab>": { "<key>": … } } }`), so they can be pasted into other sheets. `groups` holds the named groups of the copied elements, which pasting turns into new groups (4.4.2). `resources` carries the resources the elements reference (6.9.3): the colors, custom icons and images named by a `#color.key`, `#icon.key` or `#image.key` anywhere in them – content, values, option labels, fields, sources and styles –, the functions of copied buttons with the functions they call and the resources their bodies reference, and `files` the files of those icons and images, as in a saved sheet (8.1). Pasting imports the files into the store first. Cut copies and then deletes.
- Pasting creates new elements like Duplicate does: new ids, values carried over, `_2` suffixes for taken names (element names and textarea declarations), references inside the pasted group follow the renames, labels pasted together with their target point to the copy. A label whose target is not part of the paste keeps it if that element exists in the sheet, otherwise it points to nothing. Pasted elements are placed on top and selected; text that is not a list of elements is ignored.
- **Placement** (the group keeps its arrangement and stays inside the page):
  - From the context menu: the group's top-left corner at the clicked cell.
  - Ctrl+V with the mouse over a page: the group's top-left corner at the cell under the mouse.
  - Otherwise: on the most visible page at the copied position. If elements of the same size already sit exactly there (the originals), the group moves one cell down and right until the spot is free, so pasting repeatedly cascades. If the copied position is not in view, the group goes to the top-left of the visible area.
- **Image files** and **image links** pasted with Ctrl+V or dropped on a page in design mode become image elements, each after its Edit image dialog (6.9.6); pasted files win over text.
- Ctrl+V uses the browser's `paste` event, which needs no permission. The context menu reads the clipboard with `navigator.clipboard.readText()`; the browser may ask for permission (Chrome) or show its own paste button (Safari).

### 6.8 Toasts

Runtime messages that need no answer (e.g. a sheet that could not be opened) appear as **toasts**: at the top of the screen on phones (where dialogs are bottom sheets), at the bottom center on larger screens. A toast has a message, an optional icon, a tone that sets its background (`neutral`, `primary`, `success`, `warning`, `danger`; errors use `danger` with an alert icon) and an optional action – a text button (e.g. "Show") that runs it and closes the toast. The message may hold rendered sheet content (`RichMessage`): a button's label in the undo toast keeps its icons, colors and styles, drawn by `RichText` like on the sheet. It disappears after 6 s or when closed (✕); at most three are shown, and a repeated message replaces the earlier one. Toasts stay above open dialogs, but everything outside a modal dialog is inert, so while one is open a toast can only time out.

### 6.9 Resources

The **Resources** dialog is the one place for everything a sheet defines besides its pages and elements. It is organized in tabs:

| Tab           | Content                                                                         |
| ------------- | ------------------------------------------------------------------------------- |
| **Variables** | every variable with its current value or error, its source and its uses (6.9.1) |
| **Functions** | the sheet's functions, run by buttons (6.9.9)                                   |
| **Icons**     | the built-in icons and the sheet's own SVG icons (6.9.5)                        |
| **Images**    | the sheet's images, embedded files and links (6.9.6)                            |
| **Colors**    | the sheet's colors, including the theme colors (6.9.4)                          |
| **Styles**    | the sheet's named styles (6.9.10)                                               |
| **Tables**    | the sheet's value tables for lookups (6.9.7)                                    |
| **Groups**    | the sheet's named groups (6.9.8)                                                |

- A modal dialog like every other (bottom sheet on small viewports). The tab bar is always shown and stays at the top while the dialog scrolls (tabs and search are options of `AppDialog`, see below); the dialog remembers the last open tab while the app runs (not saved).
- **Search:** a search field in the dialog header, between the title and the close button (`SearchField` in `src/components/ui`). It filters the open tab with a fuzzy search (`fuzzySearch` in `src/model/fuzzy-search.ts`, built on `fuzzysort`): the letters of the term must appear in that order, not necessarily next to each other (`bia` finds `bar_in_ammo`), case is ignored. While a term is set, the best matches come first and the matched letters are highlighted (`HighlightedText`); an empty field shows everything in the tab's usual order. A tab without matches says so. The term is remembered like the tab while the app runs. The field has its own clear button; Escape clears a filled field first and only closes the dialog when it is empty. The dialog does not focus the field on opening (it would raise the keyboard on phones); **Ctrl+F** (⌘F on Apple devices) focuses it and selects its text while the dialog is open and has the focus (`find-shortcut` of `SearchField`). Everywhere else – no dialog open, or another dialog on top – the browser's own find stays. With a mouse or trackpad the empty field shows the shortcut at its end, when it is wide enough.
- **Dialog options:** search and tabs are generic options of `AppDialog`, so any dialog gets them the same way. `v-model:search` shows the search field in the header (with Ctrl+F; `search-label` names it, "Search" by default); the dialog only holds the term, each dialog filters its own content. A dialog with search or tabs keeps one height, so it never jumps in size while the search narrows down its content or another tab is opened.
- **Resizable dialogs:** the dialogs with search or tabs (element configuration, settings, resources – not the small dialogs that confirm or ask for one thing) and Edit table (`resizable` of `AppDialog`) have a resize handle at the top edge: a grip in a row of its own above the header (`role="separator"`, "Resize the dialog"; Arrow Up / Arrow Down resize it by 32 px). On phones the bottom sheet stays at the bottom and the handle only moves its top; from `sm` on the centered dialog grows and shrinks at the top and bottom at once. All resizable dialogs share one height, stored as a user setting (`dialogHeight` of the `settings` store, `localStorage`, not in the sheet). It is at least 256 px and never more than a dialog may be (up to the app header on phones, the viewport minus a margin from `sm` on). Without a stored height the dialog fills that space on phones and is at most 44 rem high on larger screens. A dialog that passes a `height-key` keeps a height of its own under that key instead (`dialogHeights`): Edit table (`edit-table`), whose grid wants a different height than the dialogs with tabs. `tabs` (with `v-model:tab` and `tabs-label`) wraps the body in `AppTabs`, with the tab bar at the top edge of the body where it sticks, and passes the open tab to the default slot. The tab bar spans the full width of the dialog; the tabs start at the dialog's padding. Only when they do not fit, the bar scrolls sideways (never up and down): the tabs are cut off at the edge of the dialog, which shows that there is more, and the last tab ends with the same padding as the first one starts (`--app-tabs-inset` of `AppTabs`). Without them a dialog looks as before.
- **Undo:** every confirmed change is applied at once as an undo step of its own – saving or adding in the Edit color, Edit style, Edit icon, Edit image, Edit table or Edit function dialog (a renamed key with all its references), removing or moving a color, a style, an icon, an image, a table or a function, dropping icon or image files, renaming a variable or the references of an unknown function, color, style, icon, image or table. Like every dialog (6.5), closing it never asks, and "Done" only closes it. Undoing such a step shows the undo toast (6.6).
- **Problems in rows:** a row whose resource has a problem – an unknown reference, a missing file, a link that does not load, a broken condition, errors in a function body, a variable that cannot be evaluated – shows it in place of its details, the same way in every tab: an alert icon and the message in the danger color (`ResourceProblem`), cut off with the whole text as tooltip (wrapping in the Variables table).
- **Key problems** are worded the same in every edit dialog (Edit color, icon, image, table, column and group): "A key is required", the allowed characters, "There already is a … named …" (`useKeyProblemMessage`; icons add "is a built-in icon"); the stores name them `keyProblem` and offer `canSave`, which enables Save.
- The dialog can be opened at a tab with resources highlighted (`dialogs.open({ kind: "resources", tab, highlight: [keys] })`, used by the undo toast): the tab scrolls the first row into view and pulses all of them (`useHighlight`, rows marked with `data-highlight-key`).
- **Locate buttons** show an element and close the dialog – there is only ever one dialog open. They switch to the mode that comes closest to the exact place: a place inside a textarea (its content is a value, there is no field for it in the configuration dialog) switches to **fill mode** and opens the textarea editor with the caret right after that place, and the textarea pulses three times (about 3 s); every other place (a name, the text of a text or label, an option label, min/max/step/segments, the source of an image, the style, Enabled when, a button's label, argument or confirmation) switches to **design mode**, selects the element, scrolls to it and opens its configuration dialog with that field focused and the caret right after the place. A place in a function body opens the Functions tab with Edit function and the caret right after it (in the body, with a fine pointer).

#### 6.9.1 Variables tab

A table of every variable, sorted by name: name, current value or error, source and number of uses. The search (6.9) matches the name only. Its header row stays below the tab bar while the dialog scrolls. A string with references or markup (a named textarea, 3.2) is shown rendered, in the colors the sheet renders (its line breaks become spaces); other values as their literal.

- **Source:** the type of the source element ("Number", "Declared in Textarea"), on phones only its type icon. Its locate button opens the configuration dialog with the name field focused (in design mode). A variable declared in a textarea opens the textarea editor with the caret right after the declared value (`@{name = value|}`, in fill mode).
- **Unknown variables:** names that are used but declared nowhere (e.g. a typo) are listed below the table in a group of their own, "Unknown variables", sorted by name, with the error, their uses and a rename button; a press on the row renames too. Every tab lists its unknown references this way, with the same building block (`UnknownResourceGroup`). Its rows and the rows of the Colors tab are `ResourceRow`s: a press on the row opens it, the uses toggle and the actions sit above that, the uses unfold below.
- **Rename:** the rename button next to the locate button opens a small dialog on top (`RenameResourceDialog`, logic in the `resource-rename` store, shared with the unknown colors) with the new name. Renaming changes the name everywhere at once: the name of the input element (or the declaration `@{name = …}` in a textarea, also every one of a declaration made twice) and every use (6.9.2). The new name must be a valid, not reserved variable name; a declared variable cannot take the name of another declared one ("There already is a variable named …"). An unknown variable may take any name, also a declared one, so a typo is fixed in all its uses at once. Every rename is an undo step of its own, committed right away.
- **Phones:** the table always fits the dialog's width and never scrolls sideways: long names are truncated, values and errors wrap anywhere, and the locate and rename buttons are hidden. Instead a tap anywhere on a row opens a menu with "Show source" (when there is one) and "Rename"; the row stays highlighted while it is open. The uses toggle stays a button of its own.

#### 6.9.2 Uses

Every occurrence of a name – or of a reference `#color.key`, `#icon.key`, `#image.key`, or a table lookup (3.14) – in an expression of an element counts as a use: texts, labels, textarea contents (including `@{}` values and the options of `${…}` and `@{…}`), option labels, min/max/step, – for progress bars – segments, and the style. Declaring a variable is its source, not a use. Variables, colors and icons show their uses the same way (`Use` of the `script` store, `UsesToggle`, `UsesTree`). Map keys, access keys, strings and function names are not uses, like for renaming (6.5).

- The **Uses** column shows the number of uses; tapping it unfolds them below the row as a tree (`TreeList`, a generic tree of any depth in `src/components/ui`).
- The first level lists **each element once**, in reading order (page, then top to bottom, left to right): type icon, its variable name – or, without one, the first line of its content (the type name when that is empty) –, the number of occurrences and a locate button. An element with more than one occurrence unfolds again into the single occurrences: the place (Content, Minimum, Maximum, Step, Segments, Style, Option `key`, `max of hp` for an option of a control or value) and the expression (`hp / 2`), each with its own locate button. The variable is highlighted in the expressions and in content shown as an element's label, in the colors of code in design mode.
- **Function bodies:** every `@name` in a body is a use of that sheet variable, every resource reference a use of the resource. The tree lists them after the elements, one entry per function – function icon, its name and "Line 3" (or the number of occurrences, which unfold into the lines with their statement) –, and locate opens Edit function with the caret right after the occurrence. Unknown `@names` are listed under Unknown variables.
- **Buttons:** the variables in a button's arguments, Enabled when, label and confirmation are uses with the places "Argument target", "Enabled when", "Label" and "Confirmation". A function's uses are the buttons that run it (place "Function") and the calls in other functions.
- **Cells of tables** are uses too: a Color, Icon or Image cell is a use of the resource it names (a `TableCellUse`). The tree lists them after the elements, one entry per table and column – table icon, table key, "Icon, 2 rows" (the column's label or key) –, and its locate button opens the Tables tab with the Edit table dialog of that table and pulses the cells.
- **Locate** on an occurrence goes right to it, with the caret right after it – in the configuration dialog (design mode) or, inside a textarea, in the textarea editor (fill mode); on an element entry to the first occurrence. On phones the locate buttons are hidden and a tap anywhere on an entry locates it (the button covers the entry).

#### 6.9.3 Pasting resources

When pasted elements (6.7) need resources of the sheet they were copied from, those resources travel in the clipboard and a **paste dialog** decides what happens to them. The mechanism is generic for every resource tab (`src/model/resources.ts`, `resource-paste.ts`, the `resource-paste` store). Colors, named styles, custom icons, images, tables and functions register their kind (`RESOURCE_KINDS`, with their reference tab `color`, `style`, `icon`, `image`, `table` or `function` and a swatch, silhouette, thumbnail, size or parameter preview); copied elements carry the colors, custom icons, images and tables they reference (6.7) – and the resources the cells of those tables name (`referencesOf` of a kind), and the files of those icons and images in the `files` field of the clipboard (8.1). Built-in icons are never copied – they exist in every sheet. Two resources have the same content when they reference the same file (same hash) or the same link; two tables when their matching, columns (key, label, type) and cells are equal. A copied table follows the renames of the resources its cells name (`renameReferences` of its kind). Named styles are copied with the colors, icons, images and styles their expression references, transitively (`referencesOf`/`renameReferences` of the `style` kind, compared by their expression); variables a style reads are no resources and are not copied. Two functions have the same content when their description, parameters and body are equal; a copied function follows the renames of the functions it calls and the resources it references, and copied buttons follow the renames of their function. Pasted functions are shared resources: they are not rewritten by the variable renames of a paste (a pasted body keeps `@health` even when the pasted elements got `health_2`).

- **Listed:** every pasted resource of a known tab with valid content, including those only needed indirectly (a resource used by another pasted resource). One whose key exists in the target sheet with the **same content** is reused silently. When nothing is left, no dialog opens and the paste is one step as before.
- The dialog opens right after the paste. Each entry shows the tab icon, the key, the new key when "Copy" renames it (`red → red_2`) and a preview where the tab has one – both versions when the target has a different resource with that key.
- **Choice per entry** (segmented control): **Copy** – added; a taken key gets the first free `_2` (`_3`, …) suffix, and the other copied resources follow the rename. **Use existing** – only when the key exists in the target (then the default, otherwise Copy): the references point to the target's resource. **Skip** (danger color) – not added, references stay broken. Unavailable options are disabled, not hidden (`SegmentedControl` supports disabled and danger options).
- An **"All"** control above sets every entry at once; "Use existing" only changes the entries that can use it and is disabled when none can. When the entries differ, no option of "All" is selected.
- **Paste** applies the paste and the choices as one undo step; the references inside the pasted elements follow the renames of "Copy" (`#color.red` becomes `#color.red_2`), and only theirs. Closing the dialog any other way undoes the paste, without asking.

#### 6.9.4 Colors tab

The sheet's colors. A color has a **key** (an identifier, unique among the colors), a **light value** and a **dark value**, all opaque hex colors (`#rrggbb`).

- **Dark value:** automatic unless overridden. The automatic dark value inverts the lightness in OKLCH (`oklch(from <light> calc(1 - l) c h)`: chroma and hue stay), computed in CSS and never stored: white paper becomes black, dark ink becomes light, mid colors barely change. A stored dark value overrides it. The sheet uses the dark values while it is dark (7).
- **Theme colors:** `primary`, `accent`, `paper`, `ink` and `border` are the colors the app uses for the sheet's theme (7). They are built-in resources (3.17) with fixed keys: they cannot be renamed or removed, only their values edited (Edit color has **Reset to default**), and they carry a "Theme" mark. A sheet that lacks one gets it with its default when it is loaded. Their dark values are automatic by default.
- **Standard colors** are seeded into every new sheet as ordinary colors – editable, renamable, removable: `red` #ef4444, `orange` #f97316, `amber` #f59e0b, `yellow` #eab308, `lime` #84cc16, `green` #22c55e, `teal` #14b8a6, `cyan` #06b6d4, `blue` #3b82f6, `indigo` #6366f1, `purple` #a855f7, `pink` #ec4899, `brown` #92400e, `gray` #6b7280, `black` #000000, `white` #ffffff. Each has a stored dark value equal to its light value, so it looks the same in dark mode.
- **Rows:** the light and dark swatch (`ColorSwatch`), the key, the light value and the number of uses, which unfolds into the uses tree (6.9.2) below the row. The theme colors come first, pinned in their fixed order; the other colors follow in their stored order and can be reordered with `ReorderHandle` (6.6) – a move is one undo step. The search matches the key only; while a term is set the colors cannot be reordered.
- **Editing:** a press anywhere on a row opens the **Edit color** dialog (`EditColorDialog`, logic in the `color` store): key (read-only for theme colors), light value, an "Automatic dark value" switch and, when it is off, the dark value (prefilled with the automatic one), and **Remove** for colors that are not theme colors. Two previews show the color on the sheet's paper with its ink, in light and in dark. The sheet is not previewed live. **Save** applies everything as one undo step – a new key rewrites every reference to the color (`#color.red` → `#color.crimson`), like a variable rename; **Cancel** changes nothing. **Remove** removes an unused color right away – undo brings it back; a used one asks first: a confirmation lists its uses (the same tree with locate buttons), "Remove anyway" removes it and its references become unknown-color errors.
- **Adding:** "Add color" below the list opens the same dialog with the first free key (`color`, `color_2`, …) and a neutral gray; **Add** appends the color.
- **Unknown colors:** keys that are referenced but match no color are listed at the end in the group "Unknown colors" (6.9.1), sorted by key, not reorderable, with the error, no swatch and their uses. A press on the row opens the Add color dialog with that key, so adding the color fixes every reference; the rename button changes the key in every reference at once, also to an existing color (a typo).
- Closing the Resources dialog (also by a locate) cancels an open Edit color, removal or rename dialog.

#### 6.9.5 Icons tab

A curated set of built-in icons plus the sheet's own icons, usable wherever a value is rendered (3.11).

- **Built-in icons** (`src/model/built-in-icons.ts`): 118 icons from **Lucide** (generic symbols) and **game-icons** (tabletop motifs, `@iconify-json/game-icons`), imported as raw SVG at build time (`~icons/<set>/<name>?raw`), so only the listed icons are bundled and they always work offline. Each has a fixed `snake_case` key, a category – Symbols, Combat, Magic, Health, Dice, Items, Nature, Creatures – and a few search tags (`heart`: health, life, hp):
  - Symbols: `arrow_up`, `arrow_down`, `arrow_left`, `arrow_right`, `chevron_up`, `chevron_down`, `plus`, `minus`, `cross`, `check`, `star`, `circle`, `square`, `triangle`, `diamond`, `hexagon`, `info`, `warning`, `question`, `eye`, `eye_off`, `lock`, `unlock`, `clock`, `flag`, `crosshair`
  - Combat: `sword`, `swords`, `axe`, `dagger`, `spear`, `mace`, `bow`, `arrows`, `shield`, `shield_check`, `helmet`, `armor`, `fist`, `target`
  - Magic: `magic`, `fireball`, `lightning`, `ice`, `spellbook`, `staff`, `wand`, `crystal_ball`, `scroll`, `rune`, `pentacle`, `holy`, `ankh`, `cauldron`
  - Health: `heart`, `heart_plus`, `heartbeat`, `broken_heart`, `wound`, `skull`, `skull_crossbones`, `bandage`, `potion`, `poison`, `sleep`, `brain`, `muscle`, `sprint`
  - Dice: `d4`, `d6`, `d8`, `d10`, `d12`, `d20`, `dice`
  - Items: `coins`, `gold`, `gem`, `ring`, `pendant`, `chest`, `backpack`, `key`, `torch`, `lockpicks`, `food`, `bread`, `waterskin`, `book`, `quill`, `map`, `compass`, `crown`, `hourglass`, `anvil`, `hammer`
  - Nature: `sun`, `moon`, `fire`, `water`, `snowflake`, `wind`, `mountain`, `leaf`, `mushroom`, `tree`, `campfire`, `castle`, `tower`, `door`, `trap`
  - Creatures: `wolf`, `dragon`, `spider`, `ghost`, `bat`, `wings`, `footprint`
- **Custom icons** are entries of the sheet (`resources.icons`, 8.1) whose SVG is a file of the file store (8.4): **SVG only**, at most **100 KB** per file. A file that is larger or no SVG document (`iconFileProblem`) shows an error toast and is not added. They are drawn as silhouettes like every icon (3.11). An icon whose file is missing is drawn as the built-in `warning` icon, and its row says "File missing – replace it".
- **One namespace:** built-in and custom icons share `#icon.key`; a custom key must not equal a built-in one (a key problem like a duplicate, "\"heart\" is a built-in icon").
- **Rows** like the Colors tab (`IconRow`, `ResourceRow`): the silhouette, the key and the number of uses with the uses tree (6.9.2). The built-in icons come first under their category headings (always open), read-only – their rows show the tags and do not open. The custom icons follow in the group "Custom icons" in their own order, reorderable with `ReorderHandle` (each move one undo step), with **"Add icon"** below them. Then the unknown icons (like the unknown colors: a press on the row adds an icon with that key, the rename button renames the references, also to a built-in icon), and a line that credits the sources: "Icons from game-icons.net (CC BY 3.0) and Lucide (ISC)", with links. Rows are marked with `data-highlight-key`.
- **Search:** the key (fuzzy, highlighted) and the tags of built-in icons (by the start of a tag, an exact tag first – `hp` finds the heart; `fuzzySearch` with tags). Matches stay under their headings.
- **Adding:** "Add icon" opens the file picker (`pickFileWithInput("svg")`), then the **Edit icon** dialog (`EditIconDialog`, logic in the `icon` store) with a large preview, the key suggested from the file name (lowercase, other characters become `_`, a leading digit gets `icon_`, made unique with `_2`, `_3` …) and "Replace file"; **Add** adds it as one undo step.
- **Editing:** a press on a custom row opens the same dialog: renaming rewrites every reference (`#icon.shield_2` → `#icon.tower_shield`), "Replace file" swaps the SVG (the key and the references stay), **Remove** removes an unused icon at once and lists the uses of a used one first, like a color.
- **Dropping** SVG files anywhere on the tab (`useDropZone`, the tab is outlined while files are dragged over it) adds every valid file at once with keys from the file names, as one undo step, and highlights the new rows; every invalid or too large file shows an error toast.
- Closing the Resources dialog cancels an open Edit icon dialog.

#### 6.9.6 Images tab

The sheet's images (`resources.images`, 8.1), usable as `#image.key` (3.11) and by the image element (4.2). An image has a **key** (an identifier, unique among the images), a **source** and a **description**:

- **Source:** either a **file** – an embedded image, a file of the file store (8.4) that travels with the saved sheet and always works offline – or a **link**, an `https://` address the browser loads directly (nothing is copied into the sheet; `http` would be blocked as mixed content, so it is refused: "Only https addresses can be used"). Elements and expressions never hold raw addresses, so uses, renaming, pasting and the placeholder work the same for both.
- **Description:** the alt text of the image wherever it appears; the key stands in when it is empty.
- **Formats:** PNG, JPEG, WebP, GIF, AVIF and SVG (by the file's type, or its extension when the type is missing) – images only, the sheet stores no other files. **Re-encoding only when needed** (`prepareImageFile` in `src/persistence/image-files.ts`): a raster file within 2048 px on the long edge and 1 MB is stored untouched. A larger one is scaled down to 2048 px and re-encoded – WebP, or JPEG/PNG where the browser cannot encode WebP (PNG keeps transparency) – with decreasing quality and, if needed, smaller sizes until it fits; a file that still does not fit is refused with a toast. An animated GIF, PNG, WebP or AVIF (`isAnimatedImage` in `src/model/image-animation.ts`) is kept as is within the limits and refused when too large, since shrinking would freeze it. SVG is never re-encoded; its limit is 1 MB. A file that cannot be decoded is refused with a toast.
- **Rows** (`ImageRow`, `ResourceRow`): a thumbnail (`ImagePreview`, the whole image on a checkerboard), the key, the description – or without one the pixel size and KB of a file or the host of a link – and the number of uses with the uses tree (6.9.2). A missing file ("File missing – replace it") or a link that cannot be loaded ("The link does not load") shows as the row's problem instead (6.9), with a crossed-out thumbnail. The images keep their own order, reorderable with `ReorderHandle` (each move one undo step); **"Add image"** follows them, then the unknown images (like the unknown colors). Without images the tab explains how to add them. Rows are marked with `data-highlight-key`.
- **Search:** the key (fuzzy, highlighted) and the description.
- **Edit image dialog** (`EditImageDialog`, logic in the `image` store): a large preview with the pixel size and file size (or why it cannot be shown), a **File | Link** segmented control – an entry can be switched between embedded and linked later –, "Choose file" / "Replace file" or the address, the key and the description. The key is suggested from the file name or from the file name in a link's address (`…/sword_coast.png` → `sword_coast`), with the rules of icon keys; without a usable name it stays empty. **Add** / **Save** is one undo step (a new key rewrites every reference); **Remove** works like for colors and icons.
- **Adding:** "Add image" opens the empty dialog; a press on an unknown image opens it with that key. "Add image…" in the element dialog of an image element opens the same empty dialog (choose a file or enter a link there); **Add** also makes the new image the element's source.
- **Dropping** image files anywhere on the tab adds them all at once with keys from the file names, as one undo step, and highlights the new rows; every refused file shows an error toast.
- **Inserting from the sheet** (also 6.7): every image file dropped or pasted on the sheet in design mode or into the textarea editor first opens the Edit image dialog with the file and the suggested key selected (empty for a nameless paste), so key and description can be typed right away. A pasted or dropped **image link** works the same way, with Link chosen and the address filled in: a text that is nothing but one `https://` address whose path ends in an image extension (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.avif`, `.svg`, `imageLinkIn` in `src/model/sheet-images.ts`); any other text is pasted as before. Files win over text. **Add** adds the image and inserts it as one undo step: on the sheet an image element at the drop point (the cell under the mouse for a paste, else the top left of the visible area) with the natural size of the image in whole cells (1 px = 1 CSS px), scaled down to fit on the page and fit Contain – for a link the size its preview loaded with, 10 × 10 cells when it did not load; in a textarea `${#image.key}` at the caret. Several files open the dialog for each in turn – elements are placed side by side, images in a textarea follow each other; **Cancel** skips that file; for a link pasted or dropped into the textarea editor, Cancel pastes the address as plain text at the caret instead (an undo step of its own). A file that is refused shows its toast and is skipped. In fill mode a file dropped outside the textarea editor does nothing (the browser does not open it either).
- Closing the Resources dialog cancels an open Edit image dialog.

#### 6.9.7 Tables tab

The sheet's value tables (`resources.tables`, 8.1), looked up with `#table.key…` and shown whole with `${#table.key}` in rich text (3.14). There is no table element on the sheet.

- **Model:** a table has a **key** (an identifier, unique among the tables), a **matching** (Exact or Threshold, 3.14), **columns** and **rows**. A column has a **key** (an identifier, unique within the table), an optional **label** (any text, e.g. `2nd`; shown in the grid header and the completion) and a **type**: Number, Text, Template, Yes/No, Color, Icon or Image (`COLUMN_TYPES` in `src/script/tables.ts`). A **cell** holds a plain value of its column's type – a number, a text, the source of a template, `true`/`false`, the key of a color, icon or image – or is **empty**, in every type. **Template** cells are rich text (3.14): their references and variables are uses (listed with the table cells), renamed with them, and the resources they name travel along when the table is copied. Empty is not the same as `""`, `0` or `false`.
- **Reference cells** (Color, Icon, Image) are uses of the resource (6.9.2), are renamed with it and travel along when a table is pasted (6.9.3). A cell may name a resource that does not exist (yet) – after the resource was removed, or from an imported CSV: it is marked in the grid ("There is no color …") but does not block Save, so a table can be imported first and its colors added afterwards. Like a reference in the sheet, the missing resource is listed in its resource tab (Colors, Icons, Images) with the table cells as its uses, and it is an error on lookup.
- **Rows** (`TableRow`, `ResourceRow`): table icon, key, size ("4 columns · 5 rows"), matching and the uses (every lookup of the table). The tables keep their own order, reorderable with `ReorderHandle` (each move one undo step); **"Add table"** follows them, then the unknown tables (referenced but missing, like the unknown colors: a press adds a table with that key, the rename button renames the references). Rows are marked with `data-highlight-key`.
- **Search:** the key (fuzzy, highlighted), the column keys and the column labels.
- **Edit table dialog** (`EditTableDialog`, logic in the `table` store): the key, the matching (with a sentence that explains it), the grid with "Add row" and "Import CSV…" below it, and **Remove** (asks first when the table is used, like a color). Like Edit color it has **Save/Cancel** (`useEditedResource`): the grid is a draft (`src/model/table-draft.ts`, cells as text), Save applies everything as one undo step, Cancel drops it. Save is disabled while a key is invalid or taken or a cell holds what its column cannot store – a text in a Number or Yes/No column, or no valid key in a reference column ("Fix the marked cells to save"); a key of a missing resource does not block it.
- **Renaming on Save:** a new table key or column key rewrites every lookup (`#table.old…`, `.old_column`, `[old_column: …]`). When the first column moved or was removed, lookups without a key column are rewritten to name the old first column (`[level]` → `[level: level]`), so moving columns never changes a result. When Save removes columns that lookups use (`.column`, `[column: …]` or the default first column), a confirmation lists their uses per column; "Save anyway" saves, and those lookups become `unknownTableColumn` errors.
- **Adding:** "Add table" opens the dialog with the first free key (`table`, `table_2`, …), Exact matching, the Number columns `key` and `value` and 3 rows of `0`.
- **Grid** (`TableGrid`): a header row with each column's type icon and label (or key) and a horizontal `ReorderHandle` (Move left / Move right with a mouse, a grip with a coarse pointer – the whole column follows the drag, its cells are marked `data-reorder-follows`); each row ends with a `ReorderHandle`. Rows are removed and columns inserted from the context menu – there are no remove buttons and no "Add column" button. The grid is always as high as the table – it never scrolls up and down, the dialog does when the table is taller – and scrolls sideways on its own when the table is wider; the first column and the row handles stay in view. While a column is dragged, the first column moves like the others in its real place; after the drop, whichever column is first stays in view. Its frame ends at the table, also when the table is narrower than the dialog.
- **Edit column dialog** (`EditColumnDialog`, small, on top): a press on a header opens it with the key (checked live: "There already is a column named …"), the label and the type (`SelectField`). A type change whose cells do not all fit asks first ("3 cells do not fit Number and will be marked"); every cell keeps its text, an empty text becomes an empty cell (except in Text). It edits the draft directly; "Done" closes it.
- **Cells** are plain text fields (`TableGridCell`) – a Template cell is a script field (`ScriptInput`: completion, live preview, markup toolbar; Enter and the arrow keys stay in it, Tab moves on): Tab / Shift+Tab move right/left (and to the next/previous row at the ends), Enter and ↓/↑ move down/up, Enter in the last row adds a row. Numbers are written with a dot. Yes/No cells are checkboxes; Color, Icon and Image cells take a key with completion (`useKeyCompletion`, the `CompletionList` with previews; it opens while typing and with Ctrl+Space) and show its swatch, silhouette or thumbnail. Cells the grid creates start with `0`, `""` or `false`, and empty in reference columns; an erased Number cell becomes `0` again when the field is left, an erased Text cell `""`. An **empty** cell shows a muted "—"; an empty Yes/No cell is an indeterminate checkbox, a click makes it `true`.
- **Invalid cells** – a text that does not fit the column's type, an invalid key, a key of a resource that does not exist – are tinted in the danger color with the reason as tooltip.
- **Context menu:** a right click or a long press on a cell (`useContextMenuTrigger`) opens one menu in three groups: **Delete value** (the cell becomes empty); **Insert row above**, **Insert row below**, **Remove row**; **Edit column…**, **Insert column left**, **Insert column right** (a Text column `column_n`), **Remove column**. On a header only the column group.
- **Import CSV** (`ImportCsvDialog`): a file ("Choose file") or pasted text replaces the whole grid (Cancel of Edit table brings the old one back). The delimiter (comma, semicolon, tab) is detected (`src/model/csv.ts`). The first row is the header: its texts become the labels, the keys are derived with `keyFromName` (`2nd` → `column_2nd`, duplicates `_2`, an empty header `column_3`); columns keep their identity when the key stays. Shorter rows get empty cells, longer ones add columns. Types are detected per column: Number when every non-empty cell is a number, Yes/No when every non-empty cell is `true`/`false`/`yes`/`no` (case ignored), otherwise Text; reference columns are never detected. Empty and dash-only cells (`-`, `–`, `—`) become empty in every type. A decimal comma (`1,5`) is a number only with the semicolon delimiter.
- **Pasting into the grid:** tab-separated cells (copied from a spreadsheet) pasted into a cell fill the cells from that one on, adding rows and columns as needed (new columns get their type detected like on import; empty or dash-only cells become empty).
- Closing the Resources dialog cancels an open Edit table dialog.

#### 6.9.8 Groups tab

The sheet's named groups (`resources.groups`, 8.1, 4.4.2).

- **Rows** (`GroupRow`, `ResourceRow`): group icon, key, the condition ("Always visible" without one) – or the condition's problem (6.9) – and the uses toggle with the number of elements. A press on a row opens Edit group. The groups keep their own order (`ReorderHandle`, one undo step each).
- **Search:** the key (fuzzy, highlighted) and the condition.
- **Add group** opens Edit group with the first free key (`group_1`, …); saving adds an empty named group.
- **Uses** of a group are its elements; locate selects the element in design mode. Occurrences in a group's condition are uses of the variables (6.9.2, "Visible when" of the group); their locate opens the Groups tab with Edit group.
- Removing, renaming, reordering and adding are undo steps with the undo toast's group messages; rows are marked with `data-highlight-key`, so Show of the undo toast finds them.

#### 6.9.9 Functions tab

The sheet's functions (`resources.functions`, 8.1, 3.15).

- **Rows** (`FunctionRow`, `ResourceRow`): function icon, the name with its parameters (`(ref target, amount)`), the problems of its body as the row's problem ("Line 3: …", 6.9), the description (when set) and the uses toggle – the buttons that run the function and the calls in other functions. A press on a row opens Edit function. The functions keep their own order, reorderable with `ReorderHandle` (one undo step each); **"Add function"** follows them, then the unknown functions (named by a button or a call but missing: a press adds a function with that name, the rename button renames the references). Rows are marked with `data-highlight-key`.
- **Search:** the name (fuzzy, highlighted) and the description.
- **Edit function dialog** (`EditFunctionDialog`, logic in the `function` store built on `useEditedResource`, like Edit table): resizable with a height of its own (`height-key` `edit-function`). It edits a **draft** with live errors; **Save** applies everything as one undo step (renames included), **Cancel** drops it. Save is disabled while the name or a parameter name is invalid or taken; errors in the body do not block it (the buttons then show them). **Remove** asks first when buttons or other functions use it, listing the uses.
  - **Name** (the function's key) and **Description** (optional, one line of plain text, shown in the row and below the function dropdown of the button dialog).
  - **Parameters:** a list editor (`FunctionParameterRow`): each row has the name, a **ref** switch, a `ReorderHandle` and a remove button; **"Add parameter"** below. A problem (empty, duplicate, reserved) marks the row's name. Rows have stable ids in the draft, so renames and moves are exact.
  - **Body:** a code field (`FunctionBodyField`, the script editor of 3.16 in mode `body`). The author never types the frame: the signature `function name(ref target, amount) {` is shown greyed out above the body and `}` below it, the body indented one level between them.
  - **Problems** of the body are listed at the top of the dialog, in the same box as in the element configuration (`DialogProblems`), "Line 3: …"; the locate button of a problem selects the faulty part in the body.
- **Code field:** highlighting from `functionBodyMarks` (`src/script/code-marks.ts`): keywords (`let`, `if`, `else`), `@`sheet variables, strings and numbers in the code colors (`--color-code-*` tokens), comments muted, errors with a wavy underline. The completion of 3.9 (mode `body`) opens at the caret.
  - **Editing keys** (`src/script/code-editing.ts`): Tab / Shift+Tab indent and outdent the selected lines (or the current line) by two spaces; Enter keeps the indentation of the line (one level more after a line ending in `{`); typing `}` on a line that holds only whitespace outdents it by one level. No auto-closing of brackets or quotes. Ctrl/Cmd+Z inside the field undoes them with the editor's history.
  - **Escape:** the first Escape closes the completion when it is open; otherwise it releases Tab – Tab and Shift+Tab move the focus again until the field is focused anew – instead of closing the dialog. A second Escape closes the dialog. The hint below the field says so: "Tab indents. Press Escape, then Tab to leave the field."
  - No "Run" or "Try" in the editor: functions run only from buttons. Phones get no special editor; the Tab handling only matters with a hardware keyboard.
- **Adding:** "Add function" opens the dialog with the first free name (`function_1`, …), no parameters and an empty body.
- **Renaming on Save:** a new name rewrites the calls in other functions and the function of every button. The parameter rows are followed by their ids: a renamed parameter is rewritten in the body and in the buttons' arguments; a removed one drops its argument in buttons and calls; a reorder reorders the arguments of calls (buttons store them by name).
- Closing the Resources dialog cancels an open Edit function dialog.

#### 6.9.10 Styles tab

The sheet's named styles (`resources.styles`, 8.1), after the Colors tab (lucide `paintbrush`). A named style makes a look reusable: a **key** (an identifier, unique among the styles) and a **style expression** (a map, 3.12), evaluated in the sheet's scope, so it may read variables (`hp < 5 ? {color: #color.red} : {}`) and other named styles. An empty expression is `{}`.

- **`#style.key`** evaluates to the style's map, so it works wherever a map does: `style: #style.card`, `style: #style.card + {…}` (3.2, merging), `${hp; style: #style.danger}`, option maps. Completion offers `#style.` and the keys. Named styles are evaluated with the variables (`evaluateVariables` gets them as nodes of the dependency graph), so a style may read variables and a variable may read a style.
- **Rows** (`StyleRow`, `ResourceRow`): a small preview (`StylePreview`: "Aa" in a box for a span style, a short sample line with its marker, bar, box or rule for a block style) drawn with the style in the sheet's colors, the key and the number of uses, which unfolds into the uses tree (6.9.2). A style with an error shows its problem in place of its details (`ResourceProblem`). The **built-in styles** (3.17) come first with a "Built-in" mark (`ResourceMark`) in their fixed order; the sheet's own styles follow, reorderable like the colors. The search matches the key.
- **Edit style dialog** (`EditStyleDialog`, logic in the `style` store built on `useEditedResource`): key and preview above the tabs **Text**, **Box** and **Block** (the friendly fields of the element's Style tab, 6.5, by group), each with the style expression and its problems below its fields. A built-in shows its key read-only with a hint and has **Reset to default** in the footer instead of Remove. **Save** applies everything as one undo step – a new key rewrites every `#style.key`, like a color rename; **Cancel** changes nothing. **Remove** removes an unused style right away; a used one asks first (uses tree with locate buttons), and its references become unknown-style errors.
- **Adding:** "Add style" opens the dialog with the first free key (`style`, `style_2`, …) and an empty expression.
- **Unknown styles:** referenced keys that match no style are listed at the end in the group "Unknown styles", with add (the row opens Add style with that key) and rename, like unknown colors.
- **Uses:** a `#style.key` in any expression is a use of the style. Variables, colors, icons, images and styles read by a named style are uses with an entry per style (style icon, its key), and locate opens the Edit style dialog with the style expression focused, the caret right after the place.
- **Errors:** an element or value using a named style with an error gets one error at its `#style.key` reference – "Style `key` has errors" (`styleHasErrors`) – and keeps its defaults; the details show in the Styles tab and in the Edit style dialog. Named styles that reference each other in a cycle are an error of each style in the cycle.
- Closing the Resources dialog cancels an open Edit style dialog.

### 6.10 Settings

One **Settings** dialog (toolbar button, lucide `settings`) with three tabs (lucide `file`, `files`, `monitor-cog`). The toolbar button opens the tab used last (this session, Page at first); "Sheet settings…" in the canvas context menu always opens Page.

- **Page:** page size – preset (A4, A5, US Letter, custom) and orientation, width/height in mm – and the grid cell size in mm (with the resulting cells per page). Page size and cell size apply when the field is left, so intermediate values while typing never squeeze the layout.
- **Pages:** the pages of the sheet – name, "Show name above the page", element count; reorder (`ReorderHandle`), add, remove (removing a page with elements asks first).
- Page and Pages are stored in the sheet; like every dialog change (6.5) each change is applied at once as an undo step, and removing a page is applied with its confirmation. Colors are edited in the Colors tab of the resources (6.9.4).
- **App:** user settings of this browser (`settings` store, `localStorage`), not stored in the sheet: **Editor theme** and **Sheet theme** (7), each a segmented control System / Light / Dark (lucide `monitor`, `sun`, `moon`), and **Autosave** (8; also a check item in the file menu). They apply immediately, are not part of the history and are never discarded.

## 7. Theming

- **Editor:** all editor colors are CSS custom properties with `light-dark()` values (`src/assets/styles/_tokens.scss`). The **editor theme** (an app setting, 6.10) – `system` (default: `color-scheme: light dark`, following the system), `light` or `dark` – sets the `color-scheme` of the document root, so every token follows (`useEditorTheme`).
- **Sheet theme** (an app setting, 6.10): `light` (default), `system` or `dark`, independent of the editor theme; both dark means everything is dark. The five theme colors of the Colors tab (6.9.4) – `primary`, `accent`, `paper`, `ink`, `border` – are applied as custom properties on the sheet container (`--sheet-primary`, …), every color as `--sheet-color-<key>`. While the sheet is dark (`sheetDark` of the `settings` store: the dark theme, or the system theme on a dark system) they get their dark values (the automatic one is computed in CSS), otherwise their light values. The values are chosen by the app rather than with `color-scheme` and `light-dark()` on the sheet, so editor UI drawn inside the sheet (dropdown lists, problem panels, badges) keeps following the editor theme. Example: a vampire character uses a red primary.
- **Swatches outside the sheet** – the color select of the Style tab, completion items of `#color.…` – show the value the sheet currently renders (`useRenderedColor`). The Colors tab shows light and dark side by side.
- Elements and rendered values pick their colors with `style` (3.12).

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
    "pages": [
      {
        "id": "…",
        "name": "Page 1",
        "showName": true,
        "elements": [
          {
            "id": "…",
            "type": "number",
            "x": 2,
            "y": 4,
            "w": 3,
            "h": 2,
            "z": 0,
            "name": "quantity",
            "min": "1",
            "max": "20",
            "step": "1",
            "stepButtons": false,
            "display": "dropdown",
            "orientation": "horizontal",
            "segments": "0",
            "style": "{fontSize: 12, color: #color.blue}",
            "visibleWhen": "",
            "enabledWhen": "",
            "group": null
          },
          {
            "id": "…",
            "type": "button",
            "x": 2,
            "y": 7,
            "w": 6,
            "h": 2,
            "z": 1,
            "label": "Order ${quantity}",
            "function": "add_to",
            "arguments": { "target": "quantity", "amount": "1" },
            "confirmation": "",
            "style": "",
            "visibleWhen": "",
            "enabledWhen": "quantity < 20",
            "group": null
          }
        ]
      }
    ]
  },
  "resources": {
    "colors": [
      { "key": "primary", "light": "#4f46e5" },
      { "key": "red", "light": "#ef4444", "dark": "#ef4444" }
    ],
    "icons": [{ "key": "tower", "file": "3f9a…c1" }],
    "images": [
      { "key": "map", "source": { "kind": "file", "file": "8b2e…07" }, "description": "The realm" },
      { "key": "dragon", "source": { "kind": "link", "url": "https://example.com/dragon.webp" }, "description": "" }
    ],
    "tables": [
      {
        "key": "proficiency",
        "matching": "threshold",
        "columns": [
          { "key": "level", "label": "Level", "type": "number" },
          { "key": "bonus", "label": "", "type": "number" },
          { "key": "icon", "label": "", "type": "icon" }
        ],
        "rows": [
          [1, 2, "star"],
          [5, 3, null]
        ]
      }
    ],
    "groups": [{ "id": "…", "key": "spells", "visibleWhen": "tab == \"spells\"" }],
    "styles": [{ "key": "card", "style": "{borderWidth: 1, borderRadius: 4, padding: 3}" }],
    "functions": [
      {
        "name": "add_to",
        "description": "Raises a value",
        "params": [
          { "name": "target", "ref": true },
          { "name": "amount", "ref": false }
        ],
        "body": "target += amount"
      }
    ]
  },
  "values": { "<elementId>": 5 },
  "files": {
    "3f9a…c1": "data:image/svg+xml;base64,…",
    "8b2e…07": "data:image/webp;base64,…"
  }
}
```

- `values` is keyed by element id, so renaming a variable keeps its value.
- All element, page and option ids must be unique within the file.
- `resources.colors` is the ordered list of colors (6.9.4): `{ "key", "light": "#rrggbb", "dark"?: "#rrggbb" }`, keys unique; the five theme colors are added with their defaults when missing. This is where later tabs store their resources too.
- `resources.icons` is the ordered list of the sheet's own icons (6.9.5): `{ "key", "file" }` with the id of its SVG file (8.4), keys unique and none equal to a built-in key. A sheet without it reads as having no icons.
- `resources.images` is the ordered list of the sheet's images (6.9.6): `{ "key", "source", "description" }`, the source either `{ "kind": "file", "file" }` or `{ "kind": "link", "url" }` (`https:` only), keys unique. A sheet without it reads as having no images.
- `resources.tables` is the ordered list of the sheet's tables (6.9.7): `{ "key", "matching": "exact" | "threshold", "columns": [{ "key", "label", "type" }], "rows": [[cell, …], …] }`, a cell a number, string, boolean or `null` (empty) that fits its column's type (`number`, `text`, `template`, `boolean`, `color`, `icon`, `image`; a reference cell holds a key, a template cell its source), every row as long as the columns, table keys and column keys unique. A sheet without it reads as having no tables.
- `resources.groups` is the ordered list of the sheet's named groups (6.9.8): `{ "id", "key", "visibleWhen" }`, ids unique among all ids of the file, keys unique. Elements name their group by id (`group`, `null` without one); an id that is no named group is an anonymous group, which needs at least 2 elements. All elements of a group lie on one page. A sheet or element without these fields reads them as empty.
- `resources.functions` is the ordered list of the sheet's functions (6.9.9): `{ "name", "description", "params": [{ "name", "ref" }], "body" }`, names unique. A sheet without it reads as having no functions. Button elements store their function by name and their arguments by parameter name; the textarea, number, checkbox, choice and button elements have `enabledWhen` (`""` when missing).
- `resources.styles` is the ordered list of the sheet's named styles (6.9.10): `{ "key", "style" }`, the style an expression string, keys unique. The built-in styles (3.17) are added with their defaults when missing; a style with a built-in key keeps its expression.
- Shape elements store `display`, `closed` and `points` (4.2); a line needs at least two points.
- `files` holds the files the sheet references: a map from file id (8.4) to a data URL, whose type is the file's type, sorted by id so that saving the same sheet gives the same text. It is written only when a sheet leaves the browser – a disk file, a downloaded copy, the clipboard (6.7) – and only with the files that are referenced; it is left out when there are none. Reading a sheet validates it (a data URL that cannot be read makes the file invalid), imports every file whose content matches its id into the store and drops the field: the sheet in the editor, its undo steps, the draft and browser sheets never contain it.
- Schemas, validation and inferred types are defined with **zod**. Loading runs a migration chain from the file's `version` to the current one, then validates.
- File extension: `.sheet.json`.

### 8.2 Storage providers

All providers implement the same interface (open, save, save as).

| Provider | Technology                                                                                                                                                                                                                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser  | IndexedDB via `idb-keyval` (one record per sheet: id, name, text, last use)                                                                                                                                                                                                                                            |
| Disk     | File System Access API (`showOpenFilePicker`, `showSaveFilePicker`, Chromium only); the file handle is kept in IndexedDB to reopen recent files (after a permission prompt). Without the API (Safari, Firefox) "Open file…" uses a file input and the opened sheet becomes the draft; there is no disk location there. |

### 8.3 Saving behavior

- **Start:** the app reopens the last sheet. A browser sheet opens right away. A file opens right away when the browser still grants access; otherwise the sheet area shows a prompt ("Open “Name” again?") with **Open file** (asks for permission – browsers only allow that after a click), **Other sheet…** and **New sheet**. When the last sheet cannot be found, the draft is restored, or an empty A4 sheet opens with status **Not saved**.
- **Draft:** until the user picks a location, the sheet is silently kept as the **draft** in IndexedDB (written 2 s after the last commit) and restored on reload. There is only one draft; an empty, never edited sheet leaves no draft.
- **Leaving a draft:** opening another sheet or creating a new one while the draft was edited asks "Save the current sheet?" with **Save…**, **Discard** and **Cancel** (closing the dialog cancels).
- **Saving:** Save (when the sheet has no location yet) and Save as… ask where to save: **In this browser** (immediately, named after the sheet) or **As a file** (the system save dialog; only with the File System Access API). From then on **autosave** writes 2 s after the last commit (6.6) – also after undo and redo; a commit made while writing is saved right after. Only committed state is ever written (draft and autosave alike): a change that is still in progress (a drag on the sheet, the open textarea editor) is saved only when it is finished. Leaving a sheet writes pending changes first; when that fails (status `Could not save`, e.g. the file access was revoked), it asks "Save the changes?" with **Save** (tries again, asking for permission), **Discard** and **Cancel** instead of dropping the changes. With **autosave off**, commits only mark the sheet `Unsaved changes`; Save (or clicking the status) writes it, leaving it asks "Save the changes?" (Save, Discard, Cancel), and turning autosave on again saves pending changes. Drafts are kept either way.
- **Status** next to the sheet name: `Not saved` (draft), `Saved`, `Unsaved changes`, `Saving…`, `Could not save`. On phones only its icon is shown. While there is something to save, clicking it saves. A file whose access was revoked cannot be autosaved (`Could not save`); saving by hand asks for permission again. Between the name and the status an icon shows where the sheet is saved (globe: in this browser, file: as a file); a draft has none.
- **File menu** (next to the status): New sheet (Alt/⌥+N – Ctrl/Cmd+N is reserved by the browsers for a new window; ignored while typing in a text field, where ⌥N types characters on a Mac), Open… (Ctrl/Cmd+O), Save (Ctrl/Cmd+S), Save as… (Ctrl/Cmd+Shift+S), **Autosave** (a check item, on by default, a user setting), **Download a copy**. Downloading works in every browser and is not a location: the sheet stays where it is. The shortcuts do nothing while a dialog is open (the browser's own save/open is still suppressed).
- **Open dialog:** **Open file…** and one **Recent** list with all sheets stored in this browser and the recently opened files (at most 20), sorted by last use, each with its location and date. A segmented control filters the list: **All**, **Browser**, **Disk** (shown only where files can be opened). New sheet is only in the file menu. Browser sheets can be deleted (after a confirmation), files removed from the list; the open sheet is marked and cannot be removed. Errors while opening (missing sheet, no permission, unreadable or invalid file), also from the reopen prompt, are shown as an error toast (6.8); the current sheet and the dialog stay as they are.
- **Closing the tab** (`beforeunload`) warns only while a change has not been written yet (pending draft or autosave, saving, error) or is not committed yet (an open dialog with changes). When the page is hidden, pending writes are flushed.
- Only one sheet is open at a time. The last opened location, the recent files and the editor mode (Design/Fill) are persisted (`pinia-plugin-persistedstate`, validated with zod when read).

### 8.4 File store

Big content – embedded images and the SVGs of custom icons – lives outside the sheet as **files** in a store of the browser (IndexedDB via `idb-keyval`, `src/persistence/stored-files.ts`, the `files` store). A file is named by its content: its id is the **SHA-256 hash** of its bytes (64 hex digits); its type is stored with it, not in the id. The same bytes always get the same id, so adding a picture twice, opening a sheet twice or pasting into another sheet never stores a duplicate. Files are never changed – "Replace file" adds a new one – so undo always finds an old reference.

- **The sheet holds only ids** (8.1): undo snapshots, change comparisons, the draft and browser sheets stay small. Files are shown through object URLs, loaded on demand (`stateOf` of the `files` store: loading, missing or ready).
- **Missing files:** a reference whose file is neither in the store nor in the opened file shows the placeholder (3.11, an icon the `warning` icon) and its Images or Icons row is marked, so it can get a new file. The sheet opens normally.
- **Cleanup on app start:** once the start sheet is shown, files that neither a browser sheet, the draft nor the open sheet references are deleted – but only those last added or used more than a day ago, so another open tab never loses a file it has just added, and never one added in the running session. Showing a sheet marks its files as used. When a stored sheet cannot be read, nothing is deleted.

## 9. Architecture

### 9.1 Folder structure

```
src/
  components/
    ui/          reusable component library (AppDialog, AppTabs, IconButton, ColorSwatch, ReorderHandle, SearchField, SegmentedControl, TreeList, PopoverMenu, ContextMenu, form fields, …)
    sheet/       page and element renderers
    dialogs/     feature dialogs (resources/: the tabs of the Resources dialog)
    toolbar/
  script/        lexer, parser, evaluator, dependency graph, inline controls, displays, completion, markup, uses, function bodies (parsing, checks, running, renames), code editing – pure TypeScript, no Vue
  model/         zod schemas, inferred types, defaults, migrations
  persistence/   storage providers
  stores/
  composables/
  i18n/          vue-i18n setup and locales/*.json
  assets/styles/
```

### 9.2 Stores (Pinia setup stores)

| Store             | Responsibility                                                                                                                                                                                                                                                                                                                                                 | Persisted             |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `sheet`           | the document: layout, pages, elements, resources (colors, icons, images, tables, groups, functions), values; mutations only                                                                                                                                                                                                                                    | as the sheet file     |
| `script`          | evaluation of the sheet: variables, values, errors, element styles, visibility (hidden elements, group errors), uses of variables and resources (table cells included), unknown references, table lookups, functions (parsed, errors, assignable variables), buttons (problems, disabled, running on a working copy), Enabled when, dependency graph (derived) | no                    |
| `editor`          | mode, zoom, inline-edit state, fill actions (values, sheet name)                                                                                                                                                                                                                                                                                               | mode (`localStorage`) |
| `design`          | selection (group first), Show hidden elements, move/resize gestures with preview, design actions (add, duplicate, paste, restack, group, ungroup, join and leave groups, delete)                                                                                                                                                                               | no                    |
| `configuration`   | the actions of the element configuration and the Page and Pages settings (each one undo step), variable and option key renames                                                                                                                                                                                                                                 | no                    |
| `dialog`          | which dialog is open (and which tab it shows, which field the element dialog focuses)                                                                                                                                                                                                                                                                          | no                    |
| `color`           | the Edit color dialog session (key, light, dark, problems, removal confirmation) and the color actions (save, add, remove, move), each one undo step                                                                                                                                                                                                           | no                    |
| `icon`            | the icon images (built-in and custom) for rendering, the Edit icon dialog session (key, file, problems, removal confirmation) and the icon actions (pick, add, drop, save, remove, move), each one undo step                                                                                                                                                   |
| `image`           | how images are shown (file, link, missing, broken), the Edit image dialog session (key, description, file or link, problems, removal confirmation), the queue of files to insert and the image actions (add, drop, insert, save, remove, move), each one undo step                                                                                             | no                    |
| `files`           | the file store (8.4): loading files as object URLs, adding, importing and exporting files (`files` of 8.1), marking them used and the cleanup                                                                                                                                                                                                                  | files in IndexedDB    | no  |
| `table`           | the Edit table dialog session: the draft grid and its operations (cells, rows, columns, paste, CSV import), the Edit column dialog, problems, the removal and column removal confirmations, and the table actions (save with renames, add, remove, move), each one undo step                                                                                   | no                    |
| `style`           | the Edit style dialog session (key, style expression and its live errors, the defaults of its fields, removal confirmation, caret of a locate) and the style actions (save with renames, add, remove, move), each one undo step |
| `group`           | the Edit group dialog session (key, condition and its live errors, naming an anonymous group, removal confirmation) and the group actions (save, add, remove, move), each one undo step                                                                                                                                                                        |
| `function`        | the Edit function dialog session: the draft (name, description, parameter rows with stable ids, body), its live errors, the removal confirmation and the function actions (save with renames and parameter changes, add, remove, move), each one undo step                                                                                                     | no                    |
| `button`          | pressing a button: its confirmation, running its function as one undo step with the label as note, the shake and the error toast of a failed run                                                                                                                                                                                                               | no                    |
| `resource-rename` | the rename dialog of a variable or of the references of an unknown function, color, icon, image or table                                                                                                                                                                                                                                                       | no                    |
| `undo-toast`      | describes what an undo or redo did to the resources and shows the toast with its Show action                                                                                                                                                                                                                                                                   | no                    |
| `resource-paste`  | the pending paste dialog: planned entries and the choice per entry                                                                                                                                                                                                                                                                                             | no                    |
| `toast`           | the toasts shown, with their timers                                                                                                                                                                                                                                                                                                                            | no                    |
| `settings`        | user settings: autosave, editor theme, sheet theme (and whether the sheet is dark), the height of resizable dialogs (shared, and per height key)                                                                                                                                                                                                               | `localStorage`        |
| `history`         | undo/redo timeline; the actions of `design`, `configuration`, `editor`, `color`, `style`, `icon`, `image`, `table`, `group`, `function`, `button` and `dialog` commit its steps                                                                                                                                                                                         | no                    |
| `persistence`     | current location, save status, autosave, draft, open/save flows                                                                                                                                                                                                                                                                                                | draft in IndexedDB    |
| `recent`          | the last opened location and the recently opened files                                                                                                                                                                                                                                                                                                         | yes                   |

### 9.3 Libraries

Runtime: `vue`, `pinia`, `@codemirror/state`, `@codemirror/view` and `@codemirror/commands` (the script editor, 3.16), `pinia-plugin-persistedstate`, `@vueuse/core`, `@vueuse/components`, `@vueuse/integrations`, `idb-keyval`, `vue-i18n`, `zod`, `fuzzysort` (fuzzy search, 6.9), `@fontsource-variable/figtree` (the Figtree font, self-hosted; `src/assets/styles/_fonts.scss` loads its Latin subsets).
Build/dev: `vite`, `unplugin-icons` with `@iconify-json/lucide`, `@iconify-json/logos` and `@iconify-json/game-icons` (the built-in sheet icons, imported as raw SVG), `vitest`, `vite-plugin-qrcode` and `@vitejs/plugin-basic-ssl` (`pnpm dev:phone`: HTTPS dev server with QR code for testing on phones), `vite-plugin-vue-devtools`, plus the existing lint/format tooling.

### 9.4 Internationalization

All user-visible text goes through `vue-i18n` keys. Locale files live in `src/i18n/locales/*.json` and are picked up automatically; currently only `en.json` exists.
