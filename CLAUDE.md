# Horizon (repo: horizon)

Equity valuation and probabilistic forecasting for US-listed stocks: pull a company's fundamentals live from FMP, estimate intrinsic value (forward DCF) alongside relative, historical and market-expectation methods, simulate a two-year price distribution, and show risk. Built from the Two-Year Forecast tool (repo `montecarlo`, left unchanged) after the owner's Senior Analyst feedback. No database. One fixed login for the whole site (`APP_USER` / `APP_PASSWORD` in the server's `.env`, enforced in `middleware.ts`; never written in source code). Stocks only: no cryptocurrency and no machine learning.

## Stack

Next.js 15 (App Router), TypeScript strict, Tailwind, Inter bundled in `app/fonts`. One page (`app/page.tsx` → `components/horizon-app.tsx`) and one endpoint (`POST /api/pull`). Every calculation runs in the browser from the snapshot the endpoint returns. Production: the `horizon` service in OptionJournal's `infra/docker-compose.yml` (repo `thomaspt74/optionjournal`), behind the shared Traefik proxy at `https://horizon.srv898019.hstgr.cloud`; deploy with `cd /root && docker compose up -d --build horizon`. The `docker-compose.yml` in this repo is for local use only.

## Rules

- Horizon owns its copies of `lib/fair-value`, `lib/fundamentals`, `lib/monte-carlo` and `lib/ingest`. They started as OptionJournal copies; Horizon changed them (DCF cash treatment, cost-of-equity labels) and does not sync with OptionJournal.
- `METHODOLOGY.md` is the technical reference. Any change to a formula, weight or assumption updates it in the same commit.
- Analytical scope is fixed by the owner: ten valuation methods in four categories; composite = category-weighted median (intrinsic 3, peer-relative 2, historical 2; analyst targets, reverse DCF, FCF yield and PEG excluded); forecast = median of the 20,000-path earnings × P/E simulation; risk = 5,000-path historical-volatility model anchored to that median. Do not add methods or features without the owner's approval.
- The FMP key stays on the server. Never send it, or configuration details, to the browser.
- Design: light theme (palette in `app/globals.css`), Inter with tabular numerals, sentence case, few boxes, details in expandable sections, one footer disclaimer.
- Symbol `DEMO` is an invented company and must always be labelled as sample data.
- `npm test` and `npm run typecheck` must pass before a commit.

## Owner's standing rule after every change

After every change, without waiting to be asked:

1. Merge into `main` and push it to GitHub.
2. Give Cursor deploy instructions: pull `main` in `/root/horizon` (name the expected commit), `cd /root && docker compose up -d --build horizon`, check the logs.
3. Give UAT testing steps: numbered, click-by-click steps on the live site with the exact values the owner should see.
4. For any non-trivial new feature, describe the plan and wait for the owner's go-ahead before building.
