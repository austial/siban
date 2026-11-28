# city3d monorepo

3D building sites on a real city map. The engine lives in packages; each building site is an app.

| Path | What it is |
| --- | --- |
| `apps/siban` | The Siban, GIFT City website (see its README) |
| `packages/city3d` | `@austial/city3d`: the plain Three.js engine (city map, building explorer, dollhouse, tour, zoom, flights, labels) |
| `packages/city3d-react` | `@austial/city3d-react`: the React panels and controls every building shares |
| `tools/scripts` | Python data tools: OpenStreetMap city builder and brochure plan tracer (`--app <dir>`) |
| `tools/parity` | Headless checks: screenshot parity against a baseline, verify-3d per shot, full-tour flight safety |

```bash
pnpm install
pnpm dev            # Siban on http://localhost:5178
pnpm build          # every package and app
pnpm test           # unit tests
pnpm typecheck
```

Nothing is published: apps use the packages through workspace links. Changesets tracks package versions and changelogs (`pnpm changeset`).
