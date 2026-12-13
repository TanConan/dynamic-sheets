# Dynamic Sheets – Todo

Planned features that are not part of the app yet. [spec.md](spec.md) describes only what the app does today; when a feature is implemented, its section moves from here into the spec. The order of work is the roadmap in the [README](../README.md#roadmap).

Each section lists what is **decided** and what is still **open**.

## 1. Resources tab

The Resources dialog with its Variables, Icons, Images, Colors, Tables and Groups tabs, the uses of variables and the paste dialog exist (spec 6.9). The Functions tab is there as a placeholder ("Not yet implemented"); a later phase fills it:

| Tab           | Content                   | Section |
| ------------- | ------------------------- | ------- |
| **Functions** | procedures run by buttons | 12      |

Decided for every new tab:

- **Every resource has a key** – an identifier (`[a-zA-Z_][a-zA-Z0-9_]*`), unique within its tab. The key is how the sheet refers to it (`#tab.key`, spec 3.11).
- Renaming a key rewrites every reference to it, like renaming a variable (spec 6.5).
- Each resource shows where it is used, with the tree and locate buttons of the Variables tab (spec 6.9.2). Removing a resource that is in use lists its uses first.
- The search in the dialog header filters every tab with `fuzzySearch` (spec 6.9), on its key at least; which other texts a tab matches is settled with the tab.
- The settings are not part of the resources: they have their own toolbar button (spec 6.10).
- A tab whose resources can be pasted registers a `ResourceKind` in `RESOURCE_KINDS` (spec 6.9.3) and, where it has one, a preview component in `resourceTabInfo`. Copied elements carry the resources they reference and pasted ones follow the renames (spec 6.9.3): a new tab's `ResourceKind` names its reference tab.
- Every change in a tab is an undo step of its own, and undoing it shows the undo toast with the tab's resource name ("Color red restored", spec 6.6) – a new tab adds its `undoToast.subject`, `undoToast.count` (and `undoToast.order` when it can be reordered) messages. Lists that can be reordered use `ReorderHandle` (spec 6.6). The tab marks its rows with `data-highlight-key`, so the toast's Show can highlight a row (spec 6.9).

## 12. Functions and buttons

Functions are named procedures, written by the sheet author, that **change values** of the sheet. They run only when a **button element** is pressed in fill mode – never while the sheet is evaluated. Expressions stay pure: user functions cannot be called from `${}` or `@{}`, and the built-in functions are unaffected. Functions change values only, never the layout or the configuration of elements.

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

Pressing the button rewrites the textarea text to `HP: @{health = 9}`.

### 12.1 Language

A small statement language in the style of JavaScript/C, built on the expression language (spec 3.2–3.4): the same literals, operators, types, resource references (`#color.red`, `#table.…` lookups, spec 3.11/3.14) and built-in functions.

| Statement                                                   | Meaning                                           |
| ----------------------------------------------------------- | ------------------------------------------------- |
| `let name = expression`                                     | declares a local variable, visible in its block   |
| `name = expression`, `+=`, `-=`, `*=`, `/=`                 | assigns a local variable or a `ref` parameter     |
| `@name = expression`, `@name += …`                          | assigns a sheet variable                          |
| `if (condition) { … } else if (condition) { … } else { … }` | the condition must be a boolean                   |
| `other_function(argument, …)`                               | runs another function (functions return no value) |

- **Lines:** strictly **one statement per line**, there is no `;`. `if (…) {` opens its block on the same line, `}` closes it on a line of its own, `} else {` and `} else if (…) {` continue it. Empty lines are allowed. Indentation has no meaning (the editor keeps it tidy, 12.4).
- **Comments:** `//` starts a comment up to the end of the line – on a line of its own or after a statement, never inside a string.
- **Names:** `@name` always means a **sheet variable** – for reading (`let total = @strength_mod + bonus`) and for writing. Names without `@` are only parameters and local variables. `@` exists only inside function bodies: the fields of a button (12.5) are ordinary expressions with plain variable names.
- **No shadowing:** a `let` may not reuse the name of a parameter or of a local variable that is visible at that place (error). Sibling blocks may each declare their own `let x`.
- **Assignable sheet variables:** only values that can also be changed by hand – number, checkbox and choice elements, and declarations with a fixed value in textareas (`@{health = 3}`: a literal number, string or boolean – no maps, no references –, the same as inline controls in spec 3.10). A disabled control (12.6) stays assignable. Assigning a computed declaration (`@{max_hp = con * 2}`), a named textarea, a variable defined more than once or an unknown variable is an error. Writing a declaration rewrites its literal in the textarea text; writing an element sets its stored value.
- **Types when writing:** the new value must have the type of the current one (number, boolean, string). A choice only accepts one of its keys. Numbers are not clamped to a range, like stored values (spec 4.3).
- **Random numbers:** `random(min, max)` returns a random integer between `min` and `max` (both included). It is available only inside functions – expressions stay deterministic – and the result is usually stored in a variable shown on the sheet, e.g. `@last_roll = random(1, 20) + @attack_bonus`.
- **No loops** in this phase, and no return values – so every function ends after a bounded number of statements, and no statement limit is needed. There is no other output than changed values: results that should be seen are written to a variable on the sheet.

### 12.2 Parameters

- A function has a list of parameters of two kinds:
  - **Value parameters** (`amount`) receive a value. The argument can be any expression, evaluated when the button is pressed (`3`, `level * 2`, `"fire"`). Assigning a value parameter is an error.
  - **Reference parameters** (`ref target`) stand for an assignable sheet variable: reading `target` reads that variable, assigning `target` writes it. The argument must name an assignable sheet variable, or – when one function calls another – a `ref` parameter of the calling function.
- Parameter names are identifiers, unique within the function and not reserved (12.4); a problem marks the parameter's row in the editor.
- Parameters are untyped; type errors show up when the function runs.
- `@name` and reference parameters do the same thing; a reference parameter makes a function reusable for several variables (`decrease(health, 1)`, `decrease(arrows, 1)`).

### 12.3 Running

- **When:** a function runs when its button is pressed in fill mode (right away, or after its confirmation when it has one, 12.5). In design mode pressing a button selects it, like every element.
- **Sequential:** statements run in order, and every assignment is visible to the following statements right away – including values derived from it (the dependency graph is evaluated again on the function's working copy).
- **All or nothing:** a function runs on a working copy of the values. Only when it finishes without an error are all changes applied at once, as **one undo step**. On an error nothing changes.
- **Undo toast:** the step carries a note with the button's rendered label as plain text (the function name when the label is empty), so undoing and redoing it reads "Take 3 damage undone" / "… redone".
- **Calls:** functions may call other functions. Direct and indirect recursion is detected while editing and is an error, so a function always ends.
- **Errors while editing** (shown in the Edit function dialog like template errors – marked in the body and listed –, and on every button that uses the function): syntax errors, unknown sheet variables, parameters or functions, assigning something that is not assignable, a value parameter assigned, a shadowing `let`, wrong argument counts, recursion. A button whose function has such an error is disabled (12.5).
- **Errors while running** (type errors, division by zero, a value that is none of a choice's keys, an unknown map key): nothing changes, the button shakes briefly (not with reduced motion) and an error toast names the function, the line and the error, e.g. "take_damage, line 3: Expected a number, got a string".

### 12.4 Functions tab and Edit function dialog

- **Functions tab** (section 1) replaces the placeholder. **Rows** (`ResourceRow`): function icon, the name, the parameters (`ref target, amount`), the description (when set) and the uses toggle – the buttons that run the function and the functions that call it. A press on a row opens Edit function. The functions keep their own order, reorderable with `ReorderHandle` (one undo step each); **"Add function"** follows them, then the unknown functions (named by a button or a call but missing: a press adds a function with that name, the rename button renames the references). Rows are marked with `data-highlight-key`.
- **Search:** the name (fuzzy, highlighted) and the description.
- **Edit function dialog** (`EditFunctionDialog`, logic in a `function` store built on `useEditedResource`, like Edit table): resizable (`resizable`, own `height-key`), it edits a **draft** with live errors; **Save** applies everything as one undo step (renames included), **Cancel** drops it. Save is disabled while the name or a parameter name is invalid or taken; errors in the body do not block it (the buttons then show them). **Remove** asks first when buttons or other functions use it, listing the uses.
- **Fields:**
  - **Name** – the function's key. Names are identifiers, unique among the functions and not reserved (built-in functions, `true`, `false`, `let`, `if`, `else`, `ref`, `function`). Functions have their own namespace, separate from variables, because they are only called as statements.
  - **Description** – optional, one line of plain text. Shown in the row of the Functions tab and below the function dropdown of the button dialog (12.5).
  - **Parameters** – a list editor, not a text field: each row has the name, a **ref** switch, a `ReorderHandle` and a remove button; **"Add parameter"** below. Rows have stable ids in the draft, so renames and moves are exact (12.7).
  - **Body** – a code field. The author never types the frame: the signature `function name(ref target, amount) {` is shown greyed out above it (built from name and parameters) and `}` below it, the body indented one level between them.
- **Highlighting:** an overlay – a colored copy of the text behind a transparent textarea: keywords (`let`, `if`, `else`), `@`sheet variables, strings and numbers in their colors, comments greyed out, errors underlined (the message in the list of problems).
- **Completion** (the shared completion, spec 3.9): `@` lists the sheet variables (assignable ones first when assigning), plain names list parameters, visible locals and functions, `#` the resources.
- **Editing keys:** Tab / Shift+Tab indent and outdent the selected lines (or the current line) by two spaces; Enter keeps the indentation of the line (one level more after a line ending in `{`); typing `}` on a line that holds only whitespace outdents it by one level. No auto-closing of brackets or quotes.
- **Escape in the body:** the first Escape closes the completion when it is open; otherwise it releases Tab – Tab and Shift+Tab move the focus again until the field is focused anew – instead of closing the dialog. A second Escape closes the dialog. A hint below the field says so ("Tab indents. Press Escape, then Tab to leave the field.").
- No "Run" or "Try" in the editor: functions run only from buttons.
- **Adding:** "Add function" opens the dialog with the first free name (`function_1`, …), no parameters and an empty body.

### 12.5 Button element

A new element type `button`, rendered as a native `<button>`. It has no name and no value; it is not a variable source. Element only – there is no inline button in textareas.

| Setting      | Meaning                                                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Label        | a template: may use `${…}`, including icons, e.g. `${#icon.heart} Heal (${heal_amount})`                                                                     |
| Function     | picked from the list of the sheet's functions; the function's description is shown below the dropdown                                                        |
| Arguments    | one field per parameter, labeled with its name: a dropdown of the assignable variables for `ref` parameters, an expression field (`ƒx`) for value parameters |
| Enabled when | the Enabled when of every fillable element (12.6), e.g. `arrows > 0`                                                                                         |
| Confirmation | optional template; when set, pressing the button asks it in a confirmation dialog before running (e.g. "Take a long rest?")                                  |

- **Expressions:** arguments are ordinary expressions with plain variable names (`level * 2`), like everywhere outside function bodies.
- **Confirmation is optional and off by default:** the Confirmation field starts empty, and a button with an empty confirmation runs its function right away on the first press – no dialog. Only a button whose confirmation is set asks first. Clearing the field turns the question off again. A confirmation that renders as empty text (e.g. `${""}`) counts as not set.
- **Confirmation dialog** (only when set): the rendered question, **Cancel** and a confirm button carrying the button's label (plain text).
- **Look:** by default a filled button in the primary color with its contrast color as text (`$sheet-fill`/`$sheet-on-fill`); Style `background` and `color` override it like on other elements. No display variants. Disabled, it is dimmed.
- **Errors:** a button whose function is missing or has errors or whose arguments have errors (missing, wrong count, not assignable, evaluation errors) is **disabled** and shows the error badge with all its problems. An error in its Enabled when alone leaves it enabled, like on every element (12.6).
- **New button:** label "Button", no function, no confirmation – disabled, with the error "Choose a function" until one is picked. Its dialog opens on the **Button** tab.
- **Dialog tabs:** **Button** (lucide `mouse-pointer-click`: label, function, arguments, Enabled when, confirmation), then **Style** and **Layout**.
- The button stores its function by name and its arguments by parameter name. Renaming the function rewrites the name in every button; a button whose function no longer exists shows an error, like an expression with an unknown variable. When the parameter list changes, a missing argument is an error on the button until it is configured; arguments of removed parameters are dropped.

### 12.6 Enabled when

One system for every fillable control: **number, checkbox, choice, textarea and button elements**, and the **inline controls** of textareas (spec 3.10), can be disabled by a condition.

- **Elements:** a new setting **Enabled when** (`enabledWhen`, an expression string, `""` by default = always enabled), an expression field (`ƒx`) with a boolean result, e.g. `has_bow` or `arrows > 0`. It sits in the **first tab** of the configuration dialog – Variable (textarea, number, checkbox, choice) or Button –, below the element's own fields. Text, label and image elements have nothing to fill and do not get it.
- **Inline controls:** a new option **`enabled`** in `OPTIONS` (spec 3.12) for every `@{…}` control, named or anonymous: `@{arrows = 5; min: 0, buttons, enabled: has_bow}`. It needs a value; on a plain declaration without a control and in `${…}` it is an unknown option. Completion and validation come from the option system.
- **Disabled:** while the condition is `false`, the control is a native disabled control – dimmed in the disabled look of the shared components (`SheetCheckbox`, `SheetNumberInput`, `SheetChoice`, the button), not focusable, no dropdown, no drag, no −/+; a label targeting it does nothing. The value stays readable and keeps counting for the sheet. Design mode is unaffected.
- **Textarea:** a disabled textarea is locked as a whole – the textarea editor does not open, and every inline control inside it is disabled too, whatever its own `enabled` says. The rendered text stays fully readable.
- **Functions** may still write a disabled value: Enabled when only blocks changes by hand. That allows values that only buttons change (`enabled when: false`). Assignability (12.1) does not depend on it.
- **Errors:** a condition that is not a boolean or has an error (unknown variable, …) leaves the control **enabled** and shows the error on the element's error badge and at the field – a typo never locks a value. (A button is still disabled by errors of its function or its arguments, 12.5.)
- **Independent of visibility:** Visible when (spec 4.4.1) hides, Enabled when locks; an element can have both.
- **Uses and renaming:** the condition is a place of uses ("Enabled when", and `enabled of arrows` for the option of an inline control, like the other options), renamed with variables and resources and a locate target (the field in the first tab, or the textarea editor for an inline option).
- **Showcase:** each fillable element's page shows it with Enabled when (enabled and disabled), the textarea page an inline control with `enabled` and a locked textarea, and the errors page a broken condition.

### 12.7 Uses, renaming, clipboard, file

- **Uses** (spec 6.9.2): every `@name` in a function body is a use of that sheet variable (place "Function take_damage"); its locate opens Edit function with the caret right after it. A `ref` argument and every name in an argument of a button are uses too ("Argument target"). Unknown `@names` in bodies are listed under Unknown variables. Resource references in bodies are uses of the resource. A function's uses are the buttons that run it and the calls in other functions.
- **Renaming** (spec 6.5) also covers functions: renaming a sheet variable rewrites `@name` in function bodies and the variable in button arguments; renaming a resource rewrites its references in bodies; renaming a function rewrites its calls in other functions and its name in every button. Save of Edit function follows the parameter rows by their ids: a renamed parameter is rewritten in the body and in the buttons' arguments; a removed one drops its argument in buttons and calls.
- **Clipboard** (spec 6.7): copying a button also copies the functions it uses and the functions those call; pasting follows the paste dialog (spec 6.9.3). Pasted functions are shared resources: they are not rewritten by the variable renames of a paste (a pasted body keeps `@health` even when the pasted elements got `health_2`).
- **Undo toast:** functions add their `undoToast.subject`, `undoToast.count` and `undoToast.order` messages; Show highlights the row.
- **File:** the sheet gets `resources.functions` (`{ name, description, params: { name, ref }[], body }[]`), the button element its fields (`label`, `function`, `arguments` by parameter name, `enabledWhen`, `confirmation`) and the number, checkbox, choice and textarea elements `enabledWhen`; no migration before 1.0.0 (see CLAUDE.md).

### 12.8 Decided details

- **Paste:** functions register a `ResourceKind` (`referencesOf` lists the functions a body calls, `renameReferences` follows "Copy" renames in calls and buttons). Two functions have the same content when parameters and body are equal; the paste dialog previews a function by its signature.
- **Parameter moves:** reordering parameters reorders the arguments of calls in other function bodies (buttons store them by name and need nothing).
- **Showcase:** a page "Functions & buttons" – buttons with a label with icon and value, with Enabled when, with and without a confirmation, styled, broken (no function, missing argument), a function with `random`, one function used for two variables through `ref`, a call, and a runtime error (division by zero).
- **Phones:** no special body editor. Tab handling only matters for hardware keyboards; highlighting and completion work the same on touch; the dialog is the usual bottom sheet.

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
