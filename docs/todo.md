# Dynamic Sheets – Todo

Planned features that are not part of the app yet. [spec.md](spec.md) describes only what the app does today; when a feature is implemented, its section moves from here into the spec. The order of work is the roadmap in the [README](../README.md#roadmap).

Each section lists what is **decided** and what is still **open**.

## 1. Resources tab

The Resources dialog with its Variables, Icons, Images, Colors and Tables tabs, the uses of variables and the paste dialog exist (spec 6.9). The other tabs are there as placeholders ("Not yet implemented"); later phases fill them:

| Tab           | Content                                              | Section |
| ------------- | ---------------------------------------------------- | ------- |
| **Functions** | procedures run by buttons                            | 12      |
| **Groups**    | named groups of elements with a visibility condition | 10      |

Decided for every new tab:

- **Every resource has a key** – an identifier (`[a-zA-Z_][a-zA-Z0-9_]*`), unique within its tab. The key is how the sheet refers to it (`#tab.key`, spec 3.11).
- Renaming a key rewrites every reference to it, like renaming a variable (spec 6.5).
- Each resource shows where it is used, with the tree and locate buttons of the Variables tab (spec 6.9.2). Removing a resource that is in use lists its uses first.
- The search in the dialog header filters every tab with `fuzzySearch` (spec 6.9), on its key at least; which other texts a tab matches is settled with the tab.
- The settings are not part of the resources: they have their own toolbar button (spec 6.10).
- A tab whose resources can be pasted registers a `ResourceKind` in `RESOURCE_KINDS` (spec 6.9.3) and, where it has one, a preview component in `resourceTabInfo`. Copied elements carry the resources they reference and pasted ones follow the renames (spec 6.9.3): a new tab's `ResourceKind` names its reference tab.
- Every change in a tab is an undo step of its own, and undoing it shows the undo toast with the tab's resource name ("Color red restored", spec 6.6) – a new tab adds its `undoToast.subject`, `undoToast.count` (and `undoToast.order` when it can be reordered) messages. Lists that can be reordered use `ReorderHandle` (spec 6.6). The tab marks its rows with `data-highlight-key`, so the toast's Show can highlight a row (spec 6.9).

## 10. Visibility and groups

Switch parts of the sheet in fill mode – e.g. tabs "Attacks | Spells | Notes" on the same area, controlled by a choice element shown as `segment`. There is no accordion element: collapsing is covered by visibility.

### 10.1 Visibility condition

- **Every element** and **every named group** may have an optional **visible when** expression with a boolean result: `tab == "spells"`, `wild_shape`, `level >= 3`. `""` (the default) means always visible.
- An element in a group is visible only when **both** its own condition and the group's are `true`.
- Hidden means **not shown only**: variables of hidden elements still exist, keep their values and are evaluated as usual. Switching a tab never changes a calculation. Hidden inputs are not reachable with Tab either.
- A condition with an error or without a boolean result (`tab == `, `level`) **keeps the element or group visible** and shows the error in its badge, so nothing disappears silently.
- **Element field:** "Visible when" in the **Layout** tab of the element configuration, below position and size – an `ƒx` field with type `boolean` and completion. It is a place of uses (6.9.2) and a locate target, like the other expression fields.
- **Labels** follow only their own condition – a label whose `for` element is hidden stays visible unless it is hidden itself (group it or give it the same condition).
- **Design mode** hides the same elements as fill mode, so overlapping tabs do not pile up. A toolbar switch **"Show hidden elements"** (design mode only) shows them dimmed; dimmed elements can be selected and edited like any other. The switch is kept for the session only (off at every app start).
- **Switching tabs while designing** works through fill mode: change the controlling value there and go back to design mode. Inputs stay non-interactive in design mode.
- **Locate** (Variables tab, problems, uses) to a hidden element switches to design mode, turns on "Show hidden elements" and selects and highlights the element.
- **Printing** (section 15) prints the current state, like fill mode shows it.

### 10.2 Groups

- **Anonymous groups** (no key) only move several elements together. They have no configuration dialog and no condition. An anonymous group **always has at least 2 elements**: whatever leaves it with fewer – Remove from group, deleting or cutting elements, dragging an element to another page, an element joining a named group – dissolves it (its last element becomes ungrouped), in the same undo step.
- **Named groups** have a key and an optional visibility condition and are listed in the **Groups** tab of the Resources dialog. A named group may exist without elements (it stays when its last element leaves or is deleted) and can get elements again later.
- A group holds any number of elements. **An element belongs to at most one group**, and groups are **flat** (no groups in groups). All elements of a group lie on **one page**; an empty named group belongs to no page until it gets an element.
- **Creating and dissolving** in design mode: context menu **Group** (Ctrl/Cmd+G) makes an anonymous group of the selection – disabled for fewer than 2 selected elements and while the selection contains an element that already belongs to a group (ungroup first) or elements of several pages. **Ungroup** (Ctrl/Cmd+Shift+G) removes the selected group's elements from it; an anonymous group disappears, a named one stays empty.
- **Naming:** the context menu of an anonymous group offers **Name group…**, which opens the **Edit group** dialog with an empty key (required); saving makes it a named group. A named group's context menu offers **Edit group…** instead. Edit group is a resource edit dialog like Edit color (`useEditedResource`, Save/Cancel, one undo step): **Key**, **Visible when** (`ƒx`, `boolean`), the group's elements as its uses (with locate), and **Remove** – removing a group ungroups its elements and keeps them (asks first when it has elements, listing them like other uses).
- **Joining and leaving:** the Layout tab gets a **Group** dropdown (None and the named groups), and the context menu **Add to group ▸** (named groups) and **Remove from group**. Only groups on the element's page and empty groups are offered, so a group stays on one page. A single element of a group dragged to another page leaves its group.
- **Selecting (group first):** a click on an element of a group selects the whole group; a second click on an element of the already selected group selects only that element. Shift/Ctrl+click toggles whole groups, and a selection rectangle that touches an element of a group selects the whole group. Focusing a grouped element with the keyboard selects its group like a click. Dragging moves what is selected; a selected group has **no resize handles** (to resize an element, select it inside the group). A **double click** always opens the configuration of the element under the pointer, even when only its group was selected – Edit group opens only from the context menu (and the Groups tab).
- **Look in design mode:** a selected group gets one outline around all its elements and a caption with a group icon and its key (or "Group"). While a single element of a group is selected, the group's outline is shown dashed and the element's caption names the group.
- **Group badge:** a group whose condition has an error shows an **error badge of its own** (at the group's outline, in both modes), listing the problem with a locate that opens Edit group. Group badges are allowed wherever a problem belongs to the group rather than to one element.
- **Actions on a selected group** apply to all its elements: Cut, Copy, Duplicate, Bring to front, Send to back, Delete. Deleting a named group's elements keeps the (empty) named group.
- **Duplicate and paste always create new groups:** copies of a group's elements form a new group – an anonymous group a new anonymous group (a single copy stays ungrouped), a named group a new named group with the same condition and the key with a `_2` (`_3`, …) suffix when it is taken, like variable names. Copies never join an existing group, so groups do not go through the paste dialog. The clipboard carries the groups of the copied elements (key and condition).
- **Groups tab:** a reorderable list (`ReorderHandle`) like the Colors tab. Each row shows the key, the condition and the number of elements and opens Edit group on press; a row with a condition error shows it. **Add group** creates an empty named group (opens Edit group). The search matches key and condition. The uses of a group are its elements (locate selects them in design mode). Removing, renaming, reordering and adding are undo steps with the undo toast's group messages (`undoToast.subject`, `count`, `order`), and rows are marked with `data-highlight-key`.
- Groups are no values: there is no `#group.key` reference (yet).
- **Also:** renaming a variable rewrites the conditions of elements and groups like every other expression (6.5); turning "Show hidden elements" off drops hidden elements from the selection; a group's condition is a place of uses ("Visible when of group spells"). The showcase gets a page "Visibility & groups": tabs switched by a segment choice, a condition on an element and on a named group, an anonymous group, an empty named group, a label next to a hidden element, and the errors (condition without a boolean result, a group's condition error with its badge).

Open: nothing.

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

Decided: hidden elements (section 10) are not printed – printing shows the current state, like fill mode.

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
