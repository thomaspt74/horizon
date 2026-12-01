# Horizon: methodology

This document explains what the code actually does, step by step, with the formulas and the source files. Worked examples use the built-in sample company (symbol `DEMO`, "Demo Semiconductor Corp", invented data frozen at 2026-11-30, price $99.98), so every number here can be checked on screen with **Try a demo**.

Horizon is a fundamentals-driven extension of a historical-price Monte Carlo (the Junior Analyst project used geometric Brownian motion with 5,000 paths over one year). It adds company financials, ten valuation methods, an earnings × P/E simulation and an interactive interface. It does **not** use machine learning, does not cover cryptocurrency, and its probabilities are shares of simulated outcomes, not calibrated predictions.

Pipeline: **financial data → fundamental analysis → valuation models → earnings and multiple simulation → two-year price distribution → risk analysis.**

---

## 1. Data

**Provider:** Financial Modeling Prep (FMP), one retrieval per analyzed ticker (`POST /api/pull`, `app/api/pull/route.ts` → `lib/pull.ts`). The API key stays on the server. About 20 provider calls per ticker. Nothing is stored; switching tabs or editing assumptions makes no new request.

| Data | Use |
|---|---|
| Quarterly income statement, cash-flow statement, balance sheet (24 quarters) | Fundamentals, DCF, multiples, historical P/E |
| Company profile (name, exchange, sector, industry, market cap, beta) | Header, sector rules, cost of equity |
| Analyst estimates (EPS per fiscal year, growth), price targets, earnings history | Forecast inputs, PEG, analyst benchmark, adjusted EPS |
| Five years of daily closes, stock splits | Price chart (split-adjusted), historical P/E, volatility |
| Industry peer list and each peer's trailing ratios | Peer methods |
| 10-year Treasury yield | Risk-free rate (fallback 4.25 % if the feed fails) |

