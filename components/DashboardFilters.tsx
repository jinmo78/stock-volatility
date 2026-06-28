"use client";

import { useRouter, useSearchParams } from "next/navigation";
import type { Stock } from "@/lib/database.types";

type DashboardFiltersProps = {
  years: number[];
  stocks: Stock[];
  selectedYear: number;
  selectedSymbol: string;
};

export function DashboardFilters({
  years,
  stocks,
  selectedYear,
  selectedSymbol,
}: DashboardFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function updateFilter(key: "year" | "symbol", value: string) {
    const params = new URLSearchParams(searchParams.toString());

    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }

    const query = params.toString();
    router.push(query ? `/?${query}` : "/");
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <label className="flex flex-col gap-1 text-sm text-zinc-400">
        연도
        <select
          value={selectedYear}
          onChange={(e) => updateFilter("year", e.target.value)}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100 outline-none ring-sky-500/40 focus:ring-2"
        >
          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm text-zinc-400">
        종목
        <select
          value={selectedSymbol}
          onChange={(e) => updateFilter("symbol", e.target.value)}
          className="min-w-[12rem] rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100 outline-none ring-sky-500/40 focus:ring-2"
        >
          <option value="">전체 종목</option>
          {stocks.map((stock) => (
            <option key={stock.id} value={stock.symbol}>
              {stock.name} ({stock.symbol})
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
