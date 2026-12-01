"use client";

import { useMemo, useState, type MouseEvent } from "react";

import { ACCENT, CHART, INK, INK2, NEG, signedPct, tone, usd } from "./format";

const GRID = "#EDF0F2";
const FONT = "var(--font-inter), ui-sans-serif, system-ui, sans-serif";
const AX = { fill: INK2, fontSize: 12, fontFamily: FONT } as const;

export function niceTicks(lo: number, hi: number, count = 5): number[] {
  const span = hi - lo;
  if (!(span > 0)) return [lo];
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toFixed(10)));
  return out;
}

const tickUsd = (v: number, span: number) => (span < 20 ? `$${v.toFixed(2)}` : `$${Math.round(v).toLocaleString("en-US")}`);

/** Position of the pointer as a fraction of the SVG width. */
function pointerFrac(e: MouseEvent<SVGSVGElement>): number {
  const r = e.currentTarget.getBoundingClientRect();
  return r.width > 0 ? (e.clientX - r.left) / r.width : 0;
}

// ─── Share price ─────────────────────────────────────────────────────

type Range = "1Y" | "3Y" | "5Y";
const RANGE_YEARS: Record<Range, number> = { "1Y": 1, "3Y": 3, "5Y": 5 };

/** Daily closes with 1Y / 3Y / 5Y views of the same retrieved data (no extra requests) and a hover readout. */
export function PriceChart({ history }: { history: { d: string; close: number }[] }) {
  const [range, setRange] = useState<Range>("5Y");
  const [hover, setHover] = useState<number | null>(null);
  const data = useMemo(() => {
    if (!history.length) return history;
    const last = Date.parse(history[history.length - 1]!.d);
    const cutoff = last - RANGE_YEARS[range] * 365.25 * 86_400_000;
    return history.filter((p) => Date.parse(p.d) >= cutoff);
  }, [history, range]);

  if (history.length < 2) return <p className="muted text-sm">No price history is available.</p>;
  const W = 1000, H = 340, L = 64, R = 16, T = 16, B = 34;
  const closes = data.map((p) => p.close);
  const lo = Math.min(...closes), hi = Math.max(...closes);
  const pad = (hi - lo) * 0.08 || hi * 0.05 || 1;
  const y0 = Math.max(0, lo - pad), y1 = hi + pad;
  const X = (i: number) => L + (i / Math.max(1, data.length - 1)) * (W - L - R);
  const Y = (v: number) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const path = data.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(p.close).toFixed(1)}`).join("");
  const first = data[0]!, lastP = data[data.length - 1]!;
  const change = (lastP.close / first.close - 1) * 100;

  // x labels: years for 3Y / 5Y, quarters' months for 1Y
  const xLabels: { i: number; text: string }[] = [];
  if (range === "1Y") {
    let prev = "";
    data.forEach((p, i) => {
      const ym = p.d.slice(0, 7);
      const m = Number(p.d.slice(5, 7));
      if (ym !== prev && [1, 4, 7, 10].includes(m)) xLabels.push({ i, text: new Date(p.d + "T00:00:00Z").toLocaleString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" }) });
      prev = ym;
    });
  } else {
    let prev = data[0]!.d.slice(0, 4);
    data.forEach((p, i) => {
      const y = p.d.slice(0, 4);
      if (y !== prev) xLabels.push({ i, text: y });
      prev = y;
    });
  }
  const h = hover != null ? data[hover] : null;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <div className="label">
          Daily close, split-adjusted ·{" "}
          <span className="tnum" style={{ color: tone(change) }}>
            {signedPct(change)}
          </span>{" "}
          over {range === "1Y" ? "1 year" : `${RANGE_YEARS[range]} years`}
        </div>
        <div className="seg" role="group" aria-label="Time range">
          {(["1Y", "3Y", "5Y"] as Range[]).map((r) => (
            <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>
              {r}
            </button>
          ))}
        </div>
      </div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full"
          role="img"
          aria-label={`Share price, last ${RANGE_YEARS[range]} years`}
          onMouseMove={(e) => {
            const x = pointerFrac(e) * W;
            const i = Math.round(((x - L) / (W - L - R)) * (data.length - 1));
            setHover(Math.max(0, Math.min(data.length - 1, i)));
          }}
          onMouseLeave={() => setHover(null)}
        >
          {niceTicks(y0, y1, 5).map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke={GRID} />
              <text x={L - 8} y={Y(v) + 4} textAnchor="end" {...AX}>
                {tickUsd(v, y1 - y0)}
              </text>
            </g>
          ))}
          {xLabels.map((l) => (
            <text key={l.i} x={X(l.i)} y={H - 10} textAnchor="middle" {...AX}>
              {l.text}
            </text>
          ))}
          <text x={8} y={T + 2} {...AX} fontSize={11} transform={`rotate(-90 8 ${T + 2})`} textAnchor="end">
            Share price (USD)
          </text>
          <path d={path} fill="none" stroke={ACCENT} strokeWidth={1.6} strokeLinejoin="round" />
          {h && hover != null ? (
            <g>
              <line x1={X(hover)} x2={X(hover)} y1={T} y2={H - B} stroke={CHART} strokeDasharray="3 3" />
              <circle cx={X(hover)} cy={Y(h.close)} r={3.5} fill={ACCENT} stroke="#fff" strokeWidth={1.5} />
            </g>
          ) : null}
        </svg>
        {h && hover != null ? (
          <div className="chart-tip tnum" style={{ left: `${(X(hover) / W) * 100}%`, top: `${(Y(h.close) / H) * 100}%` }}>
            <span className="muted">{new Date(h.d + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</span>{" "}
            <span className="font-medium">{usd(h.close)}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ─── Quarterly bars ──────────────────────────────────────────────────

export interface QuarterDatum {
  label: string;
  value: number | null;
  /** Change vs the same quarter a year earlier, %. */
  yoy: number | null;
}

/** Eight quarters as bars from a zero baseline, with year-over-year change under each quarter. */
export function QuarterBars({ data, format, ariaLabel }: { data: QuarterDatum[]; format: (v: number) => string; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const vals = data.map((d) => d.value).filter((v): v is number => v != null);
  if (vals.length === 0) return <p className="muted text-sm">Not available.</p>;
  const W = 500, H = 230, L = 8, R = 8, T = 22, B = 46;
  const max = Math.max(0, ...vals), min = Math.min(0, ...vals);
  const span = max - min || 1;
  const Y = (v: number) => T + ((max - v) / span) * (H - T - B);
  const slot = (W - L - R) / data.length;
  const bw = Math.min(34, slot * 0.56);
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
        <line x1={L} x2={W - R} y1={Y(0)} y2={Y(0)} stroke="#cfd7dc" />
        {data.map((d, i) => {
          const cx = L + slot * (i + 0.5);
          const v = d.value;
          const top = v == null ? Y(0) : Math.min(Y(v), Y(0));
          const hgt = v == null ? 0 : Math.abs(Y(v) - Y(0));
          const latest = i === data.length - 1;
          return (
            <g key={d.label} onMouseEnter={() => setHover(i)}>
              <rect x={cx - slot / 2} y={T - 18} width={slot} height={H - T + 18} fill="transparent" />
              {v != null ? <rect x={cx - bw / 2} y={top} width={bw} height={Math.max(1, hgt)} rx={2} fill={v < 0 ? NEG : latest ? ACCENT : "#9cb8b1"} /> : null}
              <text x={cx} y={v != null && v < 0 ? Y(v) + 14 : top - 6} textAnchor="middle" {...AX} fontSize={11} fill={INK}>
                {v == null ? "—" : format(v)}
              </text>
              <text x={cx} y={H - 26} textAnchor="middle" {...AX} fontSize={11}>
                {d.label}
              </text>
              <text x={cx} y={H - 10} textAnchor="middle" {...AX} fontSize={11} fill={d.yoy == null ? INK2 : tone(d.yoy)}>
                {d.yoy == null ? "" : signedPct(d.yoy, 0)}
              </text>
            </g>
          );
        })}
      </svg>
      {hover != null && data[hover] ? (
        <div className="chart-tip tnum" style={{ left: `${((L + slot * (hover + 0.5)) / W) * 100}%`, top: "12%" }}>
          <span className="muted">{data[hover]!.label}</span> <span className="font-medium">{data[hover]!.value == null ? "—" : format(data[hover]!.value!)}</span>
          {data[hover]!.yoy != null ? <span className="muted"> · {signedPct(data[hover]!.yoy)} vs a year earlier</span> : null}
        </div>
      ) : null}
    </div>
  );
}

// ─── Distribution of simulated prices ────────────────────────────────

export interface DistMarker {
  value: number;
  label: string;
  color: string;
  dashed?: boolean;
}

/**
 * Histogram of simulated terminal prices. Bars below today's price are shaded muted red, the rest teal.
 * Vertical axis = number of simulated outcomes in each price bin (frequency).
 */
export function DistributionChart({ bins, spot, markers, ariaLabel, height = 300 }: { bins: { lo: number; hi: number; count: number }[]; spot: number | null; markers: DistMarker[]; ariaLabel: string; height?: number }) {
  if (!bins.length) return null;
  const W = 1000, H = height, L = 64, R = 16, T = 48, B = 48;
  const lo = bins[0]!.lo, hi = bins[bins.length - 1]!.hi;
  const max = Math.max(...bins.map((b) => b.count), 1);
  const X = (v: number) => L + ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (W - L - R);
  const Y = (c: number) => T + (1 - c / max) * (H - T - B);
  // Labels on up to three rows so neighbours never overlap.
  const sorted = [...markers].filter((m) => Number.isFinite(m.value)).sort((a, b) => a.value - b.value);
  const rows: number[] = [];
  const placed = sorted.map((m) => {
    const text = `${m.label} ${usd(m.value, 0)}`;
    const x = X(m.value);
    const w = text.length * 7 + 10;
    const right = x + w > W - R;
    const start = right ? x - w : x;
    let row = 0;
    while (rows[row] != null && start < rows[row]!) row++;
    rows[row] = start + w;
    return { ...m, text, x, right, row: Math.min(row, 2) };
  });
  const yt = niceTicks(0, max, 4);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={ariaLabel}>
      {yt.map((c) => (
        <g key={c}>
          <line x1={L} x2={W - R} y1={Y(c)} y2={Y(c)} stroke={GRID} />
          <text x={L - 8} y={Y(c) + 4} textAnchor="end" {...AX}>
            {c.toLocaleString("en-US")}
          </text>
        </g>
      ))}
      {bins.map((b, i) => {
        const below = spot != null && (b.lo + b.hi) / 2 < spot;
        return <rect key={i} x={X(b.lo) + 0.5} y={Y(b.count)} width={Math.max(0.5, X(b.hi) - X(b.lo) - 1)} height={Y(0) - Y(b.count)} fill={below ? NEG : ACCENT} opacity={below ? 0.32 : 0.36} />;
      })}
      {placed.map((m) => (
        <g key={m.label}>
          <line x1={m.x} x2={m.x} y1={8 + m.row * 15 + 4} y2={Y(0)} stroke={m.color} strokeWidth={1.2} strokeDasharray={m.dashed ? "4 3" : undefined} />
          <text x={m.right ? m.x - 5 : m.x + 5} y={8 + m.row * 15 + 9} textAnchor={m.right ? "end" : "start"} {...AX} fill={m.color} fontWeight={500}>
            {m.text}
          </text>
        </g>
      ))}
      {niceTicks(lo, hi, 7).map((v) => (
        <text key={v} x={X(v)} y={H - 26} textAnchor="middle" {...AX}>
          {tickUsd(v, hi - lo)}
        </text>
      ))}
      <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" {...AX}>
        Simulated share price in two years
      </text>
      <text x={14} y={(T + H - B) / 2} textAnchor="middle" {...AX} transform={`rotate(-90 14 ${(T + H - B) / 2})`}>
        Number of simulated outcomes
      </text>
    </svg>
  );
}

// ─── Fan chart ───────────────────────────────────────────────────────

export interface FanDatum {
  month: number;
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
}

/**
 * Month-by-month percentiles of simulated prices: central 80 % band (10th–90th), central 50 % band (25th–75th),
 * the pointwise median, and today's price. Every value comes from the simulated paths at that month.
 */
export function FanChart({ fan, spot }: { fan: FanDatum[]; spot: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 1000, H = 380, L = 64, R = 130, T = 16, B = 46;
  const lo = Math.min(...fan.map((f) => f.p10), spot);
  const hi = Math.max(...fan.map((f) => f.p90), spot);
  const pad = (hi - lo) * 0.06;
  const y0 = Math.max(0, lo - pad), y1 = hi + pad;
  const last = fan[fan.length - 1]!;
  const X = (m: number) => L + (m / last.month) * (W - L - R);
  const Y = (v: number) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const band = (a: keyof FanDatum, b: keyof FanDatum) =>
    fan.map((f, i) => `${i ? "L" : "M"}${X(f.month).toFixed(1)},${Y(f[b]).toFixed(1)}`).join("") +
    [...fan].reverse().map((f) => `L${X(f.month).toFixed(1)},${Y(f[a]).toFixed(1)}`).join("") +
    "Z";
  const line = fan.map((f, i) => `${i ? "L" : "M"}${X(f.month).toFixed(1)},${Y(f.p50).toFixed(1)}`).join("");
  const endLabels = [
    { v: last.p90, t: `90th ${usd(last.p90, 0)}`, c: INK2 },
    { v: last.p75, t: `75th ${usd(last.p75, 0)}`, c: INK2 },
    { v: last.p50, t: `Median ${usd(last.p50, 0)}`, c: ACCENT },
    { v: last.p25, t: `25th ${usd(last.p25, 0)}`, c: INK2 },
    { v: last.p10, t: `10th ${usd(last.p10, 0)}`, c: INK2 },
  ];
  // keep end labels at least 15px apart
  let prevY = -Infinity;
  const labelY = endLabels.map((l) => {
    const y = Math.max(Y(l.v) + 4, prevY + 15);
    prevY = y;
    return y;
  });
  const h = hover != null ? fan[hover] : null;
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label="Simulated price range, month by month, over the next 24 months"
        onMouseMove={(e) => {
          const x = pointerFrac(e) * W;
          const m = Math.round(((x - L) / (W - L - R)) * last.month);
          const i = fan.findIndex((f) => f.month === Math.max(0, Math.min(last.month, m)));
          setHover(i >= 0 ? i : null);
        }}
        onMouseLeave={() => setHover(null)}
      >
        {niceTicks(y0, y1, 5).map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke={GRID} />
            <text x={L - 8} y={Y(v) + 4} textAnchor="end" {...AX}>
              {tickUsd(v, y1 - y0)}
            </text>
          </g>
        ))}
        {[0, 3, 6, 9, 12, 15, 18, 21, 24].filter((m) => m <= last.month).map((m) => (
          <text key={m} x={X(m)} y={H - 24} textAnchor="middle" {...AX}>
            {m === 0 ? "Today" : `${m}`}
          </text>
        ))}
        <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" {...AX}>
          Months from today
        </text>
        <text x={14} y={(T + H - B) / 2} textAnchor="middle" {...AX} transform={`rotate(-90 14 ${(T + H - B) / 2})`}>
          Share price (USD)
        </text>
        <path d={band("p10", "p90")} fill={ACCENT} opacity={0.1} />
        <path d={band("p25", "p75")} fill={ACCENT} opacity={0.2} />
        <path d={line} fill="none" stroke={ACCENT} strokeWidth={2} />
        <line x1={L} x2={W - R} y1={Y(spot)} y2={Y(spot)} stroke={INK} strokeWidth={1} strokeDasharray="4 4" opacity={0.6} />
        {endLabels.map((l, k) => (
          <text key={l.t} x={X(last.month) + 8} y={labelY[k]} {...AX} fill={l.c} fontWeight={l.c === ACCENT ? 600 : 400}>
            {l.t}
          </text>
        ))}
        {h ? <line x1={X(h.month)} x2={X(h.month)} y1={T} y2={H - B} stroke={CHART} strokeDasharray="3 3" /> : null}
      </svg>
      {h ? (
        <div className="chart-tip tnum" style={{ left: `${(X(h.month) / W) * 100}%`, top: `${(Y(h.p90) / H) * 100}%` }}>
          <div className="muted">{h.month === 0 ? "Today" : `Month ${h.month}`}</div>
          <div>
            Median <span className="font-medium">{usd(h.p50, 0)}</span>
          </div>
          <div className="muted">
            50% band {usd(h.p25, 0)}–{usd(h.p75, 0)} · 80% band {usd(h.p10, 0)}–{usd(h.p90, 0)}
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ─── Football field ──────────────────────────────────────────────────

export interface FieldRow {
  label: string;
  sub?: string;
  low: number | null;
  mid: number;
  high: number | null;
}

/** Valuation ranges as horizontal bars (low to high) with the central estimate marked, against today's price. */
export function FootballField({ rows, price }: { rows: FieldRow[]; price: number | null }) {
  if (!rows.length) return null;
  const W = 1000, rowH = 46, T = 34, B = 30, L = 200, R = 210;
  const H = T + rows.length * rowH + B;
  const vals = rows.flatMap((r) => [r.low ?? r.mid, r.mid, r.high ?? r.mid]);
  if (price != null) vals.push(price);
  const lo0 = Math.min(...vals), hi0 = Math.max(...vals);
  const pad = (hi0 - lo0) * 0.06 || hi0 * 0.05 || 1;
  const lo = Math.max(0, lo0 - pad), hi = hi0 + pad;
  const X = (v: number) => L + ((v - lo) / (hi - lo)) * (W - L - R);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Valuation ranges by method compared with the current share price">
      {niceTicks(lo, hi, 6).map((v) => (
        <g key={v}>
          <line x1={X(v)} x2={X(v)} y1={T - 6} y2={H - B} stroke={GRID} />
          <text x={X(v)} y={H - 10} textAnchor="middle" {...AX}>
            {tickUsd(v, hi - lo)}
          </text>
        </g>
      ))}
      <text x={W - R + 12} y={T - 12} {...AX} fontSize={11}>
        Low – high · central estimate
      </text>
      {rows.map((r, i) => {
        const cy = T + i * rowH + rowH / 2;
        const a = r.low ?? r.mid, b = r.high ?? r.mid;
        return (
          <g key={r.label}>
            <text x={0} y={cy - (r.sub ? 2 : -4)} {...AX} fontSize={14} fill={INK} fontWeight={500}>
              {r.label}
            </text>
            {r.sub ? (
              <text x={0} y={cy + 14} {...AX} fontSize={12}>
                {r.sub}
              </text>
            ) : null}
            <rect x={X(a)} y={cy - 6} width={Math.max(2, X(b) - X(a))} height={12} rx={2} fill="#cfe1dc" stroke="#9cc0b7" strokeWidth={0.8} />
            <line x1={X(r.mid)} x2={X(r.mid)} y1={cy - 10} y2={cy + 10} stroke={ACCENT} strokeWidth={2.5} />
            <text x={W - R + 12} y={cy + 4} {...AX} fill={INK} className="tnum">
              {usd(a, 0)} – {usd(b, 0)} · <tspan fontWeight={600}>{usd(r.mid, 2)}</tspan>
            </text>
          </g>
        );
      })}
      {price != null ? (
        <g>
          <line x1={X(price)} x2={X(price)} y1={T - 8} y2={H - B} stroke={INK} strokeWidth={1.2} strokeDasharray="4 3" />
          {/* Keep the label inside the plot area: near an edge, align it to the line instead of centring it,
              so it never runs into the "Low – high · central estimate" column on the right. */}
          <text
            x={X(price)}
            y={T - 14}
            textAnchor={X(price) > W - R - 90 ? "end" : X(price) < L + 90 ? "start" : "middle"}
            {...AX}
            fill={INK}
            fontWeight={500}
          >
            Current price {usd(price, 2)}
          </text>
        </g>
      ) : null}
    </svg>
  );
}

