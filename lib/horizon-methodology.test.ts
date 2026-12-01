/** Tests for the Horizon methodology corrections (DCF cash treatment, risk-model calibration). */
import { describe, expect, it } from "vitest";

import { fairValue, toComputeInputs } from "./analyze";
import { dcfForward, dcfReverse } from "./fair-value/methods/dcf";
import { fcfYield } from "./fair-value/methods/fcf-yield";
import { simulateRisk } from "./risk";
import { sampleSnapshot } from "./sample";

const NOW = new Date("2026-11-30T15:00:00Z");

describe("DCF cash treatment", () => {
  it("does not add balance-sheet cash to the forward DCF, the reverse DCF or the FCF yield value", () => {
    const s = sampleSnapshot(NOW);
    const base = toComputeInputs(s)!;
    const rich = toComputeInputs({ ...s, quarters: s.quarters.map((q, i) => (i === 0 ? { ...q, cash: (q.cash ?? 0) + 50e9 } : q)) })!;
    expect(dcfForward(rich).mid).toBe(dcfForward(base).mid);
    expect(dcfReverse(rich).inputs.implied_growth_rate).toBe(dcfReverse(base).inputs.implied_growth_rate);
    expect(fcfYield(rich).mid).toBe(fcfYield(base).mid);
    expect(dcfForward(rich).inputs.cash_added).toBe(0);
    expect(dcfForward(rich).inputs.balance_sheet_cash).toBeGreaterThan(dcfForward(base).inputs.balance_sheet_cash as number);
  });

  it("labels and records the discount rate as the cost of equity, with its assumptions", () => {
    const fv = fairValue(sampleSnapshot(NOW))!;
    const dcf = fv.rows.find((r) => r.method === "dcf_forward")!;
    expect(dcf.inputs).toHaveProperty("cost_of_equity_base");
    expect(dcf.inputs).not.toHaveProperty("wacc_base");
    expect(dcf.inputs.equity_risk_premium).toBe(0.05);
    expect(dcf.inputs.min_discount_rate).toBe(0.08);
    expect((dcf.inputs.cost_of_equity_base as number) - (dcf.inputs.terminal_growth as number)).toBeGreaterThanOrEqual(0.03);
  });
});

describe("historical-volatility risk model calibration", () => {
  it("puts the median terminal price on the anchor (log-price drift, no volatility adjustment needed)", () => {
    for (const [spot, anchor, vol] of [
      [100, 150, 0.3],
      [100, 80, 0.5],
      [354, 382.71, 0.25],
    ] as const) {
      const r = simulateRisk({ spot, target: anchor, vol, n: 20_000 });
      expect(r.terminal.p50 / anchor).toBeCloseTo(1, 1);
      expect(Math.abs(r.terminal.p50 / anchor - 1)).toBeLessThan(0.02);
    }
  });

  it("measures drawdown from the running peak, not from the starting price", () => {
    const r = simulateRisk({ spot: 100, target: 200, vol: 0.4 });
    // Paths that end far above the start still have drawdowns along the way.
    expect(r.medianMaxDrawdown).toBeGreaterThan(0);
    expect(r.probBelowToday).toBeLessThan(r.medianMaxDrawdown + 1);
    // The chart shows the middle 98 % of outcomes; the tails are left out, not piled into the end bins.
    const shown = r.terminalBins.reduce((a, b) => a + b.count, 0);
    expect(shown / r.paths).toBeGreaterThan(0.97);
    expect(shown / r.paths).toBeLessThan(0.99);
  });
});
