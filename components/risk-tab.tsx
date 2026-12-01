import type { Forecast } from "@/lib/analyze";
import { RISK_SEED, STEPS_PER_YEAR } from "@/lib/risk";
import type { Snapshot } from "@/lib/snapshot";

import { DistributionChart, FanChart } from "./charts";
import { ACCENT, INK, INK2, share, usd } from "./format";
import { Disclosure, Figure, PageIntro, SectionTitle, Unavailable } from "./ui";

export function RiskTab({ snapshot, forecast, stale }: { snapshot: Snapshot; forecast: Forecast; stale: boolean }) {
  const r = forecast.risk;
  const price = snapshot.currentPrice;
  const median = forecast.median;
  const volPct = Math.round(forecast.vol * 100);

  return (
    <div className="space-y-12">
      <PageIntro title="Risk">
        Historical-volatility risk model: 5,000 simulated month-by-month price paths using the stock&apos;s own price volatility, centred on the median two-year forecast. It shows how bumpy the path to that forecast could be.
      </PageIntro>

      {stale ? (
        <div className="rounded-md border border-line bg-white px-4 py-3 text-[14px]">
          Forecast assumptions have changed but the forecast has not been re-run; these figures still use the previous median.
        </div>
      ) : null}

      {!r || median == null || price == null ? (
        <Unavailable title="Risk analysis unavailable" reason={forecast.outlook.ok ? "A current price and a median forecast are needed." : `The risk model is anchored to the median forecast, which could not be produced: ${forecast.outlook.reason}`} />
      ) : (
        <>
          <section className="surface grid gap-px overflow-hidden sm:grid-cols-3" style={{ background: "var(--line)" }}>
            <div className="bg-white px-6 py-5">
              <Figure label="Probability of loss after two years" value={share(r.probBelowToday)} info="Share of the 5,000 paths that end the two years below today's price." />
            </div>
            <div className="bg-white px-6 py-5">
              <Figure label="Probability of a loss of 30% or more after two years" value={share(r.probDown30)} info="Share of paths that end at least 30% below today's price." />
            </div>
            <div className="bg-white px-6 py-5">
              <Figure label="Median maximum drawdown" value={share(r.medianMaxDrawdown)} info="For each path, the largest fall from a previous high to a later low (month-end prices); the median across paths." />
            </div>
          </section>

          <section>
            <SectionTitle aside={`Volatility ${volPct}% a year · month-end values · ${r.paths.toLocaleString("en-US")} paths`}>Price paths over the next 24 months</SectionTitle>
            <div className="surface p-5">
              <FanChart fan={r.fan} spot={price} />
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[13px] muted">
                <span>
                  <Swatch opacity={0.2} /> Central 50% of paths (25th–75th percentile)
                </span>
                <span>
                  <Swatch opacity={0.1} /> Central 80% (10th–90th percentile)
                </span>
                <span>
                  <span className="mr-1 inline-block h-[2px] w-4 align-middle" style={{ background: ACCENT }} /> Median of the paths at each month (not one single path)
                </span>
                <span>
                  <span className="mr-1 inline-block w-4 border-t border-dashed align-middle" style={{ borderColor: INK }} /> Current price {usd(price)}
                </span>
              </div>
            </div>
          </section>

          <section className="max-w-[860px] space-y-2 text-[14.5px]">
            <SectionTitle>Reading the downside</SectionTitle>
            <p>
              <b>Ending below versus falling along the way.</b> {share(r.probBelowToday)} of paths finish below today&apos;s price, but {share(r.probEverDown30)} are at least 30% below it at some month-end along the way. A loss during the period is more likely than a loss at the end.
            </p>
            <p>
              <b>Finishing higher after a deep fall.</b> The typical path has a {share(r.medianMaxDrawdown)} drop from a high to a later low{median > price ? `, even though the median two-year price of ${usd(median)} is above today's price` : ""}. A stock can end the period above where it started and still fall sharply along the way.
            </p>
            <p className="muted">
              These figures depend on the model&apos;s assumptions: volatility measured over the last year is assumed to persist, and the paths are centred on the fundamentals-driven median.
            </p>
          </section>

          <section>
            <Disclosure title="Additional risk statistics">
              <table className="research max-w-[760px]">
                <thead>
                  <tr>
                    <th>Statistic</th>
                    <th>Measures</th>
                    <th className="r">Value</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Probability of ending down 50% or more</td>
                    <td className="muted">Terminal loss (two-year price vs today)</td>
                    <td className="r">{share(r.probDown50, 1)}</td>
                  </tr>
                  <tr>
                    <td>Probability of falling 30% below today&apos;s price at any month-end</td>
                    <td className="muted">Loss vs the starting price during the period</td>
                    <td className="r">{share(r.probEverDown30)}</td>
                  </tr>
                  <tr>
                    <td>90th-percentile maximum drawdown</td>
                    <td className="muted">Peak-to-trough fall; 1 path in 10 is this deep or deeper</td>
                    <td className="r">{share(r.severeMaxDrawdown)}</td>
                  </tr>
                  <tr>
                    <td>Annualized historical volatility</td>
                    <td className="muted">{forecast.volSource === "realized" ? "Standard deviation of daily log returns, last year, × √252" : "Default (under 21 daily closes available)"}</td>
                    <td className="r">{volPct}%</td>
                  </tr>
                </tbody>
              </table>
              <p className="mt-2 text-[13px] muted">Drawdowns and “at any month-end” use month-end prices, so they may understate falls that recover within a month.</p>
            </Disclosure>

            <Disclosure title="Historical-volatility price distribution" note="Two-year prices from the 5,000 risk-model paths · middle 98% shown">
              <DistributionChart
                bins={r.terminalBins}
                spot={price}
                height={280}
                ariaLabel="Distribution of two-year prices from the historical-volatility risk model"
                markers={[
                  { value: price, label: "Current", color: INK, dashed: true },
                  { value: r.terminal.p10, label: "10th", color: INK2 },
                  { value: r.terminal.p50, label: "Median", color: ACCENT },
                  { value: r.terminal.p90, label: "90th", color: INK2 },
                ]}
              />
              <p className="mt-2 max-w-[860px] text-[14px]">
                The Forecast tab&apos;s distribution comes from 20,000 simulated earnings and P/E outcomes; this one from 5,000 price paths driven by historical volatility and anchored to that forecast&apos;s median. They share a centre, so they are not independent forecasts, but their spreads and loss probabilities differ because they model different sources of uncertainty: business fundamentals and valuation in one, observed price swings in the other.
              </p>
            </Disclosure>

            <Disclosure title="Risk methodology">
              <ul className="list-disc space-y-1.5 pl-4 text-[14px]">
                <li>
                  <b>Model:</b> geometric Brownian motion in log prices, the same family of model as a standard historical Monte Carlo, here with {r.paths.toLocaleString("en-US")} paths and {STEPS_PER_YEAR} steps a year (month-end) over 24 months, fixed random seed {RISK_SEED}.
                </li>
                <li>
                  <b>Volatility:</b> standard deviation of the last year of daily log returns, annualized with √252 ({volPct}%{forecast.volSource === "default" ? ", default value: too little price history" : ""}).
                </li>
                <li>
                  <b>Central path:</b> anchored to the fundamentals-driven median forecast of {usd(median)}. The log-price drift is μ = ln(median ÷ today&apos;s price) ÷ 2, so the median two-year price equals the anchor exactly; because the drift is defined on log prices, no −½σ² volatility adjustment is needed. The average simulated price is higher than the median.
                </li>
                <li>
                  <b>Drawdown:</b> for each path, the largest fall from the highest month-end price so far to a later month-end price; the headline figure is the median across paths.
                </li>
                <li>
                  <b>Why it differs from the Forecast tab:</b> the forecast&apos;s spread comes from uncertainty in earnings growth and the P/E multiple; this model&apos;s spread comes from the stock&apos;s observed price volatility, which is usually wider, so its loss probabilities are usually higher. Neither is forced to match the other.
                </li>
              </ul>
            </Disclosure>
          </section>
        </>
      )}
    </div>
  );
}

function Swatch({ opacity }: { opacity: number }) {
  return <span className="mr-1 inline-block h-2.5 w-4 rounded-sm align-middle" style={{ background: ACCENT, opacity: opacity * 2.2 }} />;
}
