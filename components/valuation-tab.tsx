import type { FairValueResult } from "@/lib/analyze";
import {
  additionalMethods,
  CATEGORY_LABEL,
  METHOD_CATEGORY,
  METHOD_LABEL,
  primaryMethods,
  rowEstimate,
  rowReason,
} from "@/lib/composite";
import type { FairValueMethod, FairValueRow } from "@/lib/fair-value/types";
import type { Snapshot } from "@/lib/snapshot";

import { FootballField, type FieldRow } from "./charts";
import { compactNum, compactUsd, multiple, signedPct, tone, usd } from "./format";
import { Disclosure, Figure, Info, PageIntro, SectionTitle, Unavailable } from "./ui";

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const pct = (v: unknown, digits = 1) => {
  const n = num(v);
  return n == null ? "—" : `${(n * 100).toFixed(digits)}%`;
};
const vsPrice = (v: number | null, price: number | null) => (v != null && price != null && price > 0 ? (v / price - 1) * 100 : null);

const FIELD_SUB: Partial<Record<FairValueMethod, string>> = {
  dcf_forward: "Intrinsic",
  pe_vs_peers: "Relative",
  ev_ebitda_vs_peers: "Relative",
  pb_vs_peers: "Relative · sector-specific",
  historical_pe_band: "Historical",
};

