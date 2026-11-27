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
- The build targets current Chromium (`build.cssTarget` in `vite.config.ts`) so Lightning CSS does not downlevel native features like `light-dark()`. Keep it that way.
- SCSS is only used for compile-time things: breakpoints (`_variables.scss`), mixins (`_mixins.scss`) and nesting. Both are injected into every SFC automatically.

## Dependencies

Installed libraries are listed in the spec (section 10.3). Do not add new dependencies without asking the user first and explaining why.

## Testing

Vitest, colocated as `*.test.ts`. Focus on `src/script`, `src/model` (migrations, validation) and store logic. No component or E2E tests for now.

## Commands

```sh
pnpm dev          # dev server
pnpm test         # run tests once
pnpm test:watch   # tests in watch mode
pnpm type-check   # vue-tsc
pnpm lint         # oxlint + eslint (with --fix)
pnpm format       # prettier
pnpm build        # type-check + production build
```

Before finishing a phase, run `pnpm format`, `pnpm lint`, `pnpm type-check`, `pnpm test` and `pnpm build-only`.
