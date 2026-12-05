# CLAUDE.md

Dynamic Sheets is a client-only Vue 3 web app for building and filling in dynamic sheets. [docs/spec.md](docs/spec.md) describes what the app does today, [docs/todo.md](docs/todo.md) the planned features – read both before working on a feature.

## Working agreement

- Everything that lands in the repository (code, identifiers, i18n keys, docs) is **American English**.
- Work happens in the phases listed in the roadmap in [README.md](README.md). Finish one phase, then stop and wait for the user to start the next one. When a phase is done, move its section from `docs/todo.md` into `docs/spec.md`, so the spec only describes what exists.
- **Keep the showcase up to date.** `/dynamic-sheets/?showcase` (dev only) loads `src/model/showcase-sheet.ts`: one page per element (plus script, errors and layout) that shows every feature, each example with a small caption above it. Every new feature, option or display is added there in the same phase – the element in all its configurations, the inline variant in a textarea, and its error cases. `showcase-sheet.test.ts` keeps the sheet valid (inside the grid, no unintended overlaps) and fails when an element type or a display is missing.
- **Before starting a phase**, every open point of its todo section must be settled in a grill-me session with the user (one question round after another until nothing is open). Write the answers into `docs/todo.md`. Then review the section once more for information that is still missing before touching code, and settle that too. Only then implement.
- **Never commit.** The user reviews and commits themselves.
- When in doubt about a product decision, ask instead of guessing.
- **No migrations before 1.0.0.** Until the last phase of the roadmap is done, format changes (sheet file, clipboard, stored drafts) need no migration: the format version stays `1` and old data may simply become invalid. Migrations only matter from version 1.0.0 on.

## Code style

- **No comments** in TypeScript or Vue code. Code must explain itself through naming and structure. Comments in SCSS are fine.
- Prefer **native HTML elements and CSS features** over reimplementing them in TypeScript: `<dialog>` (with `closedby`), `popover`, CSS anchor positioning, `@starting-style`, `field-sizing`, `light-dark()`, `color-mix()`, relative color syntax, `:has()`, container queries, CSS grid, native form controls. Only Chromium has to work perfectly; Firefox and Safari may degrade.
- Use the semantically correct element instead of `div` soup (`button`, `menu`, `label`, `fieldset`, `output`, `section`, …).
- **Mobile first**: base styles target phones, larger viewports via `@include respond-to(sm)` etc. (min-width only).
- Keep components small. Anything reusable goes into `src/components/ui` as part of the app's own component library. Only the main editor view may be large.
- **Unify similar concepts.** Before implementing, look for existing logic that does something similar and extend it into one shared system (store action, composable, function, component) instead of adding a parallel variant. Similar things should work the same way and be found in one place – to a healthy degree, without forcing unrelated things into one abstraction.
- Logic lives in **Pinia setup stores** (`src/stores/*-store.ts`, exported as `useXStore`). Components stay thin and mostly bind store state and actions.
- Pure logic without Vue (the script language) lives in `src/script`.
- Types are inferred from **zod** schemas in `src/model` – one source of truth.
- Every user-visible string goes through **vue-i18n** (`src/i18n/locales/en.json`), never hard-coded in templates. Careful: `{`, `}`, `@`, `$` and `|` are message syntax in vue-i18n – template-language examples like `${x}` must not appear literally in messages.
- Icons via `unplugin-icons`: `import IconPlus from "~icons/lucide/plus"` (brand icons from `logos`).

## Styling

- SCSS with scoped styles and BEM class names (`block__element--modifier`).
- All colors, spacing, radii, shadows, font sizes and durations are CSS custom properties from `src/assets/styles/_tokens.scss`. Never hard-code colors.
- The build targets current Chromium, Safari 26 and iOS/iPadOS Safari 26 (`build.cssTarget` in `vite.config.ts`), so Lightning CSS does not downlevel native features like `light-dark()` but keeps the `-webkit-` prefixes Safari still needs (e.g. `-webkit-user-select`, `-webkit-text-size-adjust`). Lightning CSS treats desktop Safari (`safari26`) and iOS Safari (`ios26`) as separate browsers – do not drop either, the minifier would strip their prefixes.
- SCSS is only used for compile-time things: breakpoints (`_variables.scss`), mixins (`_mixins.scss`) and nesting. Both are injected into every SFC automatically.
- Use the shared mixins instead of repeating their declarations: `floating-surface` (anything floating above the page), `popover-surface` (menus/popovers with animation), `control`, `menu-item-button`, `focus-ring($offset)`, `sheet-control-frame` (the thin frame of controls on the sheet) and `sheet-choice-input($ring)` (checkboxes and radio buttons on the sheet).
- Runtime messages (errors that need no answer) are toasts: `useToastStore().showError(message)` or `show({ message, icon, tone })`, rendered by `ToastStack` with the `AppToast` UI component. Do not add inline error paragraphs for them.
- Controls that appear both as sheet elements and inline in textareas share one component: `SheetCheckbox`, `SheetNumberInput` (dropdown or `SheetProgressBar`) and `SheetChoice` (`src/components/ui`); the element and the inline control only set its size. Inline controls mark their root with `data-control`, so a tap on them (or on the label of an inline radio button) never starts the textarea editor.
- **`display`** is how an element or inline control is shown. The allowed values per kind live in one place, `DISPLAYS` in `src/script/displays.ts`; the model schemas, the inline option validation, the completion and the dialog's `DisplayField` all read it. A new display (or a display for another element) is added there, not as a parallel setting.