export function ValuationTab({ snapshot, fair }: { snapshot: Snapshot; fair: FairValueResult | null }) {
  const price = snapshot.currentPrice;
  if (!fair) {
    return (
      <div>
        <PageIntro title="Valuation" />
        <Unavailable title="Valuation unavailable" reason={snapshot.unsupported ?? "A current share price is needed to value the company."} />
      </div>
    );
  }
  const rows = fair.rows;
  const row = (m: FairValueMethod) => rows.find((r) => r.method === m);
  const dcf = row("dcf_forward")!;
  const dcfEst = rowEstimate(dcf);
  const updown = vsPrice(dcfEst?.mid ?? null, price);

  const field: FieldRow[] = primaryMethods(rows).map((m) => {
    const e = rowEstimate(row(m))!;
    return { label: METHOD_LABEL[m], sub: FIELD_SUB[m], low: e.low, mid: e.mid!, high: e.high };
  });
  const unavailablePrimary = (["dcf_forward", "pe_vs_peers", "ev_ebitda_vs_peers", "historical_pe_band"] as FairValueMethod[]).filter((m) => !rowEstimate(row(m)));

  return (
    <div className="space-y-12">
      <PageIntro title="Valuation">
        What the business may be worth today. The forward DCF is the intrinsic estimate; peer and historical multiples show how the market values similar earnings. Market expectations are shown separately.
      </PageIntro>

      {/* 1–3: intrinsic value, price, upside / downside, DCF range */}
      <section className="surface grid gap-6 p-6 md:grid-cols-[1.3fr_1fr_1fr_1.2fr]">
        {dcfEst ? (
          <>
            <Figure label="Estimated intrinsic value" info="Base case of the forward discounted cash flow model, per share." value={usd(dcfEst.mid)} size="lg" color="var(--accent)" />
            <Figure label="Current market price" value={usd(price)} size="md" />
            <Figure
              label={updown != null && updown < 0 ? "Downside to estimated value" : "Upside to estimated value"}
              info="(Estimated intrinsic value ÷ current market price) − 1. The gap to a model estimate, not a measured over- or undervaluation."
              value={signedPct(updown)}
              color={tone(updown)}
              size="md"
            />
            <Figure label="DCF valuation range" info="Low and high cases vary the cash-flow growth rate and the cost of equity together (see DCF assumptions)." value={`${usd(dcfEst.low, 0)} – ${usd(dcfEst.high, 0)}`} size="md" />
          </>
        ) : (
          <div className="md:col-span-4">
            <div className="label">Estimated intrinsic value</div>
            <div className="mt-1 text-[20px] font-semibold">Could not be calculated</div>
            <p className="muted mt-1 text-[14px]">
              {rowReason(dcf)} The peer and historical estimates below are market-relative valuations, not intrinsic value. Current market price: <span className="tnum">{usd(price)}</span>.
            </p>
          </div>
        )}
      </section>

      {/* 4: football field */}
      <section>
        <SectionTitle aside="Bars run from low to high; the mark is the central estimate">Valuation comparison</SectionTitle>
        {field.length ? (
          <div className="surface p-5">
            <FootballField rows={field} price={price} />
            {unavailablePrimary.length ? (
              <ul className="mt-3 space-y-0.5 text-[13px] muted">
                {unavailablePrimary.map((m) => (
                  <li key={m}>
                    {METHOD_LABEL[m]}: {rowReason(row(m))}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : (
          <Unavailable title="No valuation method produced an estimate" reason="The company's data did not meet the requirements of any core method." />
        )}
      </section>

      {/* 5: market expectations */}
      <MarketExpectations snapshot={snapshot} rows={rows} />

      {/* 6–8: expandable sections */}
      <section>
        <CompositeSection fair={fair} price={price} />
        <Disclosure title="Additional valuation methods" note="Price-to-sales, price-to-book, PEG and free-cash-flow yield">
          <AdditionalMethods rows={rows} price={price} />
        </Disclosure>
        <Disclosure title="Valuation assumptions and methodology" note="DCF assumptions, peers used, historical P/E">
          <Assumptions snapshot={snapshot} rows={rows} />
        </Disclosure>
      </section>
    </div>
  );
}

// ─── Market expectations ─────────────────────────────────────────────

function MarketExpectations({ snapshot, rows }: { snapshot: Snapshot; rows: FairValueRow[] }) {
  const rev = rows.find((r) => r.method === "dcf_reverse")!;
  const ri = rev.inputs;
  const g = num(ri.implied_growth_rate);
  const a = snapshot.analyst;
  const price = snapshot.currentPrice;
  const analystRow = rows.find((r) => r.method === "analyst_range")!;
  const mean = a?.analyst_target_mean ?? null;
  return (
    <section>
      <SectionTitle aside="What today's price and analysts imply · not part of the value estimate">Market expectations</SectionTitle>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="surface p-5">
          <div className="text-[15px] font-medium">Reverse DCF</div>
          {g != null ? (
            <>
              <div className="tnum mt-2 text-[30px] font-semibold leading-tight">{signedPct(g * 100)}</div>
              <p className="mt-1 text-[14px]">
                Annual free-cash-flow growth the current price of <span className="tnum">{usd(price)}</span> implies for the next {num(ri.early_years) ?? 3} years, fading to {pct(ri.terminal_growth)} by year {num(ri.projection_years) ?? 10}.
                {num(ri.plausibility_p25) != null && num(ri.plausibility_p75) != null ? (
                  <span className="muted">
                    {" "}
                    For comparison, the company&apos;s recent revenue growth and analyst growth estimates range from {pct(ri.plausibility_p25)} to {pct(ri.plausibility_p75)} (middle half).
                  </span>
                ) : null}
              </p>
            </>
          ) : (
            <p className="muted mt-2 text-[14px]">{rev.notes ?? rowReason(rev)}</p>
          )}
          <div className="mt-3">
            <Disclosure title="How to read the reverse DCF">
              <ul className="list-disc space-y-1.5 pl-4 text-[14px]">
                <li>
                  <b>What is solved for:</b> the early growth rate of free cash flow that makes the DCF value per share equal today&apos;s share price.
                </li>
                <li>
                  <b>Period:</b> that rate applies for the first {num(ri.early_years) ?? 3} years, then fades in a straight line to the terminal growth rate of {pct(ri.terminal_growth)} by year {num(ri.projection_years) ?? 10}.
                </li>
                <li>
                  <b>Held constant:</b> the same starting free cash flow (after stock-based compensation), cost of equity ({pct(ri.cost_of_equity)}), terminal growth, the 25× cap on the terminal value, and the share count as the forward DCF. Cash and debt are not added or subtracted, exactly as in the forward DCF.
                </li>
                <li>
                  <b>Interpretation:</b> if the implied rate is well above what the company has delivered or analysts expect, the price already assumes strong growth; if it is below, the price assumes little.
                </li>
                <li>
                  <b>No solution:</b> when free cash flow is zero or negative, or the price would need growth below {pct(ri.solve_range_low, 0)} or above {pct(ri.solve_range_high, 0)} a year, no meaningful rate exists and none is shown.
                </li>
              </ul>
            </Disclosure>
          </div>
        </div>
        <div className="surface p-5">
          <div className="text-[15px] font-medium">Analyst price targets</div>
          {mean != null ? (
            <>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-3">
                <span className="tnum text-[30px] font-semibold leading-tight">{usd(mean)}</span>
                <span className="tnum text-[14px]" style={{ color: tone(vsPrice(mean, price)) }}>
                  {signedPct(vsPrice(mean, price))} vs current price
                </span>
              </div>
              <div className="label mt-0.5">Consensus target · 12-month horizon</div>
              <table className="research mt-3 max-w-[360px]">
                <tbody>
                  <tr>
                    <td>Low target</td>
                    <td className="r">{usd(a?.analyst_target_low ?? null)}</td>
                  </tr>
                  <tr>
                    <td>High target</td>
                    <td className="r">{usd(a?.analyst_target_high ?? null)}</td>
                  </tr>
                  <tr>
                    <td>Contributing analysts</td>
                    <td className="r">{a?.analyst_count ?? "—"}</td>
                  </tr>
                </tbody>
              </table>
              <p className="mt-3 text-[13px] muted">
                A forecast of the price in about a year, not a value today, so it is kept out of the intrinsic value and the composite.
                {analystRow.fair_mid == null ? ` ${rowReason(analystRow)}` : ""}
              </p>
            </>
          ) : (
            <p className="muted mt-2 text-[14px]">No analyst price targets are available for this company.</p>
          )}
        </div>
      </div>
    </section>
  );
}

// ─── Composite ───────────────────────────────────────────────────────

function CompositeSection({ fair, price }: { fair: FairValueResult; price: number | null }) {
  const c = fair.composite;
  return (
    <Disclosure title="Composite valuation" note={c.available ? `${usd(c.estimate.mid)} · ${signedPct(c.vsPricePct)} vs current price` : "Not available"}>
      {c.available ? (
        <div className="flex flex-wrap gap-x-12 gap-y-4">
          <Figure label="Composite valuation estimate" value={usd(c.estimate.mid)} size="md" />
          <Figure label="Low – high" value={`${usd(c.estimate.low, 0)} – ${usd(c.estimate.high, 0)}`} size="md" />
          <Figure label="Difference from current price" value={signedPct(c.vsPricePct)} color={tone(c.vsPricePct)} size="md" />
        </div>
      ) : (
        <Unavailable reason={`${c.reason} The individual estimates above remain available.`} />
      )}
      <p className="mt-4 max-w-[820px] text-[14px]">
        A two-stage weighted median that combines intrinsic and market-relative methods, so it is <b>not</b> an intrinsic value; the forward DCF above remains the intrinsic estimate. First, the peer methods are reduced to one peer-relative estimate (weighted median using each method&apos;s heuristic weight: 3, 2 or 1 by data quality). Then the category estimates are combined with the category weights below. Low, base and high are each computed the same way. The weights are heuristic preferences, not statistically validated confidence levels, and the low–high span is not a confidence interval.
      </p>
      <table className="research mt-4 max-w-[860px]">
        <thead>
          <tr>
            <th>Category</th>
            <th className="r">Weight</th>
            <th className="r">Low</th>
            <th className="r">Base</th>
            <th className="r">High</th>
          </tr>
        </thead>
        <tbody>
          {c.categories.map((cat) => (
            <tr key={cat.key}>
              <td>
                {cat.label}
                {cat.members ? (
                  <div className="text-[12.5px] muted">
                    {cat.members.map((m) => `${METHOD_LABEL[m.method]} ${usd(m.mid, 0)} (weight ${m.weight})`).join(" · ")}
                  </div>
                ) : null}
              </td>
              <td className="r">{cat.weight}</td>
              <td className="r">{usd(cat.low)}</td>
              <td className="r">{usd(cat.mid)}</td>
              <td className="r">{usd(cat.high)}</td>
            </tr>
          ))}
          {c.missingCategories.map((m) => (
            <tr key={m.key}>
              <td>
                {m.label}
                <div className="text-[12.5px] muted">Left out: {m.reason}</div>
              </td>
              <td className="r muted">—</td>
              <td className="r muted">—</td>
              <td className="r muted">—</td>
              <td className="r muted">—</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-[13px] muted">
        Weighted median: values are sorted, weights are added from the lowest value up, and the value where the running total first passes half of the total weight is taken. If the running total lands exactly on half, the two neighbouring values are averaged. At least two categories are required.
      </p>
      <div className="mt-4 text-[14px] font-medium">Not included</div>
      <ul className="mt-1 space-y-1 text-[14px]">
        {c.excluded.map((x) => (
          <li key={x.method}>
            <span className="font-medium">{x.label}:</span> <span className="muted">{x.reason}</span>
          </li>
        ))}
      </ul>
      {price == null ? null : <span className="sr-only">Current price {usd(price)}</span>}
    </Disclosure>
  );
}

// ─── Additional methods ──────────────────────────────────────────────

const ADDITIONAL_NOTE: Partial<Record<FairValueMethod, string>> = {
  ps_vs_peers: "Peers' price-to-sales (25th / 50th / 75th percentile) × the company's sales per share.",
  pb_vs_peers: "Peers' price-to-book × the company's book value per share. Used only for banks, insurers and utilities.",
  peg: "Fair P/E = expected earnings growth rate (capped at 30), range PEG 0.8–1.5, × forward EPS. Supplementary: not in the composite.",
  fcf_yield: "Free cash flow after stock-based pay ÷ a required yield (risk-free + 3 / 5 / 7 points), zero growth. Supplementary: not in the composite.",
};

function AdditionalMethods({ rows, price }: { rows: FairValueRow[]; price: number | null }) {
  const list = additionalMethods(rows);
  return (
    <div className="overflow-x-auto">
      <table className="research">
        <thead>
          <tr>
            <th>Method</th>
            <th>Category</th>
            <th className="r">Low</th>
            <th className="r">Base</th>
            <th className="r">High</th>
            <th className="r">vs price</th>
          </tr>
        </thead>
        <tbody>
          {list.map((m) => {
            const r = rows.find((x) => x.method === m);
            const e = rowEstimate(r);
            return (
              <tr key={m}>
                <td>
                  {METHOD_LABEL[m]}
                  <div className="max-w-[420px] text-[12.5px] muted">{e ? ADDITIONAL_NOTE[m] : `Not available: ${rowReason(r)}`}</div>
                </td>
                <td className="muted">{CATEGORY_LABEL[METHOD_CATEGORY[m]]}</td>
                <td className="r">{usd(e?.low ?? null)}</td>
                <td className="r">{usd(e?.mid ?? null)}</td>
                <td className="r">{usd(e?.high ?? null)}</td>
                <td className="r" style={{ color: tone(vsPrice(e?.mid ?? null, price)) }}>
                  {signedPct(vsPrice(e?.mid ?? null, price))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ─── Assumptions and methodology ─────────────────────────────────────

function Assumptions({ snapshot, rows }: { snapshot: Snapshot; rows: FairValueRow[] }) {
  const dcf = rows.find((r) => r.method === "dcf_forward")!;
  const d = dcf.inputs;
  const pe = rows.find((r) => r.method === "pe_vs_peers")!;
  const p = pe.inputs;
  const hist = rows.find((r) => r.method === "historical_pe_band")!;
  const h = hist.inputs;
  const peerSymbols = Array.isArray(p.peer_symbols) ? (p.peer_symbols as string[]) : [];
  const peerPe = new Map(snapshot.peers.map((x) => [x.symbol, x.pe]));
  return (
    <div className="space-y-8">
      <div>
        <div className="text-[16px] font-semibold">DCF assumptions</div>
        {num(d.ttm_fcf) != null && num(d.cost_of_equity_base) != null ? (
          <>
            <table className="research mt-2 max-w-[860px]">
              <thead>
                <tr>
                  <th>Assumption</th>
                  <th className="r">Low case</th>
                  <th className="r">Base case</th>
                  <th className="r">High case</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    Starting free cash flow (TTM)
                    <Info text="Operating cash flow − capital expenditures − stock-based compensation, last four quarters. A simplified equity-oriented free cash flow proxy, not textbook FCFE (net borrowing is not included)." />
                    <div className="text-[12.5px] muted">
                      Reported {compactUsd(num(d.ttm_fcf_reported))} − stock-based pay {compactUsd(num(d.ttm_sbc))}
                    </div>
                  </td>
                  <td className="r" colSpan={3}>
                    {compactUsd(num(d.ttm_fcf))}
                  </td>
                </tr>
                <tr>
                  <td>
                    Cash flow growth, years 1–{num(d.early_years) ?? 3}
                    <Info text="25th / 50th / 75th percentile of recent year-over-year revenue growth and analyst growth estimates, limited to −15% … +30%. Fades to terminal growth by year 10." />
                  </td>
                  <td className="r">{pct(d.growth_bear)}</td>
                  <td className="r">{pct(d.growth_base)}</td>
                  <td className="r">{pct(d.growth_bull)}</td>
                </tr>
                <tr>
                  <td>
                    Cost of equity (discount rate)
                    <Info text="CAPM: risk-free rate + beta × 5% equity risk premium, beta at least 0.6, rate at least 8%. The low case adds 1.5 points, the high case subtracts 1 point. The 5% premium and the 8% floor are modelling assumptions." />
                    <div className="text-[12.5px] muted">
                      Risk-free {pct(d.risk_free_rate, 2)} + beta {num(d.beta_used)?.toFixed(2) ?? "—"} × {pct(d.equity_risk_premium, 0)} premium, floor {pct(d.min_discount_rate, 0)}
                    </div>
                  </td>
                  <td className="r">{pct(d.cost_of_equity_low_case)}</td>
                  <td className="r">{pct(d.cost_of_equity_base)}</td>
                  <td className="r">{pct(d.cost_of_equity_high_case)}</td>
                </tr>
                <tr>
                  <td>Terminal growth (after year {num(d.projection_years) ?? 10})</td>
                  <td className="r" colSpan={3}>
                    {pct(d.terminal_growth)} · at least 3 points below the cost of equity
                  </td>
                </tr>
                <tr>
                  <td>Projection period</td>
                  <td className="r" colSpan={3}>
                    {num(d.projection_years) ?? 10} years ({num(d.early_years) ?? 3} at the early rate, then a linear fade)
                  </td>
                </tr>
                <tr>
                  <td>
                    Terminal value
                    <Info text="Gordon growth: final-year cash flow × (1 + terminal growth) ÷ (cost of equity − terminal growth), capped at 25× final-year cash flow." />
                  </td>
                  <td className="r" colSpan={3}>
                    Implied {multiple(num(d.implied_terminal_multiple))} final-year cash flow{d.terminal_capped ? " · capped at 25×" : ""}
                  </td>
                </tr>
                <tr>
                  <td>Diluted shares outstanding</td>
                  <td className="r" colSpan={3}>
                    {compactNum(num(d.shares))}
                  </td>
                </tr>
                <tr>
                  <td>
                    Cash and debt adjustment
                    <Info text="Not applied. The cash flow is after interest paid and includes interest received, so debt is already paid for and the income from cash is already counted. Adding the cash balance as well would double-count part of its value." />
                  </td>
                  <td className="r" colSpan={3}>
                    None · for reference: cash {compactUsd(num(d.balance_sheet_cash))}, net debt {compactUsd(num(d.balance_sheet_net_debt))}
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="mt-2 text-[13px] muted">
              Value per share = present value of 10 years of cash flow + present value of the terminal value, ÷ diluted shares. Stock-based pay is subtracted from cash flow and diluted shares are used, which counts part of the dilution twice; the effect is small and conservative.
            </p>
          </>
        ) : (
          <p className="muted mt-1 text-[14px]">{rowReason(dcf)}</p>
        )}
      </div>

      <div>
        <div className="text-[16px] font-semibold">Peer P/E valuation</div>
        {pe.fair_mid != null ? (
          <>
            <p className="mt-1 text-[14px]">
              Peers&apos; trailing P/E (25th / 50th / 75th percentile: {multiple(num(p.peer_p25))} / {multiple(num(p.peer_p50))} / {multiple(num(p.peer_p75))}) × the company&apos;s trailing twelve-month diluted EPS of {usd(num(p.own_ttm_eps))}. Trailing multiples are applied to trailing earnings, so the two are consistent.
              <span className="muted"> Base: {multiple(num(p.peer_p50))} × {usd(num(p.own_ttm_eps))} = {usd(pe.fair_mid)}.</span>
            </p>
            <table className="research mt-2 max-w-[420px]">
              <thead>
                <tr>
                  <th>Peer</th>
                  <th className="r">Trailing P/E</th>
                </tr>
              </thead>
              <tbody>
                {peerSymbols.map((s) => (
                  <tr key={s}>
                    <td>{s}</td>
                    <td className="r">{multiple(peerPe.get(s) ?? null)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {num(p.peers_dropped_extreme) ? <p className="mt-1 text-[13px] muted">{num(p.peers_dropped_extreme)} peer(s) with extreme multiples were left out.</p> : null}
          </>
        ) : (
          <p className="muted mt-1 text-[14px]">Insufficient comparable company data. {rowReason(pe)}</p>
        )}
        <p className="mt-2 text-[13px] muted">Peers come from the data provider&apos;s industry peer list. At least three peers with valid data are required for any peer method.</p>
      </div>

      <div>
        <div className="text-[16px] font-semibold">Historical P/E valuation</div>
        {hist.fair_mid != null ? (
          <p className="mt-1 text-[14px]">
            The company&apos;s own P/E over {num(h.years_covered)?.toFixed(1) ?? "—"} years (25th / 50th / 75th percentile: {multiple(num(h.pe_p25))} / {multiple(num(h.pe_p50))} / {multiple(num(h.pe_p75))}) × its trailing twelve-month EPS of {usd(num(h.current_ttm_eps))}. Each day&apos;s P/E uses only earnings that had been published by that date. Assumes the company&apos;s past valuation multiples remain relevant.
          </p>
        ) : (
          <p className="muted mt-1 text-[14px]">Unavailable: {rowReason(hist)}</p>
        )}
      </div>

      <div>
        <div className="text-[16px] font-semibold">All ten methods by category</div>
        <ul className="mt-1 space-y-0.5 text-[14px]">
          {(["intrinsic", "relative", "historical", "market"] as const).map((cat) => (
            <li key={cat}>
              <span className="font-medium">{CATEGORY_LABEL[cat]}:</span>{" "}
              <span className="muted">
                {(Object.keys(METHOD_CATEGORY) as FairValueMethod[])
                  .filter((m) => METHOD_CATEGORY[m] === cat)
                  .map((m) => METHOD_LABEL[m])
                  .join(", ")}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
