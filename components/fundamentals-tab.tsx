import { keyMetrics, ttmAt } from "@/lib/analyze";
import type { Snapshot, SnapshotQuarter } from "@/lib/snapshot";

import { PriceChart, QuarterBars, type QuarterDatum } from "./charts";
import { compactNum, compactUsd, multiple, signedPct, tone, usd } from "./format";
import { Disclosure, Info, SectionTitle } from "./ui";

const QUARTERS_SHOWN = 8;
const qLabel = (periodEnd: string) => new Date(periodEnd.slice(0, 10) + "T00:00:00Z").toLocaleString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" }).replace(" ", " ’");

export function FundamentalsTab({ snapshot }: { snapshot: Snapshot }) {
  const q = snapshot.quarters;
  const k = keyMetrics(snapshot);
  const net = k.netDebt;
  const series = (pick: (x: SnapshotQuarter) => number | null | undefined): QuarterDatum[] =>
    q
      .slice(0, QUARTERS_SHOWN)
      .map((x, i) => {
        const v = pick(x) ?? null;
        const prior = q[i + 4] ? (pick(q[i + 4]!) ?? null) : null;
        return { label: qLabel(x.period_end), value: v, yoy: v != null && prior != null && prior > 0 ? (v / prior - 1) * 100 : null };
      })
      .reverse();
  // Only the financial statements are converted; the share price is the US listing's own dollar price.
  const converted = snapshot.fx !== 1 ? `converted from ${snapshot.live.reported_currency} at today's exchange rate` : null;

  return (
    <div className="space-y-12">
      <section aria-label="Key financial metrics" className="surface grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        <Metric label="Market capitalization" value={compactUsd(k.marketCap)} />
        <Metric label="Trailing P/E" value={multiple(k.trailingPe)} sub={k.trailingPe == null ? "Not meaningful (earnings ≤ 0)" : "Market cap ÷ last 12 months' net income"} />
        <Metric label="Revenue (TTM)" value={compactUsd(k.revenue.value)} yoy={k.revenue.yoyPct} />
        <Metric label="Diluted EPS (TTM)" value={usd(k.eps.value)} yoy={k.eps.yoyPct} />
        <Metric label="Free cash flow (TTM)" value={compactUsd(k.freeCashFlow.value)} yoy={k.freeCashFlow.yoyPct} />
        <Metric label={net != null && net < 0 ? "Net cash" : "Net debt"} value={net == null ? "—" : compactUsd(Math.abs(net))} sub="Total debt − cash, latest quarter" />
      </section>

      <section>
        <SectionTitle>Share price</SectionTitle>
        <div className="surface p-5">
          <PriceChart history={snapshot.priceHistory} />
        </div>
      </section>

      <section>
        <SectionTitle
          aside={
            converted
              ? `Last eight quarters, ${converted} · percentage = change vs the same quarter a year earlier`
              : "Last eight quarters · percentage = change vs the same quarter a year earlier"
          }
        >
          Financial performance
        </SectionTitle>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface p-5">
            <div className="mb-2 text-[15px] font-medium">Quarterly revenue</div>
            <QuarterBars data={series((x) => x.revenue)} format={(v) => compactUsd(v)} ariaLabel="Quarterly revenue, last eight quarters" />
          </div>
          <div className="surface p-5">
            <div className="mb-2 text-[15px] font-medium">Quarterly diluted EPS</div>
            <QuarterBars data={series((x) => x.eps_diluted)} format={(v) => usd(v)} ariaLabel="Quarterly diluted earnings per share, last eight quarters" />
          </div>
        </div>
      </section>

      <section>
        <Disclosure title="Detailed financials" note="Quarterly statements used by the valuation and forecast models">
          <DetailedTable snapshot={snapshot} />
        </Disclosure>
      </section>
    </div>
  );
}

function Metric({ label, value, yoy, sub }: { label: string; value: string; yoy?: number | null; sub?: string }) {
  return (
    <div className="border-line px-5 py-4 [&:not(:first-child)]:border-l">
      <div className="label">{label}</div>
      <div className="tnum mt-1 text-[22px] font-semibold leading-tight">{value}</div>
      {yoy !== undefined ? (
        <div className="tnum mt-0.5 text-[13px]" style={{ color: yoy == null ? undefined : tone(yoy) }}>
          {yoy == null ? <span className="muted">Year-over-year change unavailable</span> : `${signedPct(yoy)} year over year`}
        </div>
      ) : sub ? (
        <div className="mt-0.5 text-[12.5px] muted">{sub}</div>
      ) : null}
    </div>
  );
}

function DetailedTable({ snapshot }: { snapshot: Snapshot }) {
  const q = snapshot.quarters;
  const cols = q.slice(0, QUARTERS_SHOWN).reverse();
  if (!cols.length) return <p className="muted text-sm">No financial statements were returned for {snapshot.symbol}.</p>;
  const cap = snapshot.live.market_cap;
  const rev = ttmAt(q, (x) => x.revenue);
  const equity = q.find((x) => x.total_equity != null)?.total_equity ?? null;
  const ratio = (d: number | null) => (cap != null && d != null && d > 0 ? multiple(cap / d) : "—");
  const rows: { label: string; pick: (x: SnapshotQuarter) => number | null | undefined; fmt: (v: number) => string }[] = [
    { label: "Revenue", pick: (x) => x.revenue, fmt: compactUsd },
    { label: "Gross margin", pick: (x) => (x.revenue && x.gross_profit != null && x.revenue > 0 ? (x.gross_profit / x.revenue) * 100 : null), fmt: (v) => `${v.toFixed(1)}%` },
    { label: "Operating income", pick: (x) => x.operating_income, fmt: compactUsd },
    { label: "Net income", pick: (x) => x.net_income, fmt: compactUsd },
    { label: "Diluted EPS", pick: (x) => x.eps_diluted, fmt: (v) => usd(v) },
    { label: "Free cash flow", pick: (x) => x.free_cash_flow, fmt: compactUsd },
    { label: "Capital expenditures", pick: (x) => (x.capex == null ? null : Math.abs(x.capex)), fmt: compactUsd },
    { label: "Diluted shares", pick: (x) => x.shares_diluted, fmt: compactNum },
    { label: "Total debt", pick: (x) => x.total_debt, fmt: compactUsd },
    { label: "Cash and equivalents", pick: (x) => x.cash, fmt: compactUsd },
  ];
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="research">
          <thead>
            <tr>
              <th>Quarter ending</th>
              {cols.map((c) => (
                <th key={c.period_end} className="r">
                  {qLabel(c.period_end)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="whitespace-nowrap">{r.label}</td>
                {cols.map((c) => {
                  const v = r.pick(c);
                  return (
                    <td key={c.period_end} className="r whitespace-nowrap">
                      {v == null || !Number.isFinite(v) ? "—" : r.fmt(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="label mt-3">
        Price-to-sales {ratio(rev)}
        <Info text="Market capitalization ÷ revenue of the last four quarters." /> · Price-to-book {ratio(equity)}
        <Info text="Market capitalization ÷ shareholders' equity, latest quarter." />
        {snapshot.fx !== 1 ? ` · Converted to US dollars from ${snapshot.live.reported_currency}.` : ""} Free cash flow here is as reported (operating cash flow − capital expenditures).
      </p>
    </div>
  );
}
