/** Horizon palette, for inline styles where colour carries meaning. */
export const INK = "#172B3A";
export const INK2 = "#64748B";
export const ACCENT = "#176B5B";
export const POS = "#247A54";
export const NEG = "#B85450";
export const LINE = "#E0E5E8";
export const CHART = "#8294A0";

export function usd(v: number | null | undefined, digits = 2): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v < 0 ? "−" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** $2.54T, $94.2B, $512M. */
export function compactUsd(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const abs = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(0)}M`;
  return usd(v, 0);
}

export function compactNum(v: number | null | undefined): string {
  return compactUsd(v).replace("$", "");
}

/** 12.3 → "+12.3%". */
export function signedPct(v: number | null | undefined, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}%`;
}

/** 0.123 → "12%". */
export function share(v: number | null | undefined, digits = 0): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${(v * 100).toFixed(digits)}%`;
}

/** 28.43 → "28.4×". */
export function multiple(v: number | null | undefined, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v.toFixed(digits)}×`;
}

/** Muted red for negative, restrained green for positive, ink otherwise. */
export function tone(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || Math.abs(v) < 1e-9) return INK;
  return v > 0 ? POS : NEG;
}
