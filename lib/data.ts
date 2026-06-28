import { createServerClient } from "@/lib/supabase/server";
import type {
  DailyPriceWithStock,
  SignalWithStock,
  Stock,
} from "@/lib/database.types";

const SIGNAL_SELECT = `
  id,
  stock_id,
  signal_date,
  signal_type,
  strength,
  title,
  description,
  rsi_14,
  bb_upper,
  bb_middle,
  bb_lower,
  atr_14,
  close_price,
  stocks ( symbol, name, market, currency )
`;

const PRICE_SELECT = `
  id,
  stock_id,
  price_date,
  open_price,
  high_price,
  low_price,
  close_price,
  volume,
  rsi_14,
  bb_upper,
  bb_middle,
  bb_lower,
  atr_14,
  stocks ( symbol, name, market, currency )
`;

export async function fetchSellSignals(limit = 6): Promise<SignalWithStock[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("trading_signals")
    .select(SIGNAL_SELECT)
    .eq("signal_type", "sell")
    .order("signal_date", { ascending: false })
    .order("strength", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data ?? []) as unknown as SignalWithStock[];
}

export async function fetchBuySignals(limit = 6): Promise<SignalWithStock[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("trading_signals")
    .select(SIGNAL_SELECT)
    .eq("signal_type", "buy")
    .order("signal_date", { ascending: false })
    .order("strength", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data ?? []) as unknown as SignalWithStock[];
}

export async function fetchStocks(): Promise<Stock[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("stocks")
    .select("id, symbol, name, market, sector, currency, is_active")
    .eq("is_active", true)
    .order("symbol");

  if (error) throw error;
  return (data ?? []) as Stock[];
}

export async function fetchDailyPrices(
  year: number,
  symbol?: string,
): Promise<DailyPriceWithStock[]> {
  const supabase = createServerClient();
  const start = `${year}-01-01`;
  const end = `${year}-12-31`;

  let query = supabase
    .from("daily_prices")
    .select(PRICE_SELECT)
    .gte("price_date", start)
    .lte("price_date", end)
    .order("price_date", { ascending: false });

  if (symbol) {
    const { data: stock } = await supabase
      .from("stocks")
      .select("id")
      .eq("symbol", symbol)
      .maybeSingle();

    if (!stock) return [];
    query = query.eq("stock_id", stock.id);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as DailyPriceWithStock[];
}

export async function fetchAvailableYears(): Promise<number[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("daily_prices")
    .select("price_date")
    .order("price_date", { ascending: false })
    .limit(500);

  if (error) throw error;

  const years = new Set<number>();
  for (const row of data ?? []) {
    years.add(new Date(row.price_date).getFullYear());
  }

  if (years.size === 0) {
    years.add(new Date().getFullYear());
  }

  return [...years].sort((a, b) => b - a);
}

export async function fetchStockBySymbol(symbol: string): Promise<Stock | null> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("stocks")
    .select("id, symbol, name, market, sector, currency, is_active, created_at, updated_at")
    .eq("symbol", symbol)
    .maybeSingle();

  if (error) throw error;
  return (data ?? null) as Stock | null;
}

export async function fetchRecentDailyPrices(
  symbol: string,
  days = 60,
): Promise<DailyPriceWithStock[]> {
  const supabase = createServerClient();
  const { data: stock } = await supabase
    .from("stocks")
    .select("id")
    .eq("symbol", symbol)
    .maybeSingle();

  if (!stock) return [];

  const { data, error } = await supabase
    .from("daily_prices")
    .select(PRICE_SELECT)
    .eq("stock_id", stock.id)
    .order("price_date", { ascending: false })
    .limit(days);

  if (error) throw error;

  const rows = (data ?? []) as unknown as DailyPriceWithStock[];
  return rows.sort((a, b) => a.price_date.localeCompare(b.price_date));
}
