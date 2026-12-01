import type { ReactNode } from "react";

import { INK } from "./format";

/** Collapsible section (native <details>, so it works without script and with the keyboard). */
export function Disclosure({ title, note, open, children }: { title: string; note?: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <details className="disclosure" open={open}>
      <summary>
        {title}
        {note ? <span className="summary-note">{note}</span> : null}
      </summary>
      <div className="disclosure-body">{children}</div>
    </details>
  );
}

/** Small "i" marker with a short explanation on hover or focus. */
export function Info({ text }: { text: string }) {
  return (
    <span className="info" tabIndex={0} aria-label={text}>
      i<span className="tip" role="tooltip">{text}</span>
    </span>
  );
}

export function PageIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-7">
      <h2 className="text-[28px] font-semibold tracking-[-0.01em]">{title}</h2>
      {children ? <p className="muted mt-1 max-w-[760px] text-[15px]">{children}</p> : null}
    </header>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="text-[19px] font-semibold">{children}</h3>
      {aside ? <div className="label">{aside}</div> : null}
    </div>
  );
}

/** A labelled figure. size "lg" for primary figures, "md" for secondary. */
export function Figure({ label, value, sub, color, size = "md", info }: { label: ReactNode; value: ReactNode; sub?: ReactNode; color?: string; size?: "lg" | "md" | "sm"; info?: string }) {
  const cls = size === "lg" ? "text-[36px] font-semibold leading-tight" : size === "md" ? "text-[23px] font-semibold leading-tight" : "text-[18px] font-medium leading-tight";
  return (
    <div>
      <div className="label">
        {label}
        {info ? <Info text={info} /> : null}
      </div>
      <div className={`tnum mt-1 ${cls}`} style={{ color: color ?? INK }}>
        {value}
      </div>
      {sub ? <div className="tnum mt-0.5 text-[13px] muted">{sub}</div> : null}
    </div>
  );
}

/** One line saying a result could not be produced, and why. */
export function Unavailable({ title, reason }: { title?: string; reason: string }) {
  return (
    <div className="rounded-md border border-line bg-white px-4 py-3 text-[14px]">
      {title ? <span className="font-medium">{title}. </span> : null}
      <span className="muted">{reason}</span>
    </div>
  );
}