**Preparation** (`lib/snapshot.ts`): statements are converted to US dollars for foreign reporters (one exchange rate, today's), prices before a split are restated to today's share basis (`lib/fundamentals/split-adjust.ts`), and the analyst-adjusted trailing EPS is reconciled with reported EPS (section 6.2). Missing values stay missing ("—"); they are never replaced by zero.

Market data may be delayed (end-of-day closes); Horizon never calls it real-time.

---

## 2. Fundamentals tab

`lib/analyze.ts` → `keyMetrics()`; screen `components/fundamentals-tab.tsx`.

TTM (trailing twelve months) = the four latest quarters added together; year-over-year (YoY) growth compares it with the four quarters before:

- **Revenue, diluted EPS, free cash flow (TTM)**, each with YoY = TTM ÷ prior TTM − 1 (not shown when the prior figure is zero or negative).
- **Trailing P/E** = market cap ÷ TTM net income (not meaningful when earnings ≤ 0).
- **Net debt** = total debt − cash, latest quarter; shown as **net cash** when negative.
- Quarterly charts show each quarter's revenue and EPS with the change versus the **same quarter a year earlier** (avoids seasonality).

Sample: market cap $35.0B, trailing P/E 21.8×, revenue $8.4B (+22.3 %), EPS $4.59 (+27.5 %), free cash flow $1.5B (+27.6 %), net cash $1.5B.

---

## 3. Valuation tab: ten methods in four categories

Screen `components/valuation-tab.tsx`; grouping and composite `lib/composite.ts`; methods `lib/fair-value/methods/*`; sector rules `lib/fundamentals/sector.ts`.

| Category | Methods | Where shown |
|---|---|---|
| Intrinsic valuation | Forward DCF, FCF yield | DCF: headline and chart. FCF yield: additional methods |
| Relative valuation | Peer P/E, peer EV/EBITDA, peer P/S, peer P/B, PEG | P/E and EV/EBITDA: chart. P/S, P/B, PEG: additional methods (P/B moves to the chart when it applies) |
| Historical valuation | Historical P/E | Chart |
| Market expectations | Reverse DCF, analyst price targets | Market expectations section |

Every method returns a **low / base / high** value per share, or no value with a reason.

**Sector eligibility (unchanged):** banks and insurers do not use DCF, reverse DCF, FCF yield, EV/EBITDA or P/S (cash flow, EBITDA and sales do not measure their earnings power) but do use P/B. REITs do not use P/E-based methods or P/B. P/B is used only for financials and utilities, and when it applies it is promoted to the comparison chart.

**Peer requirement (unchanged):** at least **3** peers with a valid value for that multiple, after extreme multiples are dropped; otherwise "Insufficient comparable company data".

### 3.1 Forward DCF (headline intrinsic value)

`lib/fair-value/methods/dcf.ts` → `dcfForward()`, `dcfValuation()`, `discountRate()`, `fcfAfterSbc()`, `buildGrowthSample()`.

**Cash flow definition.** Starting free cash flow FCF₀ = TTM (operating cash flow − capital expenditure) − TTM stock-based compensation. Operating cash flow is after interest paid and includes interest received (US GAAP), so this is a **simplified equity-oriented free cash flow proxy**. It is *not* textbook FCFE, because net borrowing (new debt − repayments) is not added, and it is not FCFF (unlevered).

**Discount rate: cost of equity (CAPM), not WACC.**

  cost of equity = max(rf + β × 5 %, 8 %, terminal growth + 3 points), with β floored at 0.6 (1.0 if missing)

The 5 % equity risk premium and the 8 % floor are modelling assumptions. Using the cost of equity matches the equity-oriented cash flow.

**Growth.** A sample of growth rates = each recent year-over-year revenue growth reading + analyst EPS growth, revenue growth and long-term growth, each limited to −15 % … +30 %. Low / base / high cases use its 25th / 50th / 75th percentile. Revenue and EPS growth stand in for free-cash-flow growth (an assumption).

**Projection.** 10 years: the early rate g for years 1–3, then a straight-line fade to terminal growth 2.5 % by year 10.

  PV of cash flows = Σₙ₌₁¹⁰ FCFₙ ÷ (1 + k)ⁿ, FCFₙ = FCFₙ₋₁ × (1 + gₙ)
  Terminal value = FCF₁₀ × (1 + 2.5 %) ÷ (k − 2.5 %), capped at 25 × FCF₁₀
  Value per share = (PV of cash flows + TV ÷ (1 + k)¹⁰) ÷ diluted shares

Terminal growth must sit at least 3 points under k, otherwise no value is produced (with that reason). If FCF₀ ≤ 0 or shares are missing, the DCF is unavailable and the screen says intrinsic value could not be calculated.

**Cases.** Low = 25th-percentile growth and k + 1.5 points. Base = median growth and k. High = 75th-percentile growth and k − 1 point.

**Cash and debt (Horizon correction).** Neither is applied. Debt is already paid for through the interest inside operating cash flow. The interest earned on cash is also inside operating cash flow, so adding the cash balance on top would count part of its value twice. *Before Horizon, the full cash balance was added; it was removed (owner decision C), which lowers DCF values most for cash-rich companies.* Balance-sheet cash and net debt are still shown for reference.

**Shares and stock pay.** Stock-based pay is subtracted from cash flow *and* diluted shares are used, which counts part of the dilution twice. The effect is small and conservative; it is disclosed on screen.

Sample: FCF₀ = $1.48B reported − $0.15B stock pay = $1.33B; rf 4.25 %, β 1.25 → k = 4.25 % + 1.25 × 5 % = **10.5 %** (low case 12.0 %, high case 9.5 %); growth 19.1 % / 21.8 % / 24.0 %; shares 350M → **$86.90 / $119.41 / $153.25**. Upside to estimated value = 119.41 ÷ 99.98 − 1 = **+19.4 %**.

### 3.2 Reverse DCF (market expectations)

`dcfReverse()`, `solveImpliedGrowth()`. Solves by bisection for the **early growth rate g** (years 1–3, then the same fade) at which the forward DCF value per share equals today's price, holding everything else as in the forward DCF (same FCF₀, cost of equity, terminal growth, 25× cap, shares, no cash or debt adjustment). The search range is −20 % … +50 % a year; outside it, or with FCF₀ ≤ 0, no meaningful rate exists and none is shown. It is not a valuation and is not in the composite.

Sample: the price of $99.98 implies **17.9 %** a year, against a 19.1 %–24.0 % middle range of the company's own growth sample.

### 3.3 Peer P/E

`lib/fair-value/methods/multiples.ts` → `peVsPeers()`. Peers' **trailing** P/E (25th / 50th / 75th percentile; with enough peers, multiples outside the 10th–90th percentile are dropped as extremes) × the company's **trailing** twelve-month diluted EPS (trailing with trailing, so the earnings measure matches the multiple). Needs ≥ 3 peers and positive EPS.
Sample: 20.2× / 22.7× / 26.7× × $4.59 → **$92.60 / $104.19 / $122.32**.

### 3.4 Peer EV/EBITDA, P/S, P/B

Same engine. EV/EBITDA: peers' multiple × the company's TTM EBITDA = enterprise value, minus net debt (enterprise → equity), ÷ shares; sample **$107.02** base. P/S: peers' price-to-sales × sales per share; sample **$138.75**. P/B: peers' price-to-book × book value per share (financials and utilities only).

### 3.5 PEG (supplementary)

`peg.ts`. Fair P/E = expected EPS growth rate (PEG = 1; growth capped at 30; not used below 8 % growth), × forward EPS; low and high = 0.8× and 1.5× that value. Sample: growth 18 % → fair P/E 18 × $5.65 = **$101.70**. A rule of thumb; excluded from the composite.

### 3.6 FCF yield (supplementary)

`fcf-yield.ts`. Free cash flow (after stock pay) ÷ required yield (rf + 3 / 5 / 7 points), as a zero-growth perpetuity, ÷ shares. No cash added (same reason as the DCF). Sample **$41.06**: understates any growing company; excluded from the composite.

### 3.7 Historical P/E

`historical-pe-band.ts`. For each trading day in up to 5 years, P/E = that day's close ÷ the trailing EPS **published by that date** (45-day lag after a quarter, 75 days after a fiscal year end), so no earnings the market had not yet seen are used. P/E above 100× (depressed earnings) is dropped. The 25th / 50th / 75th percentile of that history × current TTM EPS gives low / base / high. Assumes the company's past multiples remain relevant; unavailable without enough history or with EPS ≤ 0.
Sample (3.1 years of history): 24.2× / 26.2× / 30.9× × $4.59 → **$111.01 / $120.37 / $141.93**.

### 3.8 Analyst price targets

`analyst-range.ts`, shown in Market expectations: consensus (mean), low and high 12-month targets and the analyst count (at least 3 analysts needed). A future price expectation, not a value today, so it is **excluded** from the intrinsic value and the composite. Sample: **$118.00** (low $85, high $150, 24 analysts).

---

## 4. Composite valuation (optional, collapsed by default)

`lib/composite.ts` → `computeComposite()`, `weightedEstimate()`; weighted median in `lib/fair-value/aggregate.ts` → `weightedMedian()`.

Combines intrinsic and market-relative methods, so it is **not** labelled intrinsic value; the forward DCF stays the headline.

1. **Peer-relative category estimate** = weighted median of the available peer methods (P/E, EV/EBITDA, P/S, P/B) using each method's heuristic weight by data quality: high 3, medium 2, low 1 (peer methods: ≥ 8 usable peers → high, ≥ 5 → medium, fewer → low; FMP returns at most 8 peers).
2. **Composite** = weighted median of the category estimates with fixed weights: **intrinsic (forward DCF) 3, peer-relative 2, historical (historical P/E) 2.** The peer methods count once, as a category, however many there are.
3. Low, base and high are each computed the same way from the methods' lows, bases and highs, then ordered low ≤ base ≤ high.
4. A category with no value is left out, never counted as zero. **At least two categories** are required; otherwise only the individual estimates are shown.

**Excluded:** analyst targets (different horizon), reverse DCF (same model as the forward DCF), FCF yield and PEG (supplementary: restrictive assumptions).

**Weighted median and ties.** Sort the values ascending, add the weights from the lowest up; the value where the running total first **exceeds** half of the total weight is the median. If the running total lands **exactly** on half, the result is the average of that value and the next one.

The weights are heuristic methodological preferences, not empirically optimized or statistically validated confidence levels. The low–high span is not a confidence interval.

Sample: peer-relative = weighted median of P/E $104.19 (2), EV/EBITDA $107.02 (2), P/S $138.75 (2) → total 6, half 3: running 2, then 4 > 3 → **$107.02**. Categories: $107.02 (2), $119.41 (3), $120.37 (2) → total 7, half 3.5: running 2, then 5 > 3.5 → **composite $119.41** (+19.4 %), low $95.09, high $141.93.

---

## 5. Forecast tab: fundamentals-driven Monte Carlo (Model A)

`lib/fundamentals/outlook.ts` → `computeTwoYearOutlook()`; simulation `lib/fundamentals/outlook-simulation.ts` → `simulateOutlook()`; assembly `lib/analyze.ts` → `defaultInputs()`, `runForecast()`, `validateInputs()`; screen `components/forecast-tab.tsx`.

**Core relationship:** price in two years = EPS in two years × the P/E the market pays then.

### 5.1 Inputs (editable under "Model assumptions")

| Input | Source |
|---|---|
| Expected EPS in one year, in two years | Analyst consensus, read off the fiscal-year estimates at exactly 1 and 2 years from today (fallback: next-year EPS grown at the consensus growth rate) |
| Historical P/E range | 25th / 50th / 75th percentile of the company's own P/E history (section 3.7) |
| Advanced: peer P/E range | Peers' P/E percentiles (used when there is no usable history) |
| Advanced: three-month average price | Average of the last 63 closes; today's P/E is measured on it |

An edited value is labelled "Your assumption". EPS must be positive (no earnings-based forecast is fabricated for loss-making companies), and P/E ranges must be positive with low ≤ typical ≤ high; otherwise the forecast is not run and the reason is shown. **Reset assumptions** restores the retrieved values. The forecast runs automatically after retrieval.

### 5.2 Adjusted versus reported EPS

Analyst estimates use "adjusted" EPS, while the P/E multiples use reported (GAAP) EPS. When adjusted TTM EPS exceeds reported TTM EPS, estimates are scaled down by reported ÷ adjusted (never scaled up; the ratio is limited to 0.5–1.0). Sample: reported $4.59 ÷ adjusted $4.70 = 0.98, so year-one EPS $5.57 → **$5.44**. For foreign US listings the adjusted figure is checked for currency against the reported EPS. Limitation: a single ratio is an approximation of the difference between the two earnings bases.

### 5.3 The median terminal P/E

Today's P/E = three-month average price ÷ trailing EPS (or ÷ forward EPS when the trailing P/E is distorted, i.e. more than 2× the forward P/E or EPS ≤ 0), **kept between the 25th and 75th percentile** of the company's own P/E history. Without own history: the peer median; without peers: today's P/E within 8–40×; otherwise a default 20×. The own history is discarded as distorted if its median exceeds 150× or 3× the peer median.
Sample: 24.2× (today's P/E sits at the bottom of the 24.2×–30.9× band).

### 5.4 Uncertainty and probability distributions

For each of **20,000** outcomes (fixed seed 20261007, so the same inputs give the same results):

  EPS₁ = consensus EPS₁ × e^ε, ε ~ Normal(0, 10 %) (estimate error: a model assumption)
  g = consensus growth + σ_g × z_g, limited to −20 % … +80 %
  EPS₂ = EPS₁ × (1 + g)
  P/E₂ = median P/E × e^(σ_m × z_m), limited to 5× … 150×
  corr(z_g, z_m) = 0.3 (faster growth tends to earn a higher multiple: a model assumption)
  price = EPS₂ × P/E₂

- **Normal / lognormal choice:** EPS error and the P/E shock are lognormal (multiplicative, never negative); growth is normal around consensus (additive).
- **σ_m (P/E uncertainty, derived from historical data):** set so the 25th–75th percentile of P/E₂ spans the historical P/E range, kept within 8 %–40 %. Sample ±18.2 %.
- **σ_g (earnings growth uncertainty, a model assumption):** set so the 10th–90th percentile of growth lies ± the largest of half the expected growth rate, 5 points, or the standard deviation of recent YoY revenue growth (capped at 20 points). Revenue variability is a **proxy**, not measured EPS volatility. Sample ±7.2 points.

### 5.5 Results

- **Median two-year price forecast** = 50th percentile of the 20,000 prices. Sample **$155.60**.
- **Implied two-year price return** = median ÷ price − 1 = **+55.6 %**. **Annualized** = (median ÷ price)^(1/2) − 1 = **+24.8 %**. Price returns only; dividends are not included.
- **Bear / Base / Bull** = 10th / 50th / 90th percentile of the same distribution: **$115.87 / $155.60 / $209.23** (+7.7 % / +24.8 % / +44.7 % a year). Percentiles, not worst or best cases.
- **Interpretation line:** 80 % of simulated terminal prices fall between the 10th and 90th percentile. A model-implied range, not a statistically validated confidence interval.
- **Probabilities:** ending below today's price = share of prices < current (**3 %**); at least 10 % a year = share of prices ≥ current × 1.1² (**86 %**).
- **Histogram:** price bins between the 1st and 99th percentile (the 2 % in the tails are not drawn), frequency on the vertical axis, bins below today's price shaded red.

### 5.6 Scenario analysis

Each row shows an **illustrative combination** near its percentile: the median growth and median P/E of the 2 % of outcomes closest to that percentile price, with EPS = price ÷ P/E so the row multiplies out exactly. Growth is **year-one to year-two** EPS growth (one year, not annualized). It does not multiply separate EPS and P/E percentiles together.
Sample: Bear +14.6 %, $5.89 × 19.7× = $115.87; Base +18.1 %, $6.41 × 24.3× = $155.60; Bull +23.2 %, $7.07 × 29.6× = $209.23.

**P/E sensitivity:** price = EPS × P/E, so at the base-case EPS of $6.41, one more turn of terminal P/E adds about **$6.41** to the implied price.

**Removed in Horizon:** the weighted target (bear + 4 × base + bull) ÷ 6, its ± (bull − bear) ÷ 6 range, the volatility-based buying price, the separate "range" simulation, the "all prices" table, and the "P/E explains X % of the uncertainty" statement (an approximation that ignored the growth–P/E correlation and the limits).

---

## 6. Risk tab: historical-volatility Monte Carlo (Model B)

`lib/risk.ts` → `simulateRisk()`; volatility `lib/analyze.ts` → `realizedVol()`; screen `components/risk-tab.tsx`.

**Model:** geometric Brownian motion in log prices, the same family as the Junior Analyst simulation, with **5,000 paths** and **monthly steps** (12 a year, 24 steps), fixed seed 20261130.

  ln S(t+Δt) = ln S(t) + μΔt + σ√Δt × Z, Z ~ Normal(0, 1), Δt = 1/12

- **Volatility σ:** standard deviation of the last year of daily log returns (up to 253 closes) × √252. Default 40 % with fewer than 21 closes. Sample **34 %**.
- **Drift and anchoring:** μ = ln(median forecast ÷ today's price) ÷ 2. Because μ is the drift of the **log** price, ln S(2) is normal with mean ln S₀ + 2μ, so the **median** terminal price equals the anchor exactly; no −½σ² adjustment is needed (that term appears only when converting an arithmetic drift into a log drift). The mean terminal price is higher than the median (by e^(σ²T/2)). Calibration is tested (`lib/horizon-methodology.test.ts`): with 20,000 paths the simulated median is within 2 % of the anchor. Sample: anchor $155.60, simulated median $155.39.
- **Not independent:** Model B uses Model A's median as its centre, so the two are not independent forecasts.

**Primary metrics:**
- Probability of loss after two years = share of paths ending below today (**18 %**).
- Probability of a loss of 30 % or more = share ending ≤ 70 % of today (**5 %**).
- **Median maximum drawdown** (**26 %**): for each path, the largest fall from the highest month-end price reached so far to a later month-end price, i.e. max over t of (1 − Sₜ ÷ maxₛ≤ₜ Sₛ), including today's price as the first peak; the median across paths.

**Additional statistics:** ending down 50 % or more (0.8 %); 30 % below today's price at any month-end (15 %: loss relative to the start during the period, not a drawdown); 90th-percentile maximum drawdown (44 %); annualized volatility (34 %). Month-end observations can understate falls that recover within a month.

**Fan chart:** at each month, the 10th, 25th, 50th, 75th and 90th percentile of the 5,000 simulated prices (central 50 % and 80 % bands). The median line is a sequence of **pointwise** medians, not one simulated path. Sample at 24 months: 10th $83.54, median $155.39, 90th $285.75.

**Historical-volatility price distribution:** the two-year prices of the same 5,000 paths (middle 98 % drawn).

**Why Forecast and Risk differ.** Model A's spread comes from earnings growth and P/E uncertainty, which move slowly; Model B's comes from observed daily price swings, which include market sentiment and are usually wider. Same centre, different spread, so different percentiles and loss probabilities (sample: 3 % vs 18 % chance of ending below today). They answer different questions and are not forced to agree.

---

## 7. Main assumptions and limitations

- **Data:** quality and coverage depend on FMP; peer lists can be thin (peer methods then step aside). Market data may be delayed.
- **Analyst dependence:** the forecast centre is consensus EPS; optimistic consensus gives an optimistic median.
- **DCF:** simplified equity cash flow proxy (no net borrowing); growth proxied by revenue and EPS growth; 5 % equity risk premium, 8 % floor, 2.5 % terminal growth and the 25× terminal cap are assumptions; the result is sensitive to the cost of equity.
- **Multiples:** assume peers are comparable and that past multiples remain relevant.
- **Composite:** heuristic weights, not optimized.
- **Simulations:** normal and lognormal shocks with assumed parameters (10 % EPS error, 0.3 correlation, revenue-based growth proxy); volatility from one year of prices is assumed to persist; monthly steps understate intramonth drawdowns; probabilities are model outputs, not calibrated forecasts.
- **Not included:** dividends, taxes, transaction costs, machine learning, cryptocurrency.

---

## 8. Source map

| Area | Files and functions |
|---|---|
| Data retrieval | `app/api/pull/route.ts`, `lib/pull.ts` → `pullSnapshot()`, `lib/ingest/*` |
| Snapshot, currency, adjusted EPS | `lib/snapshot.ts` → `buildSnapshot()`, `adjustedEpsUsd()` |
| Key metrics | `lib/analyze.ts` → `keyMetrics()`, `ttmAt()` |
| Valuation methods | `lib/fair-value/methods/dcf.ts`, `multiples.ts`, `peg.ts`, `fcf-yield.ts`, `historical-pe-band.ts`, `analyst-range.ts`; `lib/analyze.ts` → `fairValue()`, `buildFairValueRows()` |
| Sector rules | `lib/fundamentals/sector.ts` → `methodNotApplicable()` |
| Categories, composite | `lib/composite.ts`; `lib/fair-value/aggregate.ts` → `weightedMedian()` |
| Forecast (Model A) | `lib/fundamentals/outlook.ts`, `outlook-simulation.ts`, `eps-basis.ts`; `lib/analyze.ts` → `runForecast()`, `validateInputs()`, `annualizedPct()` |
| Risk (Model B) | `lib/risk.ts` → `simulateRisk()`, `histogram()`; `lib/analyze.ts` → `realizedVol()` |
| Screens | `components/horizon-app.tsx`, `fundamentals-tab.tsx`, `valuation-tab.tsx`, `forecast-tab.tsx`, `risk-tab.tsx`, `charts.tsx`, `methodology.tsx` |
| Tests | `lib/*.test.ts`, including `composite.test.ts` and `horizon-methodology.test.ts` |
