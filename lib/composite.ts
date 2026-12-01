/**
 * Valuation grouping and the composite valuation estimate (Horizon, owner decisions A and B, 2026-12). PURE.
 *
 * Categories (all ten methods are kept and shown):
 *   Intrinsic valuation   dcf_forward, fcf_yield
 *   Relative valuation    pe_vs_peers, ev_ebitda_vs_peers, ps_vs_peers, pb_vs_peers, peg
 *   Historical valuation  historical_pe_band
 *   Market expectations   dcf_reverse, analyst_range
 *
 * Composite valuation estimate: a two-stage weighted median.
 *   1. Peer-relative category estimate = weighted median of the eligible peer methods
 *      (pe_vs_peers, ev_ebitda_vs_peers, ps_vs_peers, pb_vs_peers) using each method's existing heuristic
 *      weight (high 3, medium 2, low 1).
 *   2. Composite = weighted median of the category estimates:
 *        Intrinsic (forward DCF) 3, Peer-relative 2, Historical (historical P/E) 2.
 *   Low, base and high are each computed the same way, from the methods' lows, bases and highs, then ordered
 *   low ≤ base ≤ high.
 *   A category with no value is left out (never counted as zero). At least two categories are required.
 *   Excluded: analyst targets (12-month horizon, not value today), reverse DCF (same model as the forward DCF),
 *   FCF yield and PEG (supplementary: particularly restrictive assumptions).
 *   The weights are heuristic preferences, not statistically estimated confidence levels.
 *
 * Weighted median (lib/fair-value/aggregate.ts weightedMedian): sort values ascending, add weights until the
 * running total first passes half of the total weight; that value is the median. Tie: when the running total
 * lands exactly on half, the result is the average of that value and the next one.
 */
import { weightedMedian } from "@/lib/fair-value/aggregate";
import { isNum, round2 } from "@/lib/fair-value/math";
import type { Confidence, FairValueMethod, FairValueRow } from "@/lib/fair-value/types";

export type ValuationCategory = "intrinsic" | "relative" | "historical" | "market";

export const METHOD_CATEGORY: Record<FairValueMethod, ValuationCategory> = {
  dcf_forward: "intrinsic",
  fcf_yield: "intrinsic",
  pe_vs_peers: "relative",
  ev_ebitda_vs_peers: "relative",
  ps_vs_peers: "relative",
  pb_vs_peers: "relative",
  peg: "relative",
  historical_pe_band: "historical",
  dcf_reverse: "market",
  analyst_range: "market",
};

export const CATEGORY_LABEL: Record<ValuationCategory, string> = {
  intrinsic: "Intrinsic valuation",
  relative: "Relative valuation",
  historical: "Historical valuation",
  market: "Market expectations",
};

export const METHOD_LABEL: Record<FairValueMethod, string> = {
  dcf_forward: "Forward DCF",
  dcf_reverse: "Reverse DCF",
  pe_vs_peers: "Peer P/E",
  ev_ebitda_vs_peers: "Peer EV/EBITDA",
  ps_vs_peers: "Peer P/S",
  pb_vs_peers: "Peer P/B",
  peg: "PEG",
  fcf_yield: "FCF yield",
  historical_pe_band: "Historical P/E",
  analyst_range: "Analyst price targets",
};

/** Core comparison methods shown on the football field chart. */
export const PRIMARY_METHODS: FairValueMethod[] = ["dcf_forward", "pe_vs_peers", "ev_ebitda_vs_peers", "historical_pe_band"];
/**
 * Sector-specific method promoted to the chart when the existing eligibility rules allow it. P/B is only computed
 * for banks, insurers and utilities (lib/fundamentals/sector.ts), where it is the especially appropriate measure.
 */
export const SECTOR_PROMOTED: FairValueMethod[] = ["pb_vs_peers"];
/** Shown under "Additional valuation methods" when they produced a value. */
export const ADDITIONAL_METHODS: FairValueMethod[] = ["ps_vs_peers", "pb_vs_peers", "peg", "fcf_yield"];

/** Peer methods inside the peer-relative composite category. */
export const PEER_COMPOSITE_METHODS: FairValueMethod[] = ["pe_vs_peers", "ev_ebitda_vs_peers", "ps_vs_peers", "pb_vs_peers"];

export const METHOD_WEIGHT: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };

export type CompositeCategory = "intrinsic" | "peer" | "historical";
export const COMPOSITE_CATEGORY_WEIGHT: Record<CompositeCategory, number> = { intrinsic: 3, peer: 2, historical: 2 };
export const COMPOSITE_CATEGORY_LABEL: Record<CompositeCategory, string> = {
  intrinsic: "Intrinsic valuation (forward DCF)",
  peer: "Peer-relative valuation",
  historical: "Historical valuation (historical P/E)",
};
export const MIN_COMPOSITE_CATEGORIES = 2;

/** Why a method is never in the composite (shown in the composite section). */
export const COMPOSITE_EXCLUDED_REASON: Partial<Record<FairValueMethod, string>> = {
  analyst_range: "A 12-month price expectation, not a value today: different time horizon.",
  dcf_reverse: "Derived from the same model as the forward DCF; it shows the growth priced in, not a separate value.",
  fcf_yield: "Supplementary: assumes zero growth forever, so it understates any growing company.",
  peg: "Supplementary: assumes a fair P/E equal to the growth rate, a rule of thumb rather than a valuation.",
};

export interface Estimate {
  low: number | null;
  mid: number | null;
  high: number | null;
}

export interface PeerMember {
  method: FairValueMethod;
  low: number | null;
  mid: number;
  high: number | null;
  confidence: Confidence;
  weight: number;
}

