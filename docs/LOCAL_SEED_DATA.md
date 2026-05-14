# Local Seed Data

The project has two seed levels:

- `npm run seed`: loads the baseline SQL seed from `migrations/002_seed_data.sql`.
- `npm run seed:demo`: adds a larger repeatable demo dataset for local UI testing.

## Recommended Local Setup

```powershell
npm run migrate
npm run seed
npm run seed:demo
```

The demo seed creates sample factory assets and warehouse consumables. It uses stable asset tags and ignores existing tags, so it is safe to rerun when refreshing a local database.

## When To Use Demo Seed

Use `seed:demo` for:

- frontend smoke testing with realistic tables,
- inventory and stock workflow demos,
- QR, reporting, and maintenance UI checks.

Do not run demo seed against production.
