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

## 19. Element styling and shapes

Every element can be styled beyond today's style map (`color`, `background`, `fontSize`, `fontWeight`, `fontStyle`, `textAlign`, spec 4.1 and 3.12): a border, rounded corners, a box background and padding. Named styles in a new **Styles** tab make a look reusable, and a new static **shape** element (rectangle, ellipse, line) replaces the planned box and divider elements. Colors always come from the Colors tab (spec 6.9.4), so every style works in light and dark mode – no free color values.

### Style properties

New properties of the same `style` map (`STYLE_PROPERTIES`), so they are expressions, completed, checked and reusable like the existing ones:

| Property        | Value                                           | Notes                                                                                   |
| --------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------- |
| `borderWidth`   | a number ≥ 0, in pt                             | `0` removes a default border                                                            |
| `borderStyle`   | `"solid"`, `"dashed"`, `"dotted"` or `"double"` | default `"solid"`; `"double"` needs about 3 pt to show                                  |
| `borderColor`   | a color (`#color.key`)                          | default `border`                                                                        |
| `borderRadius`  | a number ≥ 0, in pt                             | rounds the box's corners (an image is clipped to them); on a line it rounds its corners |
| `boxBackground` | a color (`#color.key`)                          | fills the element's whole box; `background` keeps its meaning (marker, control fills)   |
| `padding`       | a number ≥ 0, in pt                             | moves the content inward on all sides                                                   |
| `arrowStart`    | `true` or `false`                               | an arrowhead at the first point of a line; its size follows the border width            |
| `arrowEnd`      | `true` or `false`                               | an arrowhead at the last point of a line                                                |

- **All lengths are pt**, like `fontSize`.
- **Elements only:** in a rendered value (`${…; style: …}`) the new properties are an error (`elementOnlyStyle`, like `textAlign`) – inline values never make a line taller, and tags keep their fixed look.
- **Properties an element cannot use are ignored silently** (font properties on a shape or an image, padding on a shape, arrowheads on anything but an open line), so a named style can be shared between kinds. Unknown property names and wrong values stay errors.
- **The border is drawn over the element's edge** and never moves the content (like today's control frame), so text stays on the grid lines. Only `padding` moves the content inward; then text may leave the grid lines – the user's choice.
- **Control frames become the default border:** textarea, number and the choice dropdown draw no frame of their own any more; their default style has `borderWidth: 0.5`, `borderRadius: 3` and `borderColor` `border` (today 0.2 mm and 1 mm – visually the same). A style can recolor, thicken or remove it (`borderWidth: 0`). Inline controls in text keep their fixed frame (`sheet-control-frame`). All other elements have no border by default.
- **Images** get a Style tab with the box properties only (spec 4.2 says today that the image has no style).

### Merging maps

- `map + map` merges two maps: the result has the entries of both, the right side wins for a key in both (shallow, by top-level key). Today it is a type error, so nothing changes for existing sheets. `+` with a string still concatenates the rendering.
- This is how a named style is combined with changes: `#style.card + {borderColor: #color.red}`, also in `${…; style: …}` and in option maps.

### Named styles: the Styles tab

- A new resource kind **styles** with its own tab in the Resources dialog, after Colors. A named style has a **key** (an identifier, unique among the styles) and a **style expression** (`ƒx`, a map), like the element's Style field. It is evaluated in the sheet's scope, so it may read variables (`hp < 5 ? {color: #color.red} : {}`) and other named styles.
- **`#style.key`** evaluates to the style's map, so it works wherever a map does: `style: #style.card`, `style: #style.card + {…}`, `${hp; style: #style.danger}`, option maps. Completion offers `#style.` and the keys.
- **Rows:** a small preview sample ("Aa" in a box) drawn with the style in the sheet's colors, the key and the number of uses, which unfolds into the uses tree (spec 6.9.2) – like the colors and icons rows. A style with an error shows its problem in place of its details (`ResourceProblem`).
- **Edit style dialog**, like Edit color: key, the same friendly fields as the element's Style tab (all groups, since a named style may be used by any element), the style expression and a live preview sample. **Save** applies everything as one undo step – a new key rewrites every `#style.key`, like a color rename; **Cancel** changes nothing. **Remove** removes an unused style right away; a used one asks first (uses tree with locate buttons), and its references become unknown-style errors. "Add style" opens the dialog with the first free key (`style`, `style_2`, …).
- **Unknown styles:** referenced keys that match no style are listed at the end in a group "Unknown styles", with add (the row opens Add style with that key) and rename, like unknown colors.
- **Uses and renames:** a `#style.key` in any expression is a use of the style. Variables, colors, icons and styles read by a named style are uses with the place "Style `key`", renamed with their references; locate opens the Edit style dialog with the style expression focused (caret after the place).
- **Copy and paste** carry the named styles referenced by copied elements along (spec 6.9.3), transitively with the colors, icons and styles they reference (`referencesOf`/`renameReferences` of the `ResourceKind`). Variables a style reads are no resources and are not copied.
- **Errors:** an element (or a value) using a named style that has an error gets one error at its `#style.key` reference – "Style `key` has errors" (`styleHasErrors`, like `functionHasErrors` of buttons) – and keeps its defaults; the details show in the Styles tab and in the Edit style dialog. Named styles that reference each other in a cycle are an error of each style in the cycle.

