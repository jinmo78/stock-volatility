/** lightweight-charts BusinessDay string (YYYY-MM-DD) */
export type ChartTime = string;

export interface CandlestickPoint {
  time: ChartTime;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface LinePoint {
  time: ChartTime;
  value: number;
}

export interface StockChartPayload {
  candles: CandlestickPoint[];
  bollingerUpper: LinePoint[];
  bollingerMiddle: LinePoint[];
  bollingerLower: LinePoint[];
  rsi: LinePoint[];
}

export interface StockChartMeta {
  symbol: string;
  name: string;
  market: string | null;
  currency: string;
}
