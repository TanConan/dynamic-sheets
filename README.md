# Dynamic Sheets

Build and fill in dynamic sheets – fixed-size pages with freely placed inputs that react to each other through a small template language. Runs entirely in the browser; sheets are stored as `.sheet.json` in the browser, on disk or in Google Drive.

See [docs/spec.md](docs/spec.md) for the full specification.

## Development

Requires Node 24 and pnpm.

```sh
pnpm install
pnpm dev
```

| Command | Purpose |
|---|---|
| `pnpm dev` | Dev server with hot reload |
| `pnpm test` | Run unit tests |
| `pnpm test:watch` | Unit tests in watch mode |
| `pnpm type-check` | Type-check with `vue-tsc` |
| `pnpm lint` | Lint with oxlint and ESLint |
| `pnpm format` | Format with Prettier |
| `pnpm build` | Type-check and production build |

Pushes to `main` are tested, built and deployed to GitHub Pages.
