# Accountant Genie Payroll

The Payroll app for Accountant Genie. It is a separate Next.js project that plugs into Accountant Genie the way Xero's apps plug into Xero. The roadmap is in [docs/PLAN.md](docs/PLAN.md).

## Structure

- `server/`: backend.
  - `payroll/`: the pure pay rules engine. The award, allowances and bonuses are tested in `tests/`.
  - `store/`: businesses (from Accountant Genie) and their pay run documents in Neon.
  - `auth/`: sign-in with Accountant Genie (OpenID Connect), sessions, who may open which business.
  - `db/`: the schema.
- `src/`: frontend. Next.js routes are in `src/app/`; screens are in `src/components/`.
- `reference/`: the prototype artifact this app copies (`artifact-latest.html`) and the sync log.
- `tests/`: `node --test` suites with hand-worked pay figures.

## Run it

```bash
npm install
npm run dev        # http://localhost:3001 (Accountant Genie uses 3000)
```

`npm run dev` first creates `.env` from `.env.example` and sets up the database tables.

People sign in with their Accountant Genie account, so Accountant Genie must be running too (locally on port 3000), with Payroll registered there:
`npm run oauth:client -- payroll …` in the Accountant Genie repo prints the secret for `AG_CLIENT_SECRET` here.
A firm opens Payroll when its plan includes it, or after `npm run app:grant` in Accountant Genie.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Setup, then the dev server on port 3001 |
| `npm run typecheck` | TypeScript, no output files |
| `npm test` | Pay rule tests |
| `npm run build` / `npm start` | Production build and server |
| `npm run db:migrate` | Apply `server/db/schema.sql` |
