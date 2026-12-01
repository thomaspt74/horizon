/**
 * POST /api/pull  { symbol }  →  { ok: true, snapshot } | { ok: false, error, code }
 *
 * Pulls one symbol live from the data provider. Nothing is stored. The key
 * stays on the server. Symbol DEMO returns the built-in sample company and
 * makes no provider call.
 */
import { NextResponse } from "next/server";

import { pullSnapshot } from "@/lib/pull";
import { SAMPLE_SYMBOL, sampleSnapshot } from "@/lib/sample";

export const dynamic = "force-dynamic";

const SYMBOL_RE = /^[A-Z0-9][A-Z0-9.\-]{0,9}$/;

export async function POST(req: Request) {
  let symbol = "";
  try {
    const body = (await req.json()) as { symbol?: unknown };
    symbol = typeof body.symbol === "string" ? body.symbol.trim().toUpperCase() : "";
  } catch {
    // fall through to the validation message
  }
  if (!SYMBOL_RE.test(symbol)) {
    return fail("invalid_symbol", "Enter a valid stock ticker, for example AAPL.", 400);
  }
  if (symbol === SAMPLE_SYMBOL) return NextResponse.json({ ok: true, snapshot: sampleSnapshot() });

  const apiKey = process.env.FMP_API_KEY?.trim();
  // Configuration details stay in the server log, never on screen.
  if (!apiKey) {
    console.error("[pull] FMP_API_KEY is not set");
    return fail("live_unavailable", "Live market data is not available right now. You can still explore the demo company.", 503);
  }
  try {
    const snapshot = await pullSnapshot(symbol, apiKey);
    if (snapshot.quarters.length === 0 && snapshot.priceHistory.length === 0) {
      const all = snapshot.errors.join(" ");
      if (/\b429\b/.test(all)) return fail("rate_limited", "The data provider's request limit has been reached. Please wait a minute and try again.", 429);
      if (/\b(401|403)\b/.test(all)) {
        console.error(`[pull] provider refused the key: ${all}`);
        return fail("live_unavailable", "Live market data is not available right now. You can still explore the demo company.", 503);
      }
      return fail("not_found", `No market data was found for ${symbol}. Check the ticker symbol.`, 404);
    }
    return NextResponse.json({ ok: true, snapshot });
  } catch (err) {
    console.error(`[pull] ${symbol}: ${err instanceof Error ? err.message : String(err)}`);
    return fail("provider_error", "The data provider could not be reached. Please try again in a moment.", 502);
  }
}

function fail(code: string, error: string, status: number) {
  return NextResponse.json({ ok: false, code, error }, { status });
}
