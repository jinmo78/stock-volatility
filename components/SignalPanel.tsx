import type { SignalWithStock } from "@/lib/database.types";
import {
  formatDate,
  formatNumber,
  formatPrice,
} from "@/lib/format";

type SignalPanelProps = {
  title: string;
  subtitle: string;
  accent: "sell" | "buy";
  signals: SignalWithStock[];
  emptyMessage: string;
};

const accentStyles = {
  sell: {
    border: "border-rose-500/30",
    glow: "from-rose-500/10 to-transparent",
    badge: "bg-rose-500/15 text-rose-300 ring-rose-500/30",
    dot: "bg-rose-400",
  },
  buy: {
    border: "border-emerald-500/30",
    glow: "from-emerald-500/10 to-transparent",
    badge: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
    dot: "bg-emerald-400",
  },
} as const;

export function SignalPanel({
  title,
  subtitle,
  accent,
  signals,
  emptyMessage,
}: SignalPanelProps) {
  const styles = accentStyles[accent];

  return (
    <section
      className={`relative overflow-hidden rounded-2xl border bg-zinc-900/70 p-6 backdrop-blur ${styles.border}`}
    >
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b ${styles.glow}`}
      />
      <header className="relative mb-5">
        <div className="mb-2 flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${styles.dot}`} />
          <p className="text-sm font-medium text-zinc-400">{subtitle}</p>
        </div>
        <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
          {title}
        </h2>
      </header>

      {signals.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-700/80 px-4 py-8 text-center text-sm text-zinc-500">
          {emptyMessage}
        </p>
      ) : (
        <ul className="relative space-y-3">
          {signals.map((signal) => {
            const stock = signal.stocks;
            const currency = stock?.currency ?? "KRW";

            return (
              <li
                key={signal.id}
                className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4 transition hover:border-zinc-700"
              >
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-zinc-100">
                      {stock?.name ?? "—"}{" "}
                      <span className="text-zinc-500">({stock?.symbol})</span>
                    </p>
                    <p className="mt-1 text-sm text-zinc-400">{signal.title}</p>
                  </div>
                  {signal.strength != null && (
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${styles.badge}`}
                    >
                      {formatNumber(signal.strength, 0)}%
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
                  <span>{formatDate(signal.signal_date)}</span>
                  <span>RSI {formatNumber(signal.rsi_14)}</span>
                  <span>{formatPrice(signal.close_price, currency)}</span>
                </div>
                {signal.description && (
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                    {signal.description}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
