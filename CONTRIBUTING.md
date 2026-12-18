# Contributing to AETHERGRID

Thank you for helping strengthen **AETHERGRID** — an open environmental intelligence observatory built around transparent data lineage, scientific honesty, and explainable risk synthesis.

## Core Engineering & Scientific Principles

1. **Zero Fabrication Policy**: Never fill absent upstream observations with synthetic sine waves, zeros, or fallback guesses. Preserve missing sensor metrics strictly as `null` (`—` in the UI).
2. **Explicit Data Tier Labeling**: Clearly separate live/recent surface analyses, Numerical Weather Prediction (NWP) forecasts, ERA5 reanalysis, NASA POWER satellite radiative estimates, statistical ML outputs, and hypothetical what-if simulations.
3. **Honest Methodology Framing**: Any composite metric (including Explainable Risk and the proposed **EDRG Framework**) must declare its weights, limitations, and experimental status transparently.
4. **Server-Side Secrets Only**: Never expose `GEMINI_API_KEY` or private signing keys to browser client bundles. Keep all AI model calls routed through `/api/*`.

## Local Development Setup

```bash
npm install
cp .env.example .env
# Populate GEMINI_API_KEY in .env for server-side Copilot & Studios (optional for core telemetry)
npm run dev
```

The Express + Vite dev server starts on `http://localhost:3000`.

## Required Pre-PR Verification Checks

Run all checks locally before opening a pull request:

```bash
npm run lint        # TypeScript strict type-check (tsc --noEmit)
npm test            # Pure analytics, EDRG, providers, context graph & server unit tests (node:test)
npm run lint:rules  # Firebase Security Rules ESLint audit
npm run build       # Production Vite bundle verification
```

If you modify Sentinel game mechanics, also run:

```bash
npx tsx --test src/game/*.test.ts
```

## Pull Request Guidelines

- Keep PRs focused on a single feature, module, or defect fix.
- Add or update unit tests in `src/lib/*.test.ts` or `server/*.test.ts` for any analytical or API change.
- Update `docs/` and `CHANGELOG.md` when introducing new endpoints, scoring rubrics, or breaking schema changes.