export interface CompositeCategoryResult extends Estimate {
  key: CompositeCategory;
  label: string;
  weight: number;
  /** Peer category only: the methods inside it. */
  members?: PeerMember[];
}

export interface CompositeResult {
  available: boolean;
  /** Why no composite, when unavailable. */
  reason: string | null;
  estimate: Estimate;
  /** (base / price) − 1, %. */
  vsPricePct: number | null;
  categories: CompositeCategoryResult[];
  /** Categories with no value (left out, not counted as zero). */
  missingCategories: { key: CompositeCategory; label: string; reason: string }[];
  excluded: { method: FairValueMethod; label: string; reason: string }[];
}

const rowOf = (rows: FairValueRow[], m: FairValueMethod) => rows.find((r) => r.method === m);

/** A row's value, or the reason it has none. */
export function rowEstimate(row: FairValueRow | undefined): Estimate | null {
  return row && isNum(row.fair_mid) ? { low: row.fair_low, mid: row.fair_mid, high: row.fair_high } : null;
}

export function rowReason(row: FairValueRow | undefined): string {
  if (!row) return "Not computed.";
  const r = row.inputs?.excluded_reason;
  return typeof r === "string" && r ? r : row.notes ?? "Unavailable for this company.";
}

function order(e: Estimate): Estimate {
  let { low, high } = e;
  const { mid } = e;
  if (isNum(mid)) {
    if (isNum(low) && low > mid) low = mid;
    if (isNum(high) && high < mid) high = mid;
  }
  return { low: isNum(low) ? round2(low) : null, mid: isNum(mid) ? round2(mid) : null, high: isNum(high) ? round2(high) : null };
}

/** Weighted median of low / mid / high across weighted estimates (each side on its own). */
export function weightedEstimate(points: { e: Estimate; w: number }[]): Estimate {
  const side = (k: keyof Estimate) =>
    weightedMedian(points.filter((p) => isNum(p.e[k])).map((p) => ({ v: p.e[k] as number, w: p.w })));
  return order({ low: side("low"), mid: side("mid"), high: side("high") });
}

export function computeComposite(rows: FairValueRow[], currentPrice: number | null): CompositeResult {
  const categories: CompositeCategoryResult[] = [];
  const missing: CompositeResult["missingCategories"] = [];

  const dcf = rowEstimate(rowOf(rows, "dcf_forward"));
  if (dcf) categories.push({ key: "intrinsic", label: COMPOSITE_CATEGORY_LABEL.intrinsic, weight: COMPOSITE_CATEGORY_WEIGHT.intrinsic, ...order(dcf) });
  else missing.push({ key: "intrinsic", label: COMPOSITE_CATEGORY_LABEL.intrinsic, reason: rowReason(rowOf(rows, "dcf_forward")) });

  const members: PeerMember[] = [];
  for (const m of PEER_COMPOSITE_METHODS) {
    const row = rowOf(rows, m);
    if (row && isNum(row.fair_mid)) {
      members.push({ method: m, low: row.fair_low, mid: row.fair_mid, high: row.fair_high, confidence: row.confidence, weight: METHOD_WEIGHT[row.confidence] });
    }
  }
  if (members.length) {
    const peer = weightedEstimate(members.map((p) => ({ e: { low: p.low, mid: p.mid, high: p.high }, w: p.weight })));
    categories.push({ key: "peer", label: COMPOSITE_CATEGORY_LABEL.peer, weight: COMPOSITE_CATEGORY_WEIGHT.peer, ...peer, members });
  } else {
    missing.push({ key: "peer", label: COMPOSITE_CATEGORY_LABEL.peer, reason: "No peer method produced a value (fewer than three usable peers, or not applicable to this sector)." });
  }

  const hist = rowEstimate(rowOf(rows, "historical_pe_band"));
  if (hist) categories.push({ key: "historical", label: COMPOSITE_CATEGORY_LABEL.historical, weight: COMPOSITE_CATEGORY_WEIGHT.historical, ...order(hist) });
  else missing.push({ key: "historical", label: COMPOSITE_CATEGORY_LABEL.historical, reason: rowReason(rowOf(rows, "historical_pe_band")) });

  const excluded = (Object.keys(COMPOSITE_EXCLUDED_REASON) as FairValueMethod[]).map((m) => ({
    method: m,
    label: METHOD_LABEL[m],
    reason: COMPOSITE_EXCLUDED_REASON[m]!,
  }));

  if (categories.length < MIN_COMPOSITE_CATEGORIES) {
    return {
      available: false,
      reason: `A composite needs at least ${MIN_COMPOSITE_CATEGORIES} valuation categories with a value; ${categories.length} available.`,
      estimate: { low: null, mid: null, high: null },
      vsPricePct: null,
      categories,
      missingCategories: missing,
      excluded,
    };
  }
  const estimate = weightedEstimate(categories.map((c) => ({ e: c, w: c.weight })));
  const vsPricePct = isNum(estimate.mid) && currentPrice != null && currentPrice > 0 ? (estimate.mid / currentPrice - 1) * 100 : null;
  return { available: true, reason: null, estimate, vsPricePct, categories, missingCategories: missing, excluded };
}

/** Which methods go on the football field chart, in display order. */
export function primaryMethods(rows: FairValueRow[]): FairValueMethod[] {
  const out = PRIMARY_METHODS.filter((m) => rowEstimate(rowOf(rows, m)));
  for (const m of SECTOR_PROMOTED) if (rowEstimate(rowOf(rows, m)) && !out.includes(m)) out.push(m);
  return out;
}

/** Methods for the "Additional valuation methods" section: applicable and not already on the chart. */
export function additionalMethods(rows: FairValueRow[]): FairValueMethod[] {
  const shown = new Set(primaryMethods(rows));
  return ADDITIONAL_METHODS.filter((m) => !shown.has(m));
}
