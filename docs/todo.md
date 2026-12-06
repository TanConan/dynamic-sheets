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

- **Every resource has a key** – an identifier (`[a-zA-Z_][a-zA-Z0-9_]*`), unique within its tab. The key is how the sheet refers to it (`#tab.key`, spec 3.11).
- Renaming a key rewrites every reference to it, like renaming a variable (spec 6.5).
- Each resource shows where it is used, with the tree and locate buttons of the Variables tab (spec 6.9.2). Removing a resource that is in use lists its uses first.
- The search in the dialog header filters every tab with `fuzzySearch` (spec 6.9), on its key at least; which other texts a tab matches is settled with the tab.
- Icons are read-only at first; adding custom icons stays possible later.
- Images are images only – the sheet does not store arbitrary files.
- The settings are not part of the resources: they have their own toolbar button (spec 6.10).
- A tab whose resources can be pasted registers a `ResourceKind` in `RESOURCE_KINDS` (spec 6.9.3) and, where it has one, a preview component in `resourceTabInfo`. Copied elements carry the resources they reference and pasted ones follow the renames (spec 6.9.3): a new tab's `ResourceKind` names its reference tab.
- Every change in a tab is an undo step of its own, and undoing it shows the undo toast with the tab's resource name ("Color red restored", spec 6.6) – a new tab adds its `undoToast.subject`, `undoToast.count` (and `undoToast.order` when it can be reordered) messages. Lists that can be reordered use `ReorderHandle` (spec 6.6). The tab marks its rows with `data-highlight-key`, so the toast's Show can highlight a row (spec 6.9).

## 4. Icons

A curated, built-in icon set plus the sheet's own icons, usable wherever a value can be rendered.

Decided:

- **Icon type:** `#icon.key` is a reference of the new type `icon` (spec 3.11), like `#color.key`: it can be stored in variables, chosen with conditions, compared with `==`/`!=` and joined with text by `+` (`#icon.heart + " Heal"` renders the icon followed by the text, spec 3.2). Where a template becomes plain text (the value of a named textarea) or a map access key, an icon is the `referenceAsText` error, like a color. An unknown key is `unknownResource`.
- **Rendering:** an icon is drawn inline in the box of the color swatch and the inline checkbox and aligned like them, so icons, swatches and checkboxes line up and a line never gets taller. It takes the text color (`currentColor`) or the color of its style (spec 3.12): `${#icon.shield; style: {color: #color.blue}}`. Every icon – built-in or custom – is drawn the same way, as a **silhouette**: a CSS mask of its SVG filled with the color, so file content never runs. Its accessible name is its key. Works in every template – text and label content, textareas, option labels (dropdown lists show them, like swatches), later the labels of buttons (section 12).
- **One key namespace:** built-in and custom icons share `#icon.key`. Built-in keys are fixed `snake_case` identifiers; a custom key must not equal a built-in one (it is a key problem like a duplicate).
- **Built-in set:** the icons listed below, from **Lucide** (generic symbols, already a dependency) and **game-icons** (tabletop motifs; new build-time dependency `@iconify-json/game-icons`, approved – only the listed icons are bundled, so they always work offline). The mix of outline and filled styles is accepted. Each built-in icon has a category and a few search tags.
- **Attribution:** game-icons is CC BY 3.0. A small line at the end of the Icons tab credits it: "Icons from game-icons.net (CC BY 3.0) and Lucide (ISC)", with links.
- **Custom icons** are part of phase 14 and stored in the sheet (`resources.icons`, like colors): **SVG only**, at most **100 KB** per file (a larger or invalid file shows an error toast). They are always drawn as silhouettes in the text or style color – multi-colored files lose their colors.
- **Icons tab:** rows like the Colors tab (preview, key, uses count with the uses tree, `ResourceRow`). The built-in icons come first, under their **category headings** (always open, not collapsible), read-only; the custom icons follow in their own group with **"Add icon"**. The search matches the key and the tags of built-in icons (`hp` finds the heart). The attribution line ends the tab.
- **Adding and editing:** "Add icon" opens the file picker, then an **Edit icon dialog** (like Edit color): preview, the key (suggested from the file name, made a valid unique key) and "Replace file"; Save adds it as one undo step. Opening a custom row opens the same dialog: rename (rewrites every reference, spec 6.9.4), replace the file (the key and references stay), remove (lists its uses first). **Dropping** SVG files onto the Icons tab adds every valid file at once, with keys from the file names (made unique with `_2`, `_3` …); one drop is one undo step, and every invalid or too large file shows an error toast.
- **Order:** custom icons can be reordered with `ReorderHandle`, like custom colors; each move is an undo step.
- **Completion:** after `#` the tabs include `icon`; after `#icon.` the icons are offered with their preview – the custom icons first (in their order), then the built-in ones in category order. Ctrl+Space in plain text gets one entry `${#icon.…}` that inserts `${#icon.}` and reopens the list with the icons. There is no separate picker button.
- **Resources:** custom icons are a `ResourceKind` (copied with elements, pasted with the paste dialog, spec 6.9.3), with the undo toast messages ("Icon heart restored") and `data-highlight-key` rows. Built-in icons are never copied – they exist in every sheet.

