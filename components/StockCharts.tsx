"use client";

import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  CrosshairMode,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type Time,
} from "lightweight-charts";
import type { StockChartPayload } from "@/lib/chart.types";

type StockChartsProps = {
  data: StockChartPayload;
};

const CHART_OPTIONS = {
  layout: {
    background: { type: ColorType.Solid, color: "transparent" },
    textColor: "#a1a1aa",
    fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
  },
  grid: {
    vertLines: { color: "rgba(39, 39, 42, 0.8)" },
    horzLines: { color: "rgba(39, 39, 42, 0.8)" },
  },
  crosshair: {
    mode: CrosshairMode.Normal,
    vertLine: { color: "rgba(161, 161, 170, 0.4)" },
    horzLine: { color: "rgba(161, 161, 170, 0.4)" },
  },
  rightPriceScale: {
    borderColor: "rgba(63, 63, 70, 0.8)",
  },
  timeScale: {
    borderColor: "rgba(63, 63, 70, 0.8)",
    timeVisible: true,
    secondsVisible: false,
  },
} as const;

function toSeriesTime(time: string): Time {
  return time as Time;
}

function mapCandles(data: StockChartPayload) {
  return data.candles.map((c) => ({
    time: toSeriesTime(c.time),
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
  }));
}

function mapLine(points: StockChartPayload["rsi"]) {
  return points.map((p) => ({
    time: toSeriesTime(p.time),
    value: p.value,
  }));
}

function syncCharts(source: IChartApi, target: IChartApi) {
  const sourceRange = source.timeScale().getVisibleLogicalRange();
  if (sourceRange) {
    target.timeScale().setVisibleLogicalRange(sourceRange);
  }
}

export function StockCharts({ data }: StockChartsProps) {
  const priceContainerRef = useRef<HTMLDivElement>(null);
  const rsiContainerRef = useRef<HTMLDivElement>(null);
  const priceChartRef = useRef<IChartApi | null>(null);
  const rsiChartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    const priceContainer = priceContainerRef.current;
    const rsiContainer = rsiContainerRef.current;
    if (!priceContainer || !rsiContainer || data.candles.length === 0) {
      return;
    }

    const priceChart = createChart(priceContainer, {
      ...CHART_OPTIONS,
      width: priceContainer.clientWidth,
      height: 380,
    });

    const rsiChart = createChart(rsiContainer, {
      ...CHART_OPTIONS,
      width: rsiContainer.clientWidth,
      height: 180,
    });

    priceChartRef.current = priceChart;
    rsiChartRef.current = rsiChart;

    const candleSeries = priceChart.addSeries(CandlestickSeries, {
      upColor: "#34d399",
      downColor: "#fb7185",
      borderVisible: false,
      wickUpColor: "#34d399",
      wickDownColor: "#fb7185",
    });
    candleSeries.setData(mapCandles(data));

    const upperSeries = priceChart.addSeries(LineSeries, {
      color: "#38bdf8",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    upperSeries.setData(mapLine(data.bollingerUpper));

    const middleSeries = priceChart.addSeries(LineSeries, {
      color: "#a78bfa",
      lineWidth: 1,
      lineStyle: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    middleSeries.setData(mapLine(data.bollingerMiddle));

    const lowerSeries = priceChart.addSeries(LineSeries, {
      color: "#38bdf8",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    lowerSeries.setData(mapLine(data.bollingerLower));

    const rsiSeries: ISeriesApi<"Line"> = rsiChart.addSeries(LineSeries, {
      color: "#fbbf24",
      lineWidth: 2,
      priceLineVisible: false,
    });
    rsiSeries.setData(mapLine(data.rsi));

    rsiSeries.createPriceLine({
      price: 70,
      color: "rgba(251, 113, 133, 0.7)",
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: "과매수",
    });
    rsiSeries.createPriceLine({
      price: 30,
      color: "rgba(52, 211, 153, 0.7)",
      lineWidth: 1,
      lineStyle: 2,
      axisLabelVisible: true,
      title: "과매도",
    });

    rsiChart.priceScale("right").applyOptions({
      scaleMargins: { top: 0.1, bottom: 0.1 },
    });

    priceChart.timeScale().fitContent();
    rsiChart.timeScale().fitContent();
    syncCharts(priceChart, rsiChart);

    const onPriceRangeChange = () => syncCharts(priceChart, rsiChart);
    const onRsiRangeChange = () => syncCharts(rsiChart, priceChart);
    priceChart.timeScale().subscribeVisibleLogicalRangeChange(onPriceRangeChange);
    rsiChart.timeScale().subscribeVisibleLogicalRangeChange(onRsiRangeChange);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = entry.contentRect.width;
        if (entry.target === priceContainer) {
          priceChart.applyOptions({ width });
        }
        if (entry.target === rsiContainer) {
          rsiChart.applyOptions({ width });
        }
      }
    });

    resizeObserver.observe(priceContainer);
    resizeObserver.observe(rsiContainer);

    return () => {
      resizeObserver.disconnect();
      priceChart.timeScale().unsubscribeVisibleLogicalRangeChange(onPriceRangeChange);
      rsiChart.timeScale().unsubscribeVisibleLogicalRangeChange(onRsiRangeChange);
      priceChart.remove();
      rsiChart.remove();
      priceChartRef.current = null;
      rsiChartRef.current = null;
    };
  }, [data]);

  if (data.candles.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-700 px-6 py-16 text-center text-sm text-zinc-500">
        차트를 그릴 가격 데이터가 없습니다.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
        <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-zinc-500">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-sky-400" />
            볼린저 상·하단
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t border-dashed border-violet-400" />
            볼린저 중심
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-sm bg-emerald-400" />
            양봉
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-sm bg-rose-400" />
            음봉
          </span>
        </div>
        <div ref={priceContainerRef} className="w-full" />
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
        <p className="mb-2 text-sm font-medium text-zinc-300">RSI (14)</p>
        <div ref={rsiContainerRef} className="w-full" />
      </div>
    </div>
  );
}
