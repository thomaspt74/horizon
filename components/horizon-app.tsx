"use client";

import { useMemo, useRef, useState } from "react";

import { defaultInputs, fairValue, runForecast, sameInputs, type FairValueResult, type Forecast, type ForecastInputs } from "@/lib/analyze";
import type { Snapshot } from "@/lib/snapshot";

import { ForecastTab } from "./forecast-tab";
import { usd } from "./format";
import { FundamentalsTab } from "./fundamentals-tab";
import { Methodology } from "./methodology";
import { RiskTab } from "./risk-tab";
import { ValuationTab } from "./valuation-tab";

type TabKey = "fundamentals" | "valuation" | "forecast" | "risk";
const TABS: { key: TabKey; label: string }[] = [
  { key: "fundamentals", label: "Fundamentals" },
  { key: "valuation", label: "Valuation" },
  { key: "forecast", label: "Forecast" },
  { key: "risk", label: "Risk" },
];
const EXAMPLES = ["AAPL", "MSFT", "NVDA", "GOOGL"];
const DEMO = "DEMO";

interface Analysis {
  snapshot: Snapshot;
  fair: FairValueResult | null;
  pulled: ForecastInputs;
  inputs: ForecastInputs;
  forecast: { result: Forecast; inputs: ForecastInputs };
}

/** Let the browser paint the loading message before a synchronous calculation step. */
const nextFrame = () => new Promise<void>((r) => setTimeout(r, 30));

