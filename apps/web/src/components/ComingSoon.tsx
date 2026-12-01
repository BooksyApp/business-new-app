import type { CSSProperties, ReactNode } from "react";
import { t } from "@/i18n";

/** What is closed: card payment, paid promotion, the wallet, or any other admin-switched feature. */
export type ComingSoonKind = "payment" | "promotion" | "wallet" | "feature";

export const comingSoonText = (kind: ComingSoonKind) => t(`comingSoon.${kind}` as const);

/** Small "Tezliklə" pill. */
export function ComingSoonBadge({ style }: { style?: CSSProperties }) {
  return (
    <span
      style={{ display: "inline-block", padding: "2px 10px", borderRadius: 999, background: "#ede9fe", color: "#5b3fd1", font: "700 12px system-ui,sans-serif", ...style }}
    >
      {t("comingSoon.badge")}
    </span>
  );
}

/** Badge plus the one-line explanation. */
export function ComingSoonNote({ kind }: { kind: ComingSoonKind }) {
  return (
    <div role="status" style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 14, background: "#f5f3ff", color: "#3b2a8a", font: "600 14px system-ui,sans-serif" }}>
      <ComingSoonBadge />
      <span>{comingSoonText(kind)}</span>
    </div>
  );
}

/** Wraps a feature entry: stays visible, dimmed and not clickable (aria-disabled) while `off`, with the note above it. */
export function ComingSoonGate({ off, kind, children }: { off: boolean; kind: ComingSoonKind; children: ReactNode }) {
  if (!off) return <>{children}</>;
  return (
    <div>
      <ComingSoonNote kind={kind} />
      <div aria-disabled="true" style={{ opacity: 0.6, pointerEvents: "none", userSelect: "none" }}>
        {children}
      </div>
    </div>
  );
}