### Element Style tab

- Top: **Named style**, a dropdown of the named styles (with their preview) and "None". It reads and writes the expression shape `#style.key + {…}` (or just `#style.key`); the fields below then show the named style's values as their defaults and write only the changes into the map literal.
- Group **Text:** font size, alignment, bold, italic, color, background (marker) – as today.
- Group **Box:** border width, border style, border color, radius, box background, padding, and for lines the arrowheads.
- Only the fields that apply to the element type are shown (a shape has no Text group and no padding; a checkbox keeps only its colors plus the Box group).
- Below: the **Style expression** (`ƒx`, type `map`). As today, the fields write into the expression while it is a map literal (or `#style.key + {…}`, or empty); a field whose property is set by something else is disabled with the hint "Set by the style expression".
- **Several selected elements:** the context menu of a selection gets **Named style ▸** with the named styles and "None": it sets the Style expression of every selected element to `#style.key` (None: `""`), as one undo step.

### Shape element

A new static element type **shape** (add menus under **Static**), with a **Shape** tab, Style (box properties only) and Layout:

- **`display`** (in `DISPLAYS`, a segmented control with icons like the other displays): **Rectangle** (default), **Ellipse** (fills its cells, a circle in a square area) and **Line**.
- Without a style a shape is drawn 0.5 pt solid in `border`, without fill and (rectangles) without radius. A filled rectangle or ellipse uses `boxBackground`.
- **Adding:** the add menus (toolbar and context menu, under **Static**) list the three displays as entries – Rectangle (8 × 4 cells), Ellipse (4 × 4) and Line (8 × 1) – each adding a shape with that display; the display can be changed afterwards. A new shape is placed on top of its page like every new element.
- **Switching the display** to Line draws the default line of the current box (horizontal, through its middle); switching away from Line drops the points. Undo brings the old line back.
- **Pointer:** in design mode a shape is picked only on its drawn parts – its stroke (with a few px of tolerance) or its fill – so clicks on its empty inside reach the elements below, and fields framed by a rectangle stay selectable. The selection rectangle includes shapes as usual. In fill mode shapes never take the pointer, so controls under a shape stay usable.
- Shapes have Visible when and groups like every element; they have no value and no content.

### Lines

A line is a list of **points** (2 or more); a straight divider is a line with two points.

- **Points** are stored relative to the element's top-left corner in **half cells** (the half grid the text lines follow), e.g. `"points": [[0, 1], [8, 1]]`. The element's box is always the smallest box of whole cells around its points: moving a point outside it grows the box, moving the element moves all points, and resizing it with the handles scales the points (snapped to half cells again).
- A **new line** is a horizontal two-point line through the middle of its cells.
- **Closed** (a switch in the Shape tab, lines only) connects the last point with the first; a closed line is a polygon, filled with `boxBackground`. Arrowheads do not apply to closed lines.
- `borderRadius` rounds the corners between segments; `borderWidth`, `borderStyle` and `borderColor` draw the line; `arrowStart`/`arrowEnd` add arrowheads.
- **Editing points (design mode):** when the line is the only selected element, every point shows a handle and every segment a small "+" handle in its middle. Dragging a point handle moves the point (snapped to half cells, previewed, one undo step when the drag ends); dragging a "+" handle inserts a point there. A point is removed from its context menu (right click or long press: "Remove point") or with Delete/Backspace while its handle is focused; arrow keys move a focused point by half a cell. At least two points remain. Handles keep their size on screen at every zoom (`screen-px`), larger on touch screens.

### Postponed

- **Contrast warnings** (from the Colors tab, spec 6.9.4) when an element's text color and its box background or the paper are too close in light or dark mode – not in this phase, see section 20.

## 20. Contrast warnings

Not scheduled yet. Warn when an element's text color and its box background (or the paper) are too close, in light and dark mode. Open: where the warning shows (a hint in the Style tab, or a problem with a new warning severity).

## 21. Improved markdown

Textareas (and other template fields) get block-level formatting beyond today's markup (spec 3.13, which only styles rendered values inline):

- **Lists:** bullet points and numbered lists, possibly nested.
- **Tables** drawn in the text.
- **Separators:** horizontal lines between parts of the text.

Not settled yet – to be decided in the grill session before the phase starts:

- The syntax: Markdown-like line prefixes (`- `, `1. `, `|`-tables, `---`) versus a template syntax of its own, and how it coexists with `${…}`, `@{…}` and escaping.
- Which fields support it (textareas only, or texts, labels and option labels too) and how a named textarea's value (a string with markup, spec 3.2) carries the new blocks.
- Further block types (headings, quotes, checklists with inline checkboxes, indentation).
- Table details: alignment, header rows, cells with `${…}` and inline controls, borders and colors from the style, and how tables relate to table resources (spec 3.14).
- How lines and tables follow the grid (spec 4.1: line height rounded to half a cell).
- Editor support: the live preview (spec 3.16), the markup toolbar (buttons for lists, tables, separators), list continuation on Enter, Tab to indent.
- Fill mode: whether inline controls inside lists and tables behave as today.