## Gotchas (learned the hard way)

- **Popovers:** never give a popover a `display` value in its base rule – an author `display` overrides the UA rule that hides closed popovers, leaving an invisible element that swallows clicks. Set `display` only inside `&:popover-open`.
- **Dialog/popover exit transitions:** during the closing transition (`allow-discrete`) only the base rule applies – layout properties like `flex-direction` belong in the base rule, not in `[open]`.
- **No native `<select>`:** its picker lives in the top layer and lags behind scrolling on iOS (see below). Every dropdown – sheet elements, inline controls, dialog fields – uses `ListboxSelect` (a button with `role="combobox"` and a `FloatingListbox`). The open list belongs to its sheet element, which is raised above the others while it is open (`:has([aria-expanded="true"])` in `SheetElement`).
- **Sheet scaling:** pages are scaled with a transform (`scale` on `.sheet-page__paper`, inside `.sheet-page__frame` that has the scaled size) – never with CSS `zoom`: under `zoom`, Safari boosts text and keeps 16 px text from shrinking below its minimum font size. UI inside the page that should keep its size on screen (badges, the selection caption, panels) uses `@include keep-screen-size(origin, x, y)`; lines, handles and hit areas use `screen-px(…)` (both in `_mixins.scss`, inside custom properties write `#{screen-px(…)}`). Top-layer UI (popovers, menus) is not affected by the transform and needs no correction; `FloatingListbox` scales itself back.
- **Inline controls never make a line taller:** they take the font and line height of the running text and sit on its baseline (the text inside them gives the baseline; a control without text, like the checkbox, is aligned with `1cap`). Nothing may add height around that line – no fixed heights, no vertical padding, no borders. That is why the sheet frame (`sheet-control-frame`, width `--sheet-frame-width`) is an inset `box-shadow`, never a border: browsers round thin borders up to whole pixels, so not even a negative margin cancels one out. Inline text in another font (the monospace code in raw text) gets `line-height: 0`: its different line metrics would otherwise shift its line box around the baseline and make the line taller. Sheet lines follow the grid (line height rounded up to half a cell), so even a fraction of a pixel shows a scrollbar.
- **Focus rings:** do not put `overflow` on wrappers of interactive controls – it clips the focus outline. Only the elements with scrollable text have `overflow: auto`.
- **Anchor positioning:** `position-try-fallbacks` with explicit inset values treats an option as fitting even when it is off-screen, and Chrome sticks to the last successful option. For UI that must always be visible, prefer simple fixed positioning.
- **Pointer capture:** touch pointers are implicitly captured by the element they started on. `gotpointercapture`/`lostpointercapture` bubble, so a listener on an ancestor must check `event.target` before treating a lost capture as the end of a drag.
- **Cloning store data:** do not `structuredClone` objects from a store – nested values can be reactive proxies, which cannot be cloned. Elements are plain JSON; use `cloneElement`.
- **Selection UI** (outline, resize handles) is rendered by `SelectionFrame` in its own grid item above all elements, not inside `SheetElement` – otherwise overlapping elements cover it.
- **Top-layer UI lags behind scrolling on iOS:** Safari moves popovers positioned by anchors or by script one frame after native scrolling, so they trail behind the page. UI that belongs to content and stays open while scrolling is positioned inside that content instead: `ElementProblemsPanel` (a grid item above all elements, counter-scaled, marked `data-sheet-overlay` so the design pointer ignores it) and `FloatingListbox` – the completion list and every dropdown list (absolutely positioned in its containing block, which must be positioned and must not clip it; it stays inside the visible area of the scrolling ancestors and flips above its anchor when there is no room below).
- **Popovers in modal dialogs:** everything outside an open modal `<dialog>` is inert, including top-layer popovers. A popover used inside a dialog must be a DOM descendant of the dialog. Do not position it with `position: fixed` anchors inside the dialog either – the dialog's `translate` makes it the containing block.
- **Multiple root nodes:** a component with more than one root loses the parent's scoped styles and attribute fallthrough. Keep reusable pieces single-root and render extras (like a suggestion list) in the parent.
- **`useEventListener` with a reactive target** re-registers synchronously when the target changes. If the event itself ends the target's life (e.g. `blur` finishing the textarea editor), the listener can be removed before it runs. For "focus left" / "pointer pressed" logic listen on `document` and compare `event.target`.
- **Chrome's touch adjustment:** Chrome moves an imprecise finger tap to a nearby element that "responds to taps" (links, form controls, elements with `click`/`mouse*` listeners) – pointer listeners alone do not count. A tap on a custom pointer target next to buttons (the progress bar between its −/+ buttons) lands on a button. Give such a target a `click` listener that does something sensible (`SheetProgressBar` focuses its input).
- **iOS `click` reports `pointerType: "mouse"`** even for finger taps (WebKit bug 282988). Do not branch on the pointer type of a `click`; detect touch taps from `pointerdown`/`pointerup` instead (see `use-design-pointer.ts`).
- **Releasing focus on iOS:** tapping empty space does not move the focus in iOS Safari, so a control keeps its focus ring. `useReleaseFocusOnEmptyTap` (in `App.vue`) blurs the focused element on a touch tap on anything that is not focusable – taps only, never scrolling.
- **Keeping focus on iOS:** `preventDefault()` on `pointerdown` keeps the focus where it is in Chrome, but not in iOS Safari, which moves the focus when the finger lifts. UI that must not take the focus from an editor (e.g. `CompletionList` items) also calls `preventDefault()` on `touchend` (non-passive) and acts on that tap itself, because the `click` is suppressed with it.
- **iOS focuses on label taps:** iOS Safari focuses the control of a tapped label even when `click` and `mousedown` on the label are prevented. Dialog labels therefore still focus their field on iPhone – accepted, do not chase it again.
- **Opening a dialog from `pointerup`:** a `closedby="any"` dialog shown while a `pointerup` is still being dispatched is light-dismissed right away (the press started outside it). Open it in a later task (`setTimeout`), as the touch double tap in `use-design-pointer.ts` does. The tap's compatibility `click` (and Chrome's `dblclick`) is dispatched even later and lands in the freshly opened dialog – suppress it with `preventDefault()` on the tap's `touchend` (non-passive listener).
- **Safari and `flex: 1`:** in a column flex container without a definite height (e.g. a dialog with only `max-height`), `flex: 1` (0% basis) collapses the item to zero height in Safari. Use `flex: 1 1 auto` plus `min-height: 0` for a scrolling body.
- **Undo steps:** the sheet store only mutates; it knows nothing about the history. Every user action is a store action that ends with `history.commit()`, which records everything changed since the last commit as one step: the design actions in `design-store` (gesture end, move, delete, duplicate, paste, order), the fill actions in `editor-store` (`setValue`, `replaceInValue`, `renameSheet`, `finishEditing`) and `dialogs.close()`. Components never write to the sheet store directly outside dialogs – they call these actions. A dialog session is never committed in between, so it becomes one step (the one exception: a confirmed rename in the Variables tab of the Resources dialog is a step of its own, `variable-rename-store`), and discarding it restores the committed snapshot (`history.revert()`) – the dialog keeps no snapshot of its own. Actions that open a dialog right away (adding an element or a label, via `useAddElement`) do not commit; the dialog does. `commit(mergeKey)` joins the previous step when it has the same key and came less than 2 s ago (moves of the same selection, resizes of the same element) – only pass a key for repeatable design gestures on one target. Values never merge: every click on a checkbox, option or stepper is a decision of its own and gets its own step. Autosave and the draft are driven by the committed snapshot (`history.committed`), never by watching the sheet: nothing of an open dialog is ever saved. A forgotten commit therefore means the change is neither an undo step nor saved until the next commit (undo commits first). Fields outside dialogs that write to the sheet apply on `change` (see `useDraft` for the sheet name), never on `input`. The one exception is a value that must follow the pointer (dragging a progress bar): `previewValue`/`previewInValue` write it without a commit, the final `setValue`/`replaceInValue` commits the whole drag as one step, and `discardPreview()` (`history.revert()`) drops a cancelled one.
- **Zoom:** there is exactly one zoom (the sheet zoom). Browser pinch/double-tap zoom is disabled via `touch-action: pan-x pan-y`, and `maximum-scale=1` in the viewport meta stops iOS from zooming into focused fields with text smaller than 16 px (it could not be zoomed out again); Ctrl+wheel, pinch and Ctrl +/-/0 are handled in `use-zoom-gestures.ts`. `editor.zoom` is the displayed zoom relative to the base size (100 % = page fitted to narrow viewports); CSS uses `editor.renderedZoom` (`--sheet-zoom`).

## Dependencies

Installed libraries are listed in the spec (section 9.3). Do not add new dependencies without asking the user first and explaining why.

## Testing

Vitest, colocated as `*.test.ts`. Focus on `src/script`, `src/model` (migrations, validation) and store logic. No component or E2E tests for now. Tests run in Node without IndexedDB or the File System Access API: store tests mock the modules in `src/persistence` (see `persistence-store.test.ts`).

## Commands

```sh
pnpm dev          # dev server; /dynamic-sheets/?demo loads a demo sheet, ?showcase the feature showcase (dev only)
pnpm dev:phone    # HTTPS dev server in the local network (self-signed, secure context for randomUUID/clipboard), prints a QR code for the phone
pnpm test         # run tests once
pnpm test:watch   # tests in watch mode
pnpm type-check   # vue-tsc
pnpm lint         # oxlint + eslint (with --fix)
pnpm format       # prettier
pnpm build        # type-check + production build
```

Before finishing a phase, update the showcase, then run `pnpm format`, `pnpm lint`, `pnpm type-check`, `pnpm test` and `pnpm build-only`.
