"use client";

import { useRef, useState } from "react";

import { annualizedPct, inputFacts, validateInputs, type Forecast, type ForecastInputs, type PeRange } from "@/lib/analyze";
import type { Snapshot } from "@/lib/snapshot";

import { DistributionChart } from "./charts";
import { ACCENT, INK, INK2, multiple, share, signedPct, tone, usd } from "./format";
import { Disclosure, Figure, Info, PageIntro, SectionTitle, Unavailable } from "./ui";

interface Props {
  snapshot: Snapshot;
  inputs: ForecastInputs;
  pulled: ForecastInputs;
  forecast: Forecast;
  stale: boolean;
  onChange: (i: ForecastInputs) => void;
  onRun: () => void;
  onReset: () => void;
}

export function ForecastTab({ snapshot, inputs, pulled, forecast, stale, onChange, onRun, onReset }: Props) {
  const assumptionsRef = useRef<HTMLDetailsElement>(null);
  const price = snapshot.currentPrice;
  const o = forecast.outlook;
  const median = forecast.median;
  const openAssumptions = () => {
    const el = assumptionsRef.current;
    if (!el) return;
    el.open = true;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="space-y-12">
      <PageIntro title="Forecast">
        A distribution of possible share prices two years from today, built from 20,000 simulated combinations of future earnings per share and the P/E multiple the market pays for them.
      </PageIntro>

      {stale ? (
        <div className="rounded-md border border-line bg-white px-4 py-3 text-[14px]">
          Assumptions have changed since this forecast was generated. <button type="button" className="link font-medium" onClick={onRun}>Run forecast</button> to update the results.
        </div>
      ) : null}

      {o.ok && median != null ? (
        <>
          {/* 2–4: median forecast, returns, current price */}
          <section className="surface flex flex-wrap items-end justify-between gap-6 p-6">
            <div className="flex flex-wrap items-end gap-x-12 gap-y-5">
              <Figure label="Median two-year price forecast" info="The 50th percentile of the 20,000 simulated share prices two years from today." value={usd(median)} size="lg" color={ACCENT} />
              <Figure label="Implied two-year price return" value={signedPct(price ? (median / price - 1) * 100 : null)} color={tone(price ? median - price : null)} />
              <Figure label="Annualized price return" info="(Median ÷ current price)^(1/2) − 1." value={signedPct(annualizedPct(median, price))} color={tone(annualizedPct(median, price))} />
              <Figure label="Current market price" value={usd(price)} />
            </div>
            <button type="button" className="btn" onClick={openAssumptions}>
              Edit assumptions
            </button>
            <p className="w-full text-[13px] muted">Price returns only; dividends are not included. Estimates from a model, not predictions.</p>
          </section>

          {/* 5: scenarios */}
          <section>
          <div className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3">
            {o.scenarios.map((sc) => {
              const ann = annualizedPct(sc.price, price);
              const name = sc.key === "bear" ? "Bear · 10th percentile" : sc.key === "base" ? "Base · 50th percentile" : "Bull · 90th percentile";
              return (
                <div key={sc.key} className="bg-white px-6 py-4">
                  <div className="label">{name}</div>
                  <div className="tnum mt-1 text-[23px] font-semibold">{usd(sc.price)}</div>
                  <div className="tnum text-[13px]" style={{ color: tone(ann) }}>
                    {signedPct(ann)} a year
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[13px] muted">Percentiles of the simulated prices, not the best or worst possible outcomes.</p>
          </section>

          {/* 6: distribution */}
          <section>
            <SectionTitle aside={`${o.simulation?.paths.toLocaleString("en-US") ?? "20,000"} simulated outcomes · middle 98% shown`}>Two-year price distribution</SectionTitle>
            <div className="surface p-5">
              <DistributionChart
                bins={o.simulation?.bins ?? []}
                spot={price}
                ariaLabel="Distribution of simulated share prices in two years"
                height={340}
                markers={[
                  ...(price != null ? [{ value: price, label: "Current", color: INK, dashed: true }] : []),
                  { value: o.scenarios[0]!.price, label: "Bear (10th)", color: INK2 },
                  { value: median, label: "Median", color: ACCENT },
                  { value: o.scenarios[2]!.price, label: "Bull (90th)", color: INK2 },
                ]}
              />
              <p className="mt-2 text-[14px]">
                Under the selected assumptions, 80% of simulated terminal prices fall between <span className="tnum">{usd(o.scenarios[0]!.price)}</span> and <span className="tnum">{usd(o.scenarios[2]!.price)}</span>{" "}
                <span className="muted">(10th to 90th percentile). This is a model-implied range, not a statistically validated confidence interval.</span>
              </p>
            </div>
          </section>

          {/* 7: probabilities */}
          <section className="flex flex-wrap gap-x-16 gap-y-5">
            <Figure label="Probability of ending below today's price" value={share(o.simulation?.probLoss ?? null)} info="Share of the 20,000 simulated prices that end below the current price." />
            <Figure label="Probability of at least 10% a year" value={share(o.simulation?.probTenPctYear ?? null)} info="Share of simulated prices at or above the current price × 1.1² (a 10% annualized price return over two years)." />
            <p className="basis-full text-[13px] muted">Shares of simulated outcomes under the model&apos;s assumptions, not calibrated probabilities of what the market will do.</p>
          </section>

          {/* 8: scenario analysis */}
          <section>
            <SectionTitle>Scenario analysis</SectionTitle>
            <div className="surface overflow-x-auto p-2">
              <table className="research">
                <thead>
                  <tr>
                    <th>Scenario</th>
                    <th className="r">
                      Earnings growth, year 1 → 2
                      <Info text="Growth of EPS from one year out to two years out (one year of growth, not annualized over both years)." />
                    </th>
                    <th className="r">EPS in two years</th>
                    <th className="r">Terminal P/E</th>
                    <th className="r">Implied share price</th>
                    <th className="r">Annualized price return</th>
                  </tr>
                </thead>
                <tbody>
                  {o.scenarios.map((sc) => {
                    const ann = annualizedPct(sc.price, price);
                    return (
                      <tr key={sc.key}>
                        <td className="font-medium">{sc.label}</td>
                        <td className="r">{signedPct(sc.growthPct)}</td>
                        <td className="r">{usd(sc.eps2y)}</td>
                        <td className="r">{multiple(sc.multiple)}</td>
                        <td className="r font-medium">{usd(sc.price)}</td>
                        <td className="r" style={{ color: tone(ann) }}>
                          {signedPct(ann)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[13px] muted">
              Illustrative combinations: each row shows the typical earnings growth and P/E of the simulated outcomes around that percentile (the middle 2% of paths nearest it), with EPS = price ÷ P/E so every row multiplies out.
            </p>
            <p className="mt-2 text-[14px]">
              At the base-case EPS of <span className="tnum">{usd(o.scenarios[1]!.eps2y)}</span>, a one-turn increase in the terminal P/E multiple increases the implied stock price by approximately <span className="tnum font-medium">{usd(o.scenarios[1]!.eps2y)}</span> (price = EPS × P/E, so each turn of P/E adds one EPS).
            </p>
          </section>
        </>
      ) : (
        <Unavailable title="Forecast unavailable" reason={o.ok ? "No median could be computed." : o.reason} />
      )}

      {/* 9: model assumptions */}
      <section>
        <details ref={assumptionsRef} className="disclosure" open={!o.ok}>
          <summary>
            Model assumptions<span className="summary-note">{forecast.edited ? "Includes your changes" : "As retrieved"}</span>
          </summary>
          <div className="disclosure-body">
            <AssumptionsEditor snapshot={snapshot} inputs={inputs} pulled={pulled} onChange={onChange} onRun={onRun} onReset={onReset} />
            {o.ok ? <MethodDetails forecast={forecast} snapshot={snapshot} /> : null}
          </div>
        </details>
      </section>
    </div>
  );
}

// ─── Editor ──────────────────────────────────────────────────────────

function AssumptionsEditor({ snapshot, inputs, pulled, onChange, onRun, onReset }: Omit<Props, "forecast" | "stale">) {
  const problems = validateInputs(inputs);
  const facts = inputFacts(snapshot, inputs);
  const src = (changed: boolean, original: string) => (changed ? "Your assumption" : original);
  const setRange = (key: "ownPe" | "peerPe", part: keyof PeRange, v: number | null) => {
    const cur = inputs[key] ?? pulled[key] ?? { p25: 0, p50: 0, p75: 0 };
    onChange({ ...inputs, [key]: v == null && !inputs[key] ? null : { ...cur, [part]: v ?? NaN } });
  };
  return (
    <div className="max-w-[900px]">
      <table className="research">
        <thead>
          <tr>
            <th>Assumption</th>
            <th>Source</th>
            <th className="r" colSpan={3}>
              Value
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Expected EPS in one year</td>
            <td className="muted">{src(inputs.eps1 !== pulled.eps1, facts.fromFiscalYears ? "Analyst consensus" : "Analyst consensus (next fiscal year)")}</td>
            <td colSpan={3} className="r">
              <NumField value={inputs.eps1} prefix="$" onChange={(v) => onChange({ ...inputs, eps1: v })} />
            </td>
          </tr>
          <tr>
            <td>Expected EPS in two years</td>
            <td className="muted">{src(inputs.eps2 !== pulled.eps2, facts.fromFiscalYears ? "Analyst consensus" : "Consensus grown at the consensus growth rate")}</td>
            <td colSpan={3} className="r">
              <NumField value={inputs.eps2} prefix="$" onChange={(v) => onChange({ ...inputs, eps2: v })} />
            </td>
          </tr>
          <RangeRow label="Historical P/E range" note="Low · typical · high (25th / 50th / 75th percentile)" source={src(JSON.stringify(inputs.ownPe) !== JSON.stringify(pulled.ownPe), "Historical data, up to 5 years")} range={inputs.ownPe} onSet={(p, v) => setRange("ownPe", p, v)} />
        </tbody>
      </table>

      <div className="mt-4">
        <Disclosure title="Advanced assumptions" note="Peer P/E range and the starting-price average">
          <table className="research max-w-[900px]">
            <tbody>
              <RangeRow label="Peer P/E range" note={`Used when the company has no usable P/E history · ${facts.peerCount} peers with a P/E`} source={src(JSON.stringify(inputs.peerPe) !== JSON.stringify(pulled.peerPe), "Peer data")} range={inputs.peerPe} onSet={(p, v) => setRange("peerPe", p, v)} />
              <tr>
                <td>
                  Three-month average price
                  <div className="text-[12.5px] muted">Today&apos;s P/E is measured on this average (last 63 trading days)</div>
                </td>
                <td className="muted">{src(inputs.anchorPrice !== pulled.anchorPrice, "Historical data")}</td>
                <td colSpan={3} className="r">
                  <NumField value={inputs.anchorPrice} prefix="$" onChange={(v) => onChange({ ...inputs, anchorPrice: v })} />
                </td>
              </tr>
            </tbody>
          </table>
        </Disclosure>
      </div>

      {problems.length ? (
        <ul className="mt-3 list-disc pl-5 text-[13.5px]" style={{ color: "#7d3532" }}>
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}
      <div className="mt-4 flex gap-2">
        <button type="button" className="btn btn-primary" onClick={onRun} disabled={problems.length > 0}>
          Run forecast
        </button>
        <button type="button" className="btn" onClick={onReset}>
          Reset assumptions
        </button>
      </div>
    </div>
  );
}

function RangeRow({ label, note, source, range, onSet }: { label: string; note: string; source: string; range: PeRange | null; onSet: (part: keyof PeRange, v: number | null) => void }) {
  return (
    <tr>
      <td>
        {label}
        <div className="text-[12.5px] muted">{note}</div>
      </td>
      <td className="muted">{range ? source : "Unavailable"}</td>
      {(["p25", "p50", "p75"] as const).map((k) => (
        <td key={k} className="r w-[110px]">
          <NumField value={range ? range[k] : null} suffix="×" onChange={(v) => onSet(k, v)} />
        </td>
      ))}
    </tr>
  );
}

/** A number box that keeps what is typed until it parses; empty → null. */
function NumField({ value, onChange, prefix, suffix }: { value: number | null; onChange: (v: number | null) => void; prefix?: string; suffix?: string }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value == null || !Number.isFinite(value) ? "" : String(Math.round(value * 100) / 100));
  const invalid = text != null && text.trim() !== "" && !Number.isFinite(Number(text));
  return (
    <span className="inline-flex items-center justify-end gap-1">
      {prefix ? <span className="muted">{prefix}</span> : null}
      <input
        className={`field field-sm tnum !w-[96px] ${invalid ? "invalid" : ""}`}
        inputMode="decimal"
        value={shown}
        onChange={(e) => {
          setText(e.target.value);
          const t = e.target.value.trim();
          if (t === "") onChange(null);
          else if (Number.isFinite(Number(t))) onChange(Number(t));
        }}
        onBlur={() => setText(null)}
      />
      {suffix ? <span className="muted">{suffix}</span> : null}
    </span>
  );
}

// ─── Methodology details (read-only) ─────────────────────────────────

function MethodDetails({ forecast }: { forecast: Forecast; snapshot: Snapshot }) {
  const o = forecast.outlook;
  if (!o.ok) return null;
  const sim = o.simulation;
  const multSource: Record<string, string> = {
    own_history: "the company's own 5-year P/E range",
    peers: "the peer P/E range",
    trailing_pe: "today's trailing P/E (no P/E range available)",
    default: "a default range (no P/E data available)",
  };
  const rows: [string, string, string][] = [
    ["Starting EPS (year one)", `${usd(o.forwardEps)} — consensus${o.epsBasis === "aligned" && o.epsBasisRatio ? `, scaled × ${o.epsBasisRatio.toFixed(2)} to the reported-earnings basis of the P/E multiples` : ""}`, "Analyst consensus"],
    ["Expected growth, year 1 → 2", `${signedPct(o.consensusGrowthPct)}`, "Analyst consensus"],
    [
      "Median terminal P/E",
      o.multipleSource === "own_history"
        ? `${multiple(o.multiples?.base ?? null)}: today's P/E (three-month average price ÷ trailing EPS, or ÷ forward EPS if the trailing P/E is distorted), kept between the 25th and 75th percentile of the company's own P/E history`
        : `${multiple(o.multiples?.base ?? null)}: from ${multSource[o.multipleSource] ?? "the available P/E data"}`,
      o.multipleSource === "own_history" || o.multipleSource === "peers" ? "Historical data" : "Model assumption",
    ],
    ["P/E uncertainty", `±${Math.round((sim?.multipleSigma ?? 0) * 100)}% (one standard deviation, log scale), set so the 25th–75th percentile terminal P/E spans ${multiple(o.multiples?.bear ?? null)}–${multiple(o.multiples?.bull ?? null)}; kept within 8%–40%`, "Derived from historical data"],
    [
      "Earnings growth uncertainty",
      `±${sim?.growthSigmaPct ?? "—"} points (one standard deviation) on year-two growth, set so the 10th–90th percentile of growth lies ± the largest of: half the expected growth rate, 5 points, or the standard deviation of recent year-over-year revenue growth (${o.growthSpreadPct.toFixed(1)} points, capped at 20). Revenue variability is a proxy, not measured EPS volatility.`,
      "Model assumption",
    ],
    ["Year-one EPS estimate error", `±${Math.round((sim?.epsSigma ?? 0) * 100)}% (one standard deviation, log scale), a typical size of a year-ahead consensus miss`, "Model assumption"],
    ["Growth–P/E correlation", `${sim?.correlation ?? "—"} — faster growth tends to come with a higher multiple`, "Model assumption"],
    ["Simulated outcomes", `${sim?.paths.toLocaleString("en-US") ?? "—"}, fixed random seed ${sim?.seed ?? "—"} (same inputs give the same results)`, "Model setting"],
  ];
  return (
    <div className="mt-8">
      <div className="text-[16px] font-semibold">How the simulation is built</div>
      <p className="mt-1 max-w-[860px] text-[14px]">
        Each simulated outcome: EPS in one year = consensus × e<sup>ε</sup> (estimate error); EPS in two years = that × (1 + growth), growth drawn around consensus; terminal P/E = median P/E × e<sup>shock</sup>; price = EPS in two years × terminal P/E. Growth and P/E shocks are normal and correlated; the P/E is kept between 5× and 150× and growth between −20% and +80%.
      </p>
      <table className="research mt-3 max-w-[960px]">
        <thead>
          <tr>
            <th>Parameter</th>
            <th>Value and basis</th>
            <th>Type</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([k, v, t]) => (
            <tr key={k}>
              <td className="whitespace-nowrap">{k}</td>
              <td>{v}</td>
              <td className="whitespace-nowrap muted">{t}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {o.flags?.length || o.caution ? (
        <ul className="mt-3 list-disc pl-5 text-[13px] muted">
          {o.caution ? <li>{o.caution}</li> : null}
          {o.flags?.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
