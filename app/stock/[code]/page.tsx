import Link from "next/link";
import { notFound } from "next/navigation";
import { StockCharts } from "@/components/StockCharts";
import { buildStockChartPayload } from "@/lib/chart";
import {
  fetchRecentDailyPrices,
  fetchStockBySymbol,
} from "@/lib/data";
import { formatPrice } from "@/lib/format";

type PageProps = {
  params: Promise<{ code: string }>;
};

export default async function StockDetailPage({ params }: PageProps) {
  const { code } = await params;
  const raw = decodeURIComponent(code).trim();
  const symbol = /^[A-Za-z]+$/.test(raw) ? raw.toUpperCase() : raw;

  const stock = await fetchStockBySymbol(symbol);
  if (!stock) {
    notFound();
  }

  const dailyPrices = await fetchRecentDailyPrices(stock.symbol, 60);
  const chartData = buildStockChartPayload(dailyPrices);
  const latest = dailyPrices.at(-1);

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
      <header className="space-y-4">
        <Link
          href="/"
          className="inline-flex text-sm text-zinc-500 transition hover:text-zinc-300"
        >
          ← 대시보드로 돌아가기
        </Link>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.2em] text-sky-400/80">
              {stock.market ?? "—"} · {stock.symbol}
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-50">
              {stock.name}
            </h1>
            {stock.sector && (
              <p className="mt-1 text-sm text-zinc-500">{stock.sector}</p>
            )}
          </div>

          {latest && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3 text-right">
              <p className="text-xs text-zinc-500">최근 종가</p>
              <p className="text-2xl font-semibold text-zinc-50">
                {formatPrice(latest.close_price, stock.currency)}
              </p>
              <p className="text-xs text-zinc-500">{latest.price_date}</p>
            </div>
          )}
        </div>
      </header>

      <StockCharts data={chartData} />
    </div>
  );
}
