import type { DailyPriceWithStock } from "@/lib/database.types";
import type {
  CandlestickPoint,
  ChartTime,
  LinePoint,
  StockChartPayload,
} from "@/lib/chart.types";

function isCompleteCandle(row: DailyPriceWithStock): row is DailyPriceWithStock & {
  open_price: number;
  high_price: number;
  low_price: number;
  close_price: number;
} {
  return (
    row.open_price != null &&
    row.high_price != null &&
    row.low_price != null &&
    row.close_price != null
  );
}

export function buildStockChartPayload(
  rows: DailyPriceWithStock[],
): StockChartPayload {
  const candles: CandlestickPoint[] = [];
  const bollingerUpper: LinePoint[] = [];
  const bollingerMiddle: LinePoint[] = [];
  const bollingerLower: LinePoint[] = [];
  const rsi: LinePoint[] = [];

  const sorted = [...rows].sort((a, b) =>
    a.price_date.localeCompare(b.price_date),
  );

  for (const row of sorted) {
    if (!isCompleteCandle(row)) continue;

    const time = row.price_date as ChartTime;

    candles.push({
      time,
      open: row.open_price,
      high: row.high_price,
      low: row.low_price,
      close: row.close_price,
    });

    if (row.bb_upper != null) {
      bollingerUpper.push({ time, value: row.bb_upper });
    }
    if (row.bb_middle != null) {
      bollingerMiddle.push({ time, value: row.bb_middle });
    }
    if (row.bb_lower != null) {
      bollingerLower.push({ time, value: row.bb_lower });
    }
    if (row.rsi_14 != null) {
      rsi.push({ time, value: row.rsi_14 });
    }
  }

  return {
    candles,
    bollingerUpper,
    bollingerMiddle,
    bollingerLower,
    rsi,
  };
}
