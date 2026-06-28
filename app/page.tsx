import { Suspense } from "react";
import { DashboardFilters } from "@/components/DashboardFilters";
import { SignalPanel } from "@/components/SignalPanel";
import { StockTable } from "@/components/StockTable";
import {
  fetchAvailableYears,
  fetchBuySignals,
  fetchDailyPrices,
  fetchSellSignals,
  fetchStocks,
} from "@/lib/data";

type PageProps = {
  searchParams: Promise<{
    year?: string;
    symbol?: string;
  }>;
};

function parseYear(value: string | undefined, fallback: number) {
  const year = Number(value);
  return Number.isInteger(year) && year >= 2000 && year <= 2100
    ? year
    : fallback;
}

export default async function Home({ searchParams }: PageProps) {
  const params = await searchParams;
  const currentYear = new Date().getFullYear();
  const selectedYear = parseYear(params.year, currentYear);
  const selectedSymbol = params.symbol?.trim() ?? "";

  const years = await fetchAvailableYears();
  const resolvedYear = years.includes(selectedYear)
    ? selectedYear
    : (years[0] ?? currentYear);

  const [sellSignals, buySignals, stocks, dailyPrices] = await Promise.all([
    fetchSellSignals(),
    fetchBuySignals(),
    fetchStocks(),
    fetchDailyPrices(resolvedYear, selectedSymbol || undefined),
  ]);

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-sky-400/80">
          Volatility Dashboard
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
          주식 변동성 분석
        </h1>
        <p className="max-w-2xl text-zinc-400">
          RSI, 볼린저 밴드, ATR 기반 매매 시그널과 종목별 일별 지표를 한눈에
          확인합니다.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <SignalPanel
          title="고점 매도 추천 종목"
          subtitle="Sell Signals"
          accent="sell"
          signals={sellSignals}
          emptyMessage="현재 매도 추천 시그널이 없습니다."
        />
        <SignalPanel
          title="저점 매수 추천 종목"
          subtitle="Buy Signals"
          accent="buy"
          signals={buySignals}
          emptyMessage="현재 매수 추천 시그널이 없습니다."
        />
      </div>

      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-lg font-semibold text-zinc-50">
              종목별 지표 테이블
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              연도와 종목을 선택해 일별 지표를 조회하세요.
            </p>
          </div>
          <Suspense
            fallback={
              <div className="h-16 w-64 animate-pulse rounded-lg bg-zinc-800/60" />
            }
          >
            <DashboardFilters
              years={years}
              stocks={stocks}
              selectedYear={resolvedYear}
              selectedSymbol={selectedSymbol}
            />
          </Suspense>
        </div>

        <StockTable
          rows={dailyPrices}
          year={resolvedYear}
          symbol={selectedSymbol || undefined}
        />
      </section>
    </div>
  );
}
