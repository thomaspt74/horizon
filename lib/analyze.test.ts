import { describe, expect, it } from "vitest";

import { annualizedPct, defaultInputs, fairValue, inputFacts, keyMetrics, realizedVol, runForecast, threeMonthAverage, toComputeInputs, validateInputs, MIN_PEERS } from "./analyze";
import { sampleSnapshot } from "./sample";

const NOW = new Date("2026-11-30T15:00:00Z");
const snap = () => sampleSnapshot(NOW);

describe("fairValue", () => {
  it("runs all ten methods and builds the composite from three categories", () => {
    const fv = fairValue(snap())!;
    expect(fv.rows).toHaveLength(10);
    expect(fv.composite.available).toBe(true);
    expect(fv.composite.categories.map((c) => c.key)).toEqual(["intrinsic", "peer", "historical"]);
    const e = fv.composite.estimate;
    expect(e.low!).toBeLessThanOrEqual(e.mid!);
    expect(e.high!).toBeGreaterThanOrEqual(e.mid!);
    // P/B is for financials and utilities only.
    expect(fv.rows.find((r) => r.method === "pb_vs_peers")!.fair_mid).toBeNull();
  });

  it("gives the peer methods no peers when fewer than the minimum came back", () => {
    const s = snap();
    s.peers = s.peers.slice(0, MIN_PEERS - 1);
    expect(toComputeInputs(s)!.peers).toEqual([]);
    expect(fairValue(s)!.rows.find((r) => r.method === "pe_vs_peers")!.fair_mid).toBeNull();
  });

  it("is not calculated when the snapshot cannot be valued in US dollars", () => {
    const s = snap();
    s.unsupported = "No exchange rate for TWD.";
    expect(fairValue(s)).toBeNull();
    const f = runForecast(s, null, defaultInputs(s, null));
    expect(f.outlook.ok).toBe(false);
    expect(f.median).toBeNull();
  });
});

describe("defaultInputs", () => {
  it("reads EPS one and two years out and both P/E ranges", () => {
    const s = snap();
    const inp = defaultInputs(s, fairValue(s));
    expect(inp.eps1).toBeGreaterThan(0);
    expect(inp.eps2!).toBeGreaterThan(inp.eps1!);
    expect(inp.ownPe!.p25).toBeLessThanOrEqual(inp.ownPe!.p50);
    expect(inp.peerPe!.p50).toBeLessThanOrEqual(inp.peerPe!.p75);
    expect(inp.anchorPrice).toBeCloseTo(threeMonthAverage(s)!, 2);
    const facts = inputFacts(s, inp);
    expect(facts.fromFiscalYears).toBe(true);
    expect(facts.revenueGrowthPoints).toHaveLength(8);
  });

  it("falls back to next-year EPS and the growth rate without fiscal-year estimates", () => {
    const s = snap();
    s.epsByFy = null;
    const inp = defaultInputs(s, fairValue(s));
    expect(inp.eps1).toBe(5.65);
    expect(inp.eps2).toBeCloseTo(5.65 * 1.18, 3);
    expect(inputFacts(s, inp).fromFiscalYears).toBe(false);
  });
});

