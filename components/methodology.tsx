"use client";

import { useEffect } from "react";

const STEPS = [
  ["Financial data", "Quarterly statements, analyst estimates, five years of daily prices, peers and the Treasury rate from Financial Modeling Prep, one retrieval per ticker."],
  ["Fundamental analysis", "Trailing twelve-month revenue, earnings, free cash flow and balance-sheet figures."],
  ["Valuation models", "Ten methods in four groups: intrinsic (forward DCF, FCF yield), relative (peer P/E, EV/EBITDA, P/S, P/B, PEG), historical (own P/E history) and market expectations (reverse DCF, analyst targets). The forward DCF is the intrinsic estimate."],
  ["Earnings and multiple simulation", "20,000 outcomes of EPS in two years × the P/E paid then, around analyst consensus and the company's P/E history."],
  ["Two-year price distribution", "The median of the simulated prices is the forecast; the 10th / 50th / 90th percentiles are the bear, base and bull cases."],
  ["Risk analysis", "5,000 month-by-month price paths from historical volatility, centred on the median forecast: loss probabilities and drawdowns."],
];

export function Methodology({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Methodology" onClick={onClose}>
      <div className="overlay-panel" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-baseline justify-between">
          <h2 className="text-[24px] font-semibold">Methodology</h2>
          <button type="button" className="btn btn-quiet" onClick={onClose} aria-label="Close methodology">
            Close
          </button>
        </div>
        <ol className="mt-5 space-y-4">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="grid grid-cols-[28px_1fr] gap-2">
              <span className="tnum mt-0.5 flex h-6 w-6 items-center justify-center rounded-full border border-line text-[12px] muted">{i + 1}</span>
              <div>
                <div className="font-medium">{title}</div>
                <p className="muted text-[14px]">{text}</p>
              </div>
            </li>
          ))}
        </ol>
        <h3 className="mt-8 text-[17px] font-semibold">Two simulation models</h3>
        <p className="mt-1 text-[14px]">
          <b>Forecast (fundamentals-driven):</b> uncertainty comes from future earnings and the valuation multiple. <b>Risk (historical volatility):</b> uncertainty comes from the stock&apos;s observed price swings, centred on the forecast median. They answer different questions, so their percentiles and loss probabilities differ.
        </p>
        <h3 className="mt-6 text-[17px] font-semibold">Limitations</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-[14px]">
          <li>Results depend on analyst estimates, provider data quality and modelling assumptions such as the 5% equity risk premium and the 8% minimum discount rate.</li>
          <li>Probabilities are shares of simulated outcomes, not calibrated predictions. No machine learning is used.</li>
          <li>Market data may be delayed; it is not real-time. US-listed equities only.</li>
        </ul>
        <p className="mt-6 text-[13px] muted">Each screen has expandable sections with the detailed assumptions and calculations behind its figures.</p>
      </div>
    </div>
  );
}
