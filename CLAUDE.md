# CLAUDE.md

Dynamic Sheets is a client-only Vue 3 web app for building and filling in dynamic sheets. The full product and technical specification lives in [docs/spec.md](docs/spec.md) – read it before working on a feature.

## Working agreement

- The user communicates in German; everything that lands in the repository (code, identifiers, i18n keys, docs) is **American English**.
- Work happens in the phases listed in the spec roadmap. Finish one phase, then stop and wait for the user to start the next one.
- **Never commit.** The user reviews and commits themselves.
- When in doubt about a product decision, ask instead of guessing.

## Code style

- **No comments** in TypeScript or Vue code. Code must explain itself through naming and structure. Comments in SCSS are fine.
- Prefer **native HTML elements and CSS features** over reimplementing them in TypeScript: `<dialog>` (with `closedby`), `popover`, CSS anchor positioning, `@starting-style`, `field-sizing`, `light-dark()`, `color-mix()`, relative color syntax, `:has()`, container queries, CSS grid, native form controls. Only Chromium has to work perfectly; Firefox and Safari may degrade.
- Use the semantically correct element instead of `div` soup (`button`, `menu`, `label`, `fieldset`, `output`, `section`, …).
- **Mobile first**: base styles target phones, larger viewports via `@include respond-to(sm)` etc. (min-width only).
- Keep components small. Anything reusable goes into `src/components/ui` as part of the app's own component library. Only the main editor view may be large.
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

## Gotchas (learned the hard way)

- **Popovers:** never give a popover a `display` value in its base rule – an author `display` overrides the UA rule that hides closed popovers, leaving an invisible element that swallows clicks. Set `display` only inside `&:popover-open`.
- **Dialog/popover exit transitions:** during the closing transition (`allow-discrete`) only the base rule applies – layout properties like `flex-direction` belong in the base rule, not in `[open]`.
- **Customizable select:** `<button><selectedcontent>` inside `<select>` must live in its own component (`SelectButton.vue`), because Vue's template nesting check does not know the new content model. `selectedcontent` is registered as custom element in `vite.config.ts`.
- **CSS `zoom` on the sheet:** UI that is rendered inside the zoomed sheet but should keep its normal size (popovers, badges) uses `zoom: calc(1 / var(--sheet-zoom, 1))`.
- **Focus rings:** do not put `overflow` on wrappers of interactive controls – it clips the focus outline. Only the elements with scrollable text have `overflow: auto`.
- **Anchor positioning:** `position-try-fallbacks` with explicit inset values treats an option as fitting even when it is off-screen, and Chrome sticks to the last successful option. For UI that must always be visible, prefer simple fixed positioning.
- **Pointer capture:** touch pointers are implicitly captured by the element they started on. `gotpointercapture`/`lostpointercapture` bubble, so a listener on an ancestor must check `event.target` before treating a lost capture as the end of a drag.
- **Cloning store data:** do not `structuredClone` objects from a store – nested values can be reactive proxies, which cannot be cloned. Elements are plain JSON; use `cloneElement`.
- **Selection UI** (outline, resize handles) is rendered by `SelectionFrame` in its own grid item above all elements, not inside `SheetElement` – otherwise overlapping elements cover it.
- **Popovers in modal dialogs:** everything outside an open modal `<dialog>` is inert, including top-layer popovers. A popover used inside a dialog (e.g. `CompletionList`) must be a DOM descendant of the dialog. Do not position it with `position: fixed` anchors inside the dialog either – the dialog's `translate` makes it the containing block.
- **Multiple root nodes:** a component with more than one root loses the parent's scoped styles and attribute fallthrough. Keep reusable pieces single-root and render extras (like a suggestion list) in the parent.
- **`useEventListener` with a reactive target** re-registers synchronously when the target changes. If the event itself ends the target's life (e.g. `blur` finishing the textarea editor), the listener can be removed before it runs. For "focus left" / "pointer pressed" logic listen on `document` and compare `event.target`.
- **iOS `click` reports `pointerType: "mouse"`** even for finger taps (WebKit bug 282988). Do not branch on the pointer type of a `click`; detect touch taps from `pointerdown`/`pointerup` instead (see `use-design-pointer.ts`).
- **Opening a dialog from `pointerup`:** a `closedby="any"` dialog shown while a `pointerup` is still being dispatched is light-dismissed right away (the press started outside it). Open it in a later task (`setTimeout`), as the touch double tap in `use-design-pointer.ts` does. The tap's compatibility `click` (and Chrome's `dblclick`) is dispatched even later and lands in the freshly opened dialog – suppress it with `preventDefault()` on the tap's `touchend` (non-passive listener).
- **Safari minimum font size:** Safari never shrinks text below ~9 px when an element *declares* the same font size as its parent (e.g. `12pt` = 16 px inside a 16 px parent) – the sheet zoom then leaves that text large. `.sheet-page__grid` therefore uses `calc(1rem + 0.01px)`, a size no element can declare. Do not give sheet elements' parents a plain font size.
- **iPad text boosting:** Safari on iPad uses the desktop mode by default, which boosts small text and cancels out the sheet zoom (text keeps its size at every zoom level). `.sheet-view__pages` sets `text-size-adjust: none` (plus `-webkit-` prefix); keep it on every container scaled with CSS `zoom`. It only works since WebKit's May 2026 fix (bug 293617) – older versions ignore `zoom` for font sizes with `none`.
- **Safari and `flex: 1`:** in a column flex container without a definite height (e.g. a dialog with only `max-height`), `flex: 1` (0% basis) collapses the item to zero height in Safari. Use `flex: 1 1 auto` plus `min-height: 0` for a scrolling body.
- **Zoom:** there is exactly one zoom (the sheet zoom). Browser pinch/double-tap zoom is disabled via `touch-action: pan-x pan-y`, and `maximum-scale=1` in the viewport meta stops iOS from zooming into focused fields with text smaller than 16 px (it could not be zoomed out again); Ctrl+wheel, pinch and Ctrl +/-/0 are handled in `use-zoom-gestures.ts`. `editor.zoom` is the displayed zoom relative to the base size (100 % = page fitted to narrow viewports); CSS uses `editor.renderedZoom` (`--sheet-zoom`).

## Dependencies

Installed libraries are listed in the spec (section 10.3). Do not add new dependencies without asking the user first and explaining why.

## Testing

Vitest, colocated as `*.test.ts`. Focus on `src/script`, `src/model` (migrations, validation) and store logic. No component or E2E tests for now.

## Commands

```sh
pnpm dev          # dev server; /dynamic-sheets/?demo loads a demo sheet (dev only)
pnpm dev:phone    # HTTPS dev server in the local network (self-signed, secure context for randomUUID/clipboard), prints a QR code for the phone
pnpm test         # run tests once
pnpm test:watch   # tests in watch mode
pnpm type-check   # vue-tsc
pnpm lint         # oxlint + eslint (with --fix)
pnpm format       # prettier
pnpm build        # type-check + production build
```

Before finishing a phase, run `pnpm format`, `pnpm lint`, `pnpm type-check`, `pnpm test` and `pnpm build-only`.
