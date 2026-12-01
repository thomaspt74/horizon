import { describe, expect, it } from "vitest";

import { fairValue } from "./analyze";
import { additionalMethods, computeComposite, primaryMethods, weightedEstimate } from "./composite";
import type { FairValueRow } from "./fair-value/types";
import { sampleSnapshot } from "./sample";

const row = (method: FairValueRow["method"], low: number | null, mid: number | null, high: number | null, confidence: FairValueRow["confidence"] = "high"): FairValueRow => ({
  symbol: "T",
  method,
  fair_low: low,
  fair_mid: mid,
  fair_high: high,
  current_price: 100,
  discount_pct_to_mid: null,
  confidence,
  inputs: mid == null ? { excluded_reason: "not applicable" } : {},
  notes: null,
});

describe("weightedEstimate (weighted median)", () => {
  it("takes the value where the running weight first passes half", () => {
    // weights 3, 2, 2 → total 7, half 3.5: running 3 (at 100) then 5 (at 120) → 120
    const e = weightedEstimate([
      { e: { low: 90, mid: 100, high: 110 }, w: 3 },
      { e: { low: 110, mid: 120, high: 130 }, w: 2 },
      { e: { low: 130, mid: 140, high: 150 }, w: 2 },
    ]);
    expect(e).toEqual({ low: 110, mid: 120, high: 130 });
  });

  it("averages the two neighbours on an exact tie", () => {
    const e = weightedEstimate([
      { e: { low: 90, mid: 100, high: 110 }, w: 2 },
      { e: { low: 110, mid: 120, high: 130 }, w: 2 },
    ]);
    expect(e.mid).toBe(110);
  });
});

describe("computeComposite", () => {
  it("weights the categories 3 / 2 / 2 and makes the peer category one vote", () => {
    const rows = [
      row("dcf_forward", 80, 100, 120),
      // Four peer methods: alone they would outvote the DCF; as one category they cannot.
      row("pe_vs_peers", 190, 200, 210, "high"),
      row("ev_ebitda_vs_peers", 180, 190, 200, "medium"),
      row("ps_vs_peers", 170, 180, 190, "low"),
      row("pb_vs_peers", null, null, null),
      row("historical_pe_band", 90, 110, 130),
      row("analyst_range", 500, 600, 700),
      row("dcf_reverse", 80, 100, 120),
      row("fcf_yield", 10, 20, 30),
      row("peg", 900, 1000, 1100),
    ];
    const c = computeComposite(rows, 100);
    expect(c.available).toBe(true);
    const peer = c.categories.find((x) => x.key === "peer")!;
    // peer weighted median: weights 3 (200), 2 (190), 1 (180) → total 6, half 3 → exactly 3 at 180+190? sorted 180(1),190(2),200(3): running 1, 3 → tie → (190+200)/2
    expect(peer.mid).toBe(195);
    expect(peer.members!.map((m) => m.method)).toEqual(["pe_vs_peers", "ev_ebitda_vs_peers", "ps_vs_peers"]);
    // categories: 100 (3), 110 (2), 195 (2) → total 7, half 3.5 → running 3, 5 → 110
    expect(c.estimate.mid).toBe(110);
    expect(c.vsPricePct).toBeCloseTo(10, 10);
    // analyst targets, reverse DCF, FCF yield and PEG never move it
    expect(c.excluded.map((x) => x.method).sort()).toEqual(["analyst_range", "dcf_reverse", "fcf_yield", "peg"]);
  });

  it("needs at least two categories, and never counts a missing one as zero", () => {
    const only = computeComposite([row("dcf_forward", 80, 100, 120), row("historical_pe_band", null, null, null)], 100);
    expect(only.available).toBe(false);
    expect(only.estimate.mid).toBeNull();
    expect(only.missingCategories.map((m) => m.key)).toEqual(["peer", "historical"]);
    const two = computeComposite([row("dcf_forward", 80, 100, 120), row("historical_pe_band", 140, 150, 160)], 100);
    expect(two.available).toBe(true);
    // weights 3 and 2: half 2.5 → 100
    expect(two.estimate.mid).toBe(100);
  });
});

describe("chart grouping", () => {
  it("puts DCF, peer P/E, EV/EBITDA and historical P/E on the chart and the rest under additional methods", () => {
    const fv = fairValue(sampleSnapshot(new Date("2026-11-30T15:00:00Z")))!;
    expect(primaryMethods(fv.rows)).toEqual(["dcf_forward", "pe_vs_peers", "ev_ebitda_vs_peers", "historical_pe_band"]);
    expect(additionalMethods(fv.rows)).toEqual(["ps_vs_peers", "pb_vs_peers", "peg", "fcf_yield"]);
  });

  it("promotes P/B to the chart when the sector rules allow it (banks)", () => {
    const s = sampleSnapshot(new Date("2026-11-30T15:00:00Z"));
    s.live = { ...s.live, sector: "Financial Services", industry: "Banks - Regional" };
    const fv = fairValue(s)!;
    const primary = primaryMethods(fv.rows);
    expect(primary).toContain("pb_vs_peers");
    expect(primary).not.toContain("dcf_forward"); // DCF is switched off for banks
    expect(additionalMethods(fv.rows)).not.toContain("pb_vs_peers");
  });
});
