import type { DailyPriceWithStock } from "@/lib/database.types";
import {
  bbPosition,
  formatDate,
  formatNumber,
  formatPrice,
  rsiStatus,
} from "@/lib/format";

type StockTableProps = {
  rows: DailyPriceWithStock[];
  year: number;
  symbol?: string;
};

function ToneBadge({
  label,
  tone,
}: {
  label: string;
  tone: "buy" | "sell" | "neutral";
}) {
  const styles = {
    buy: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
    sell: "bg-rose-500/15 text-rose-300 ring-rose-500/30",
    neutral: "bg-zinc-500/15 text-zinc-300 ring-zinc-500/30",
  } as const;

  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${styles[tone]}`}
    >
      {label}
    </span>
  );
}

export function StockTable({ rows, year, symbol }: StockTableProps) {
  const title = symbol
    ? `${year}년 · ${symbol} 일별 지표`
    : `${year}년 · 전체 종목 일별 지표`;

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 backdrop-blur">
      <div className="border-b border-zinc-800 px-6 py-4">
        <h2 className="text-lg font-semibold text-zinc-50">{title}</h2>
        <p className="mt-1 text-sm text-zinc-500">
          RSI(14), 볼린저 밴드, ATR(14) 기준 최신 데이터
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="px-6 py-12 text-center text-sm text-zinc-500">
          선택한 조건에 해당하는 데이터가 없습니다.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-zinc-950/50 text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-4 py-3 font-medium">날짜</th>
                <th className="px-4 py-3 font-medium">종목</th>
                <th className="px-4 py-3 font-medium">시장</th>
                <th className="px-4 py-3 font-medium text-right">종가</th>
                <th className="px-4 py-3 font-medium text-right">RSI</th>
                <th className="px-4 py-3 font-medium">RSI 상태</th>
                <th className="px-4 py-3 font-medium text-right">BB 상단</th>
                <th className="px-4 py-3 font-medium text-right">BB 하단</th>
                <th className="px-4 py-3 font-medium">밴드 위치</th>
                <th className="px-4 py-3 font-medium text-right">ATR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {rows.map((row) => {
                const stock = row.stocks;
                const currency = stock?.currency ?? "KRW";
                const rsi = rsiStatus(row.rsi_14);
                const bb = bbPosition(
                  row.close_price,
                  row.bb_upper,
                  row.bb_lower,
                );

                return (
                  <tr
                    key={row.id}
                    className="transition hover:bg-zinc-800/30"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-zinc-300">
                      {formatDate(row.price_date)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-zinc-100">
                        {stock?.name ?? "—"}
                      </div>
                      <a
                        href={`/stock/${stock?.symbol}`}
                        className="text-xs text-sky-400/80 transition hover:text-sky-300"
                      >
                        {stock?.symbol}
                      </a>
                    </td>
                    <td className="px-4 py-3 text-zinc-400">
                      {stock?.market ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-zinc-100">
                      {formatPrice(row.close_price, currency)}
                    </td>
                    <td className="px-4 py-3 text-right text-zinc-300">
                      {formatNumber(row.rsi_14)}
                    </td>
                    <td className="px-4 py-3">
                      <ToneBadge label={rsi.label} tone={rsi.tone} />
                    </td>
                    <td className="px-4 py-3 text-right text-zinc-400">
                      {formatPrice(row.bb_upper, currency)}
                    </td>
                    <td className="px-4 py-3 text-right text-zinc-400">
                      {formatPrice(row.bb_lower, currency)}
                    </td>
                    <td className="px-4 py-3">
                      <ToneBadge label={bb.label} tone={bb.tone} />
                    </td>
                    <td className="px-4 py-3 text-right text-zinc-300">
                      {formatNumber(row.atr_14)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