describe("runForecast", () => {
  it("gives bear < base < bull, the median as the forecast, and the risk model anchored to it", () => {
    const s = snap();
    const fv = fairValue(s);
    const f = runForecast(s, fv, defaultInputs(s, fv));
    if (!f.outlook.ok) throw new Error(f.outlook.reason);
    const [bear, base, bull] = f.outlook.scenarios.map((x) => x.price);
    expect(bear!).toBeLessThan(base!);
    expect(base!).toBeLessThan(bull!);
    expect(f.median).toBe(f.outlook.simulation!.p50);
    expect(base).toBe(f.median);
    // Model B's median terminal price lands on Model A's median (sampling error only).
    expect(f.risk!.terminal.p50 / f.median!).toBeCloseTo(1, 1);
    expect(f.volSource).toBe("realized");
    expect(f.vol).toBeCloseTo(realizedVol(s)!, 10);
    expect(f.edited).toBe(false);
    expect(f.risk!.fan).toHaveLength(25);
  });

  it("is repeatable: same inputs, same numbers", () => {
    const s = snap();
    const fv = fairValue(s);
    const a = runForecast(s, fv, defaultInputs(s, fv));
    const b = runForecast(s, fv, defaultInputs(s, fv));
    expect(a.median).toEqual(b.median);
    expect(a.risk).toEqual(b.risk);
  });

  it("moves the median up when the two-year EPS is raised, and marks the result as edited", () => {
    const s = snap();
    const fv = fairValue(s);
    const inp = defaultInputs(s, fv);
    const before = runForecast(s, fv, inp);
    const after = runForecast(s, fv, { ...inp, eps2: inp.eps2! * 1.2 });
    expect(after.edited).toBe(true);
    expect(after.median!).toBeGreaterThan(before.median!);
  });

  it("gives the same answer from the two typed EPS values as from the fiscal-year estimates they were read from", () => {
    const s = snap();
    const fv = fairValue(s);
    const inp = defaultInputs(s, fv);
    const fromEstimates = runForecast(s, fv, inp);
    // Same numbers, but forced down the typed (two-point) route by dropping the fiscal-year path.
    const typed = runForecast({ ...s, epsByFy: null, analyst: { ...s.analyst!, forward_eps: inp.eps1 } }, fv, inp);
    expect(typed.median! / fromEstimates.median!).toBeCloseTo(1, 2);
  });

  it("uses peers, then today's P/E, when a P/E range is cleared", () => {
    const s = snap();
    const fv = fairValue(s);
    const inp = defaultInputs(s, fv);
    const noOwn = runForecast(s, fv, { ...inp, ownPe: null });
    const neither = runForecast(s, fv, { ...inp, ownPe: null, peerPe: null });
    if (!noOwn.outlook.ok || !neither.outlook.ok) throw new Error("expected an outlook");
    expect(noOwn.outlook.multipleSource).toBe("peers");
    expect(neither.outlook.multipleSource).toBe("trailing_pe");
  });

  it("reports why there is no forecast when earnings estimates are missing", () => {
    const s = snap();
    s.epsByFy = null;
    s.analyst = { ...s.analyst!, forward_eps: null };
    const fv = fairValue(s);
    const f = runForecast(s, fv, defaultInputs(s, fv));
    expect(f.outlook.ok).toBe(false);
    expect(f.risk).toBeNull();
  });

  it("falls back to the default volatility with too little price history", () => {
    const s = snap();
    s.priceHistory = s.priceHistory.slice(-10);
    const fv = fairValue(s);
    const f = runForecast(s, fv, defaultInputs(s, fv));
    expect(f.volSource).toBe("default");
    expect(f.vol).toBe(0.4);
  });
});

describe("validateInputs", () => {
  it("refuses zero or negative EPS and out-of-order P/E ranges instead of fabricating a forecast", () => {
    const s = snap();
    const inp = defaultInputs(s, fairValue(s));
    expect(validateInputs(inp)).toEqual([]);
    expect(validateInputs({ ...inp, eps2: -1 }).length).toBe(1);
    expect(validateInputs({ ...inp, ownPe: { p25: 30, p50: 20, p75: 40 } })[0]).toMatch(/low ≤ typical ≤ high/);
    const f = runForecast(s, fairValue(s), { ...inp, eps1: 0 });
    expect(f.outlook.ok).toBe(false);
    expect(f.median).toBeNull();
    expect(f.risk).toBeNull();
  });
});

describe("annualizedPct", () => {
  it("is (future / current)^(1/2) − 1", () => {
    expect(annualizedPct(121, 100)).toBeCloseTo(10, 10);
    expect(annualizedPct(81, 100)).toBeCloseTo(-10, 10);
    expect(annualizedPct(null, 100)).toBeNull();
  });
});

describe("keyMetrics", () => {
  it("sums the last four quarters and compares with the four before", () => {
    const s = snap();
    const k = keyMetrics(s);
    const q = s.quarters;
    const rev = q.slice(0, 4).reduce((a, x) => a + x.revenue!, 0);
    const prev = q.slice(4, 8).reduce((a, x) => a + x.revenue!, 0);
    expect(k.revenue.value).toBeCloseTo(rev, 0);
    expect(k.revenue.yoyPct).toBeCloseTo((rev / prev - 1) * 100, 6);
    expect(k.netDebt).toBeCloseTo(q[0]!.total_debt! - q[0]!.cash!, 0);
    expect(k.trailingPe).toBeCloseTo(s.live.market_cap! / q.slice(0, 4).reduce((a, x) => a + x.net_income!, 0), 6);
  });

  it("shows no growth rate when the earlier figure is zero or negative", () => {
    const s = snap();
    for (const x of s.quarters.slice(4, 8)) x.free_cash_flow = -1;
    expect(keyMetrics(s).freeCashFlow.yoyPct).toBeNull();
  });
});
