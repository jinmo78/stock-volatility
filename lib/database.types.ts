export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      stocks: {
        Row: {
          id: string;
          symbol: string;
          name: string;
          market: string | null;
          sector: string | null;
          currency: string;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
      };
      daily_prices: {
        Row: {
          id: string;
          stock_id: string;
          price_date: string;
          open_price: number | null;
          high_price: number | null;
          low_price: number | null;
          close_price: number;
          volume: number | null;
          rsi_14: number | null;
          bb_upper: number | null;
          bb_middle: number | null;
          bb_lower: number | null;
          atr_14: number | null;
          created_at: string;
        };
      };
      trading_signals: {
        Row: {
          id: string;
          stock_id: string;
          signal_date: string;
          signal_type: "buy" | "sell" | "hold" | "watch";
          strength: number | null;
          title: string;
          description: string | null;
          rsi_14: number | null;
          bb_upper: number | null;
          bb_middle: number | null;
          bb_lower: number | null;
          atr_14: number | null;
          close_price: number | null;
          created_at: string;
          updated_at: string;
        };
      };
    };
  };
};

export type Stock = Database["public"]["Tables"]["stocks"]["Row"];
export type DailyPrice = Database["public"]["Tables"]["daily_prices"]["Row"];
export type TradingSignal = Database["public"]["Tables"]["trading_signals"]["Row"];

export type SignalWithStock = {
  id: string;
  stock_id: string;
  signal_date: string;
  signal_type: "buy" | "sell" | "hold" | "watch";
  strength: number | null;
  title: string;
  description: string | null;
  rsi_14: number | null;
  bb_upper: number | null;
  bb_middle: number | null;
  bb_lower: number | null;
  atr_14: number | null;
  close_price: number | null;
  stocks: Pick<Stock, "symbol" | "name" | "market" | "currency"> | null;
};

export type DailyPriceWithStock = {
  id: string;
  stock_id: string;
  price_date: string;
  open_price: number | null;
  high_price: number | null;
  low_price: number | null;
  close_price: number;
  volume: number | null;
  rsi_14: number | null;
  bb_upper: number | null;
  bb_middle: number | null;
  bb_lower: number | null;
  atr_14: number | null;
  stocks: Pick<Stock, "symbol" | "name" | "market" | "currency"> | null;
};