### 4.1 Built-in icons

Proposed list for review (key → source icon, search tags). `l:` is Lucide, `g:` is game-icons.

| Category      | Key                | Source                              | Tags                     |
| ------------- | ------------------ | ----------------------------------- | ------------------------ |
| **Symbols**   | `arrow_up`         | l:arrow-up                          | up, increase             |
|               | `arrow_down`       | l:arrow-down                        | down, decrease           |
|               | `arrow_left`       | l:arrow-left                        | left, back               |
|               | `arrow_right`      | l:arrow-right                       | right, next              |
|               | `chevron_up`       | l:chevron-up                        | up                       |
|               | `chevron_down`     | l:chevron-down                      | down                     |
|               | `plus`             | l:plus                              | add, more                |
|               | `minus`            | l:minus                             | remove, less             |
|               | `cross`            | l:x                                 | close, no, fail          |
|               | `check`            | l:check                             | yes, done, success       |
|               | `star`             | l:star                              | favorite, rank           |
|               | `circle`           | l:circle                            | dot, empty               |
|               | `square`           | l:square                            | box                      |
|               | `triangle`         | l:triangle                          |                          |
|               | `diamond`          | l:diamond                           |                          |
|               | `hexagon`          | l:hexagon                           |                          |
|               | `info`             | l:info                              | note, hint               |
|               | `warning`          | l:triangle-exclamation-point        | danger, alert            |
|               | `question`         | l:circle-question-mark              | help, unknown            |
|               | `eye`              | l:eye                               | see, perception, visible |
|               | `eye_off`          | l:eye-off                           | hidden, blind            |
|               | `lock`             | l:lock                              | locked, closed           |
|               | `unlock`           | l:lock-open                         | open                     |
|               | `clock`            | l:clock                             | time, round              |
|               | `flag`             | l:flag                              | goal, mark               |
|               | `crosshair`        | l:crosshair                         | aim, target              |
| **Combat**    | `sword`            | g:broadsword                        | weapon, attack, melee    |
|               | `swords`           | g:crossed-swords                    | battle, fight, combat    |
|               | `axe`              | g:battle-axe                        | weapon                   |
|               | `dagger`           | g:plain-dagger                      | knife, weapon            |
|               | `spear`            | g:barbed-spear                      | polearm, weapon          |
|               | `mace`             | g:mace-head                         | club, weapon             |
|               | `bow`              | g:pocket-bow                        | ranged, weapon           |
|               | `arrows`           | g:arrow-cluster                     | ammo, ammunition         |
|               | `shield`           | g:shield                            | armor, defense, ac       |
|               | `shield_check`     | g:checked-shield                    | protected, save          |
|               | `helmet`           | g:visored-helm                      | armor                    |
|               | `armor`            | g:breastplate                       | armor, ac                |
|               | `fist`             | g:fist                              | punch, unarmed, strength |
|               | `target`           | g:archery-target                    | aim, hit                 |
| **Magic**     | `magic`            | g:magic-swirl                       | spell, arcane            |
|               | `fireball`         | g:fireball                          | fire, spell              |
|               | `lightning`        | g:lightning-branches                | shock, thunder, spell    |
|               | `ice`              | g:ice-bolt                          | cold, frost, spell       |
|               | `spellbook`        | g:spell-book                        | spells, grimoire         |
|               | `staff`            | g:wizard-staff                      | wizard                   |
|               | `wand`             | g:fairy-wand                        | magic                    |
|               | `crystal_ball`     | g:crystal-ball                      | divination, scry         |
|               | `scroll`           | g:scroll-unfurled                   | spell, letter            |
|               | `rune`             | g:rune-stone                        | glyph                    |
|               | `pentacle`         | g:pentacle                          | ritual, occult           |
|               | `holy`             | g:holy-symbol                       | divine, cleric           |
|               | `ankh`             | g:ankh                              | life, divine             |
|               | `cauldron`         | g:cauldron                          | alchemy, brew            |
| **Health**    | `heart`            | l:heart                             | health, life, hp         |
|               | `heart_plus`       | g:heart-plus                        | heal, healing            |
|               | `heartbeat`        | g:heart-beats                       | alive, pulse             |
|               | `broken_heart`     | g:broken-heart                      | damage, hurt             |
|               | `wound`            | g:bleeding-wound                    | bleed, damage            |
|               | `skull`            | g:death-skull                       | death, dead, dying       |
|               | `skull_crossbones` | g:skull-crossed-bones               | poison, danger, deadly   |
|               | `bandage`          | g:bandage-roll                      | first aid, heal          |
|               | `potion`           | g:health-potion                     | heal, drink              |
|               | `poison`           | g:poison-bottle                     | toxic                    |
|               | `sleep`            | g:night-sleep                       | rest, unconscious        |
|               | `brain`            | g:brain                             | mind, intelligence       |
|               | `muscle`           | g:muscle-up                         | strength                 |
|               | `sprint`           | g:sprint                            | speed, move, dexterity   |
| **Dice**      | `d4`               | g:d4                                | dice                     |
|               | `d6`               | g:dice-six-faces-six                | dice                     |
|               | `d8`               | g:dice-eight-faces-eight            | dice                     |
|               | `d10`              | g:d10                               | dice                     |
|               | `d12`              | g:d12                               | dice                     |
|               | `d20`              | g:dice-twenty-faces-twenty          | dice, roll               |
|               | `dice`             | g:perspective-dice-six-faces-random | roll, random             |
| **Items**     | `coins`            | g:two-coins                         | gold, money              |
|               | `gold`             | g:gold-bar                          | treasure, money          |
|               | `gem`              | g:cut-diamond                       | jewel, treasure          |
|               | `ring`             | g:diamond-ring                      | jewelry                  |
|               | `pendant`          | g:gem-pendant                       | amulet, necklace         |
|               | `chest`            | g:locked-chest                      | treasure, loot           |
|               | `backpack`         | g:knapsack                          | inventory, bag           |
|               | `key`              | g:key                               | unlock                   |
|               | `torch`            | g:torch                             | light                    |
|               | `lockpicks`        | g:lockpicks                         | thief, tools             |
|               | `food`             | g:meat                              | ration, eat              |
|               | `bread`            | g:bread                             | ration, eat              |
|               | `waterskin`        | g:water-flask                       | drink, water             |
|               | `book`             | g:open-book                         | knowledge, lore          |
|               | `quill`            | g:quill-ink                         | write, notes             |
|               | `map`              | g:treasure-map                      | travel, quest            |
|               | `compass`          | g:compass                           | travel, direction        |
|               | `crown`            | g:crown                             | king, rank, royal        |
|               | `hourglass`        | g:hourglass                         | time, duration           |
|               | `anvil`            | g:anvil                             | craft, smith             |
|               | `hammer`           | g:hammer-drop                       | craft, tool              |
| **Nature**    | `sun`              | g:sun                               | day, light               |
|               | `moon`             | g:moon                              | night                    |
|               | `fire`             | g:flame                             | burn, flame              |
|               | `water`            | g:drop                              | drop, liquid             |
|               | `snowflake`        | g:snowflake-1                       | cold, winter             |
|               | `wind`             | g:wind-slap                         | air, storm               |
|               | `mountain`         | g:mountains                         | earth, terrain           |
|               | `leaf`             | g:oak-leaf                          | plant, nature            |
|               | `mushroom`         | g:mushroom                          | fungus, forest           |
|               | `tree`             | g:pine-tree                         | forest                   |
|               | `campfire`         | g:campfire                          | rest, camp               |
|               | `castle`           | g:castle                            | city, fortress           |
|               | `tower`            | g:tower-flag                        | keep                     |
|               | `door`             | g:wooden-door                       | room, exit               |
|               | `trap`             | g:wolf-trap                         | danger                   |
| **Creatures** | `wolf`             | g:wolf-head                         | beast, animal            |
|               | `dragon`           | g:dragon-head                       | monster, beast           |
|               | `spider`           | g:spider-face                       | monster                  |
|               | `ghost`            | g:ghost                             | undead, spirit           |
|               | `bat`              | g:bat                               | night, animal            |
|               | `wings`            | g:angel-wings                       | fly, flight, angel       |
|               | `footprint`        | g:footprint                         | track, move, steps       |

Open:

- Review of the list above (strike, rename or add icons).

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

Make entries stand out at a glance – e.g. telling attacks, bonus actions and reactions apart in a list of actions. Markup uses the `style` map of rendered values (spec 3.12) instead of a separate markdown syntax; `color`, `fontSize` and `fontWeight` exist since phase 12.

```
${"Off-hand attack"; style: {fontWeight: "bold", color: #color.orange}}
${"Opportunity attack"; style: {background: #color.yellow}}
```

Decided:

- Markup: **bold** (`fontWeight`, phase 12), **italic**, **text color** (`color`, phase 12), **marker** (colored background behind the text) and **tag** (a small colored box with short text, e.g. "Bonus" or "Reaction"). Colors come from the Colors tab. They are properties of the `style` map (camelCase), defined in `STYLE_PROPERTIES` like the existing ones (spec 3.12).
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