export function HorizonApp() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [tab, setTab] = useState<TabKey>("fundamentals");
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const requestId = useRef(0);

  async function analyze(raw: string) {
    const symbol = raw.trim().toUpperCase();
    if (!symbol || loading) return; // one analysis at a time
    const id = ++requestId.current;
    setError(null);
    setLoading("Retrieving company financials…");
    try {
      const resp = await fetch("/api/pull", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ symbol }) });
      const json = (await resp.json().catch(() => ({ ok: false, error: "The server returned an unreadable response." }))) as { ok: boolean; snapshot?: Snapshot; error?: string };
      if (id !== requestId.current) return; // a newer request replaced this one
      if (!json.ok || !json.snapshot) {
        setError(json.error ?? "The analysis could not be completed.");
        return;
      }
      const snapshot = json.snapshot;
      setLoading("Calculating valuation estimates…");
      await nextFrame();
      const fair = fairValue(snapshot);
      setLoading("Generating forecast…");
      await nextFrame();
      const pulled = defaultInputs(snapshot, fair);
      const result = runForecast(snapshot, fair, pulled);
      if (id !== requestId.current) return;
      // Replace everything at once: no result from the previous company can survive under the new name.
      setAnalysis({ snapshot, fair, pulled, inputs: pulled, forecast: { result, inputs: pulled } });
      setQuery("");
      setTab("fundamentals");
    } catch {
      if (id === requestId.current) setError("The server could not be reached. Check your connection and try again.");
    } finally {
      if (id === requestId.current) setLoading(null);
    }
  }

  function setInputs(inputs: ForecastInputs) {
    setAnalysis((a) => (a ? { ...a, inputs } : a));
  }
  function runWith(inputs: ForecastInputs) {
    setAnalysis((a) => (a ? { ...a, inputs, forecast: { result: runForecast(a.snapshot, a.fair, inputs), inputs } } : a));
  }

  const stale = useMemo(() => !!analysis && !sameInputs(analysis.forecast.inputs, analysis.inputs), [analysis]);

  const search = (compact: boolean) => (
    <form
      className={`flex items-center gap-2 ${compact ? "" : "w-full max-w-[520px]"}`}
      onSubmit={(e) => {
        e.preventDefault();
        void analyze(query);
      }}
    >
      <input
        className={`field tnum uppercase placeholder:normal-case ${compact ? "w-[200px] !h-[34px] text-[14px]" : "!h-[46px] flex-1 text-[16px]"}`}
        placeholder={compact ? "Another ticker" : "Enter a stock ticker"}
        aria-label="Stock ticker"
        value={query}
        maxLength={10}
        onChange={(e) => setQuery(e.target.value.toUpperCase())}
      />
      <button type="submit" className={`btn btn-primary ${compact ? "!h-[34px]" : "!h-[46px] px-5"}`} disabled={!!loading || !query.trim()}>
        {compact ? "Analyze" : "Analyze stock"}
      </button>
    </form>
  );

  const wordmark = (
    <button type="button" className="text-[26px] font-semibold tracking-[-0.02em]" onClick={() => setAnalysis(null)} aria-label="Horizon home">
      horizon<span style={{ color: "var(--accent)" }}>.</span>
    </button>
  );

  return (
    <div className="flex min-h-screen flex-col">
      {analysis ? (
        <>
          <header className="border-b border-line bg-white">
            <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-8 py-3">
              <div className="flex items-baseline gap-3">
                {wordmark}
                <span className="label hidden md:inline">Equity valuation and probabilistic forecasting</span>
              </div>
              <div className="flex items-center gap-3">
                {search(true)}
                <button type="button" className="btn btn-quiet" onClick={() => setMethodologyOpen(true)}>
                  Methodology
                </button>
              </div>
            </div>
          </header>
          <CompanyHeader snapshot={analysis.snapshot} />
          <nav className="border-b border-line bg-white" aria-label="Analysis sections">
            <div className="mx-auto flex max-w-[1280px] gap-7 px-8" role="tablist">
              {TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.key}
                  onClick={() => setTab(t.key)}
                  className={`-mb-px border-b-2 py-3 text-[15px] transition-colors ${tab === t.key ? "border-accent font-medium text-ink" : "border-transparent text-ink2 hover:text-ink"}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </nav>
          <main className="mx-auto w-full max-w-[1280px] flex-1 px-8 py-9">
            {loading || error ? <StatusLine loading={loading} error={error} /> : null}
            <Notices snapshot={analysis.snapshot} />
            <div role="tabpanel">
              {tab === "fundamentals" && <FundamentalsTab snapshot={analysis.snapshot} />}
              {tab === "valuation" && <ValuationTab snapshot={analysis.snapshot} fair={analysis.fair} />}
              {tab === "forecast" && (
                <ForecastTab
                  snapshot={analysis.snapshot}
                  inputs={analysis.inputs}
                  pulled={analysis.pulled}
                  forecast={analysis.forecast.result}
                  stale={stale}
                  onChange={setInputs}
                  onRun={() => runWith(analysis.inputs)}
                  onReset={() => runWith(analysis.pulled)}
                />
              )}
              {tab === "risk" && <RiskTab snapshot={analysis.snapshot} forecast={analysis.forecast.result} stale={stale} />}
            </div>
          </main>
        </>
      ) : (
        <>
          <header className="mx-auto flex w-full max-w-[1280px] items-baseline justify-between px-8 py-5">
            <div className="flex items-baseline gap-3">
              {wordmark}
              <span className="label">Equity valuation and probabilistic forecasting</span>
            </div>
            <button type="button" className="btn btn-quiet" onClick={() => setMethodologyOpen(true)}>
              Methodology
            </button>
          </header>
          <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col items-center px-8 pt-[14vh]">
            <h1 className="text-center text-[40px] font-semibold tracking-[-0.02em]">Explore a stock&apos;s future.</h1>
            <p className="muted mt-3 max-w-[560px] text-center text-[17px]">
              Analyze company fundamentals, estimate intrinsic value, and explore potential stock prices over the next two years.
            </p>
            <div className="mt-9 flex w-full justify-center">{search(false)}</div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[14px]">
              <span className="muted">Examples:</span>
              {EXAMPLES.map((t) => (
                <button key={t} type="button" className="tnum rounded-md border border-line bg-white px-2.5 py-1 hover:border-[#c5cdd2]" disabled={!!loading} onClick={() => void analyze(t)}>
                  {t}
                </button>
              ))}
              <span className="muted mx-1">or</span>
              <button type="button" className="link" disabled={!!loading} onClick={() => void analyze(DEMO)}>
                Try a demo
              </button>
            </div>
            <div className="mt-8 w-full max-w-[520px]">{loading || error ? <StatusLine loading={loading} error={error} /> : null}</div>
          </main>
        </>
      )}
      <footer className="mx-auto w-full max-w-[1280px] px-8 py-6 text-[12.5px] muted">For educational and research purposes. Model estimates are not investment recommendations.</footer>
      {methodologyOpen ? <Methodology onClose={() => setMethodologyOpen(false)} /> : null}
    </div>
  );
}

function StatusLine({ loading, error }: { loading: string | null; error: string | null }) {
  if (loading)
    return (
      <div className="mb-6 flex items-center gap-2 text-[14px] muted" role="status" aria-live="polite">
        <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: "var(--accent)" }} />
        {loading}
      </div>
    );
  if (error)
    return (
      <div className="mb-6 rounded-md border px-4 py-3 text-[14px]" role="alert" style={{ borderColor: "#e8cfcd", background: "#fbf4f3", color: "#7d3532" }}>
        {error}
      </div>
    );
  return null;
}

function CompanyHeader({ snapshot }: { snapshot: Snapshot }) {
  const parts = [snapshot.symbol, snapshot.exchange, snapshot.live.industry ?? snapshot.live.sector].filter(Boolean);
  const when = snapshot.sample
    ? `Sample data · invented company, frozen at ${snapshot.asOf}`
    : `Financial Modeling Prep data, may be delayed · retrieved ${new Date(snapshot.pulledAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}`;
  return (
    <section className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-end justify-between gap-4 px-8 pb-5 pt-6 md:flex-nowrap">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[28px] font-semibold tracking-[-0.01em]">{snapshot.name ?? snapshot.symbol}</h1>
            {snapshot.sample ? (
              <span className="rounded border px-2 py-0.5 text-[12px] font-medium" style={{ borderColor: "#e6d3a3", background: "#fbf6e8", color: "#7a5b12" }}>
                Sample data
              </span>
            ) : null}
          </div>
          <div className="label mt-1">{parts.join(" · ")}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="tnum text-[30px] font-semibold leading-none">{usd(snapshot.currentPrice)}</div>
          <div className="label mt-1.5">{when}</div>
        </div>
      </div>
    </section>
  );
}

/** Data-quality notices, compact: unsupported currency, feeds that did not come back. */
function Notices({ snapshot }: { snapshot: Snapshot }) {
  const issues = [...snapshot.errors, ...snapshot.warnings];
  if (!snapshot.unsupported && issues.length === 0) return null;
  return (
    <div className="mb-7 space-y-2 text-[14px]">
      {snapshot.unsupported ? (
        <div className="rounded-md border border-line bg-white px-4 py-3">
          <span className="font-medium">Valuation and forecast unavailable. </span>
          <span className="muted">{snapshot.unsupported}</span>
        </div>
      ) : null}
      {issues.length ? (
        <details className="rounded-md border border-line bg-white px-4 py-2.5">
          <summary className="cursor-pointer muted">
            {issues.length} data item{issues.length === 1 ? " was" : "s were"} unavailable from the provider; affected figures show “—”.
          </summary>
          <ul className="muted mt-2 list-disc pl-5 text-[13px]">
            {issues.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
