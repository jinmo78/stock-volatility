"""
장 마감 후 yfinance로 일봉을 수집하고 RSI·볼린저 밴드·ATR을 계산해 Supabase에 upsert합니다.

환경 변수:
  SUPABASE_URL  — Supabase 프로젝트 URL
  SUPABASE_KEY  — service_role 키 (RLS 우회, 쓰기 권한 필요)
"""

from __future__ import annotations

import logging
import os
import sys
from datetime import date
from typing import Any

import pandas as pd
import yfinance as yf
from supabase import Client, create_client
from ta.momentum import RSIIndicator
from ta.volatility import AverageTrueRange, BollingerBands

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger(__name__)

# yfinance 티커·DB symbol 매핑 — 필요 시 종목을 추가·수정하세요.
# 한국 종목: KOSPI → .KS, KOSDAQ → .KQ
WATCHLIST: list[dict[str, str]] = [
    {
        "symbol": "005930",
        "yf_ticker": "005930.KS",
        "name": "삼성전자",
        "market": "KOSPI",
        "sector": "반도체",
        "currency": "KRW",
    },
    {
        "symbol": "000660",
        "yf_ticker": "000660.KS",
        "name": "SK하이닉스",
        "market": "KOSPI",
        "sector": "반도체",
        "currency": "KRW",
    },
    {
        "symbol": "AAPL",
        "yf_ticker": "AAPL",
        "name": "Apple Inc.",
        "market": "NASDAQ",
        "sector": "Technology",
        "currency": "USD",
    },
    {
        "symbol": "NVDA",
        "yf_ticker": "NVDA",
        "name": "NVIDIA Corporation",
        "market": "NASDAQ",
        "sector": "Technology",
        "currency": "USD",
    },
]

FETCH_PERIOD = "6mo"
UPSERT_TRADING_DAYS = 10
RSI_WINDOW = 14
BB_WINDOW = 20
BB_STD = 2
ATR_WINDOW = 14


def get_supabase_client() -> Client:
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_KEY")
    if not url or not key:
        logger.error("SUPABASE_URL, SUPABASE_KEY 환경 변수가 필요합니다.")
        sys.exit(1)
    return create_client(url, key)


def to_optional_float(value: Any, places: int = 4) -> float | None:
    if value is None or pd.isna(value):
        return None
    return round(float(value), places)


def to_optional_int(value: Any) -> int | None:
    if value is None or pd.isna(value):
        return None
    return int(value)


def normalize_ohlcv(df: pd.DataFrame) -> pd.DataFrame:
    if df.empty:
        return df

    if isinstance(df.columns, pd.MultiIndex):
        df.columns = df.columns.droplevel(1)

    df = df.reset_index()
    date_col = "Date" if "Date" in df.columns else df.columns[0]
    df["price_date"] = pd.to_datetime(df[date_col]).dt.date

    rename_map = {
        "Open": "open_price",
        "High": "high_price",
        "Low": "low_price",
        "Close": "close_price",
        "Volume": "volume",
    }
    return df.rename(columns=rename_map)


def add_indicators(df: pd.DataFrame) -> pd.DataFrame:
    if df.empty or "close_price" not in df.columns:
        return df

    close = df["close_price"]
    high = df["high_price"]
    low = df["low_price"]

    df["rsi_14"] = RSIIndicator(close=close, window=RSI_WINDOW).rsi()
    bb = BollingerBands(close=close, window=BB_WINDOW, window_dev=BB_STD)
    df["bb_upper"] = bb.bollinger_hband()
    df["bb_middle"] = bb.bollinger_mavg()
    df["bb_lower"] = bb.bollinger_lband()
    df["atr_14"] = AverageTrueRange(
        high=high, low=low, close=close, window=ATR_WINDOW
    ).average_true_range()

    return df


def fetch_price_history(yf_ticker: str) -> pd.DataFrame:
    logger.info("Downloading %s (%s)", yf_ticker, FETCH_PERIOD)
    raw = yf.download(
        yf_ticker,
        period=FETCH_PERIOD,
        interval="1d",
        progress=False,
        auto_adjust=False,
    )
    df = normalize_ohlcv(raw)
    if df.empty:
        logger.warning("No data returned for %s", yf_ticker)
        return df

    df = add_indicators(df)
    df = df.sort_values("price_date")
    return df.tail(UPSERT_TRADING_DAYS)


def upsert_stock(client: Client, stock: dict[str, str]) -> str:
    payload = {
        "symbol": stock["symbol"],
        "name": stock["name"],
        "market": stock.get("market"),
        "sector": stock.get("sector"),
        "currency": stock.get("currency", "KRW"),
        "is_active": True,
    }
    response = (
        client.table("stocks")
        .upsert(payload, on_conflict="symbol")
        .execute()
    )
    rows = response.data or []
    if not rows:
        lookup = (
            client.table("stocks")
            .select("id")
            .eq("symbol", stock["symbol"])
            .limit(1)
            .execute()
        )
        rows = lookup.data or []

    if not rows:
        raise RuntimeError(f"종목 upsert 후 ID를 찾을 수 없습니다: {stock['symbol']}")

    stock_id = rows[0]["id"]
    logger.info("Stock upserted: %s (%s)", stock["symbol"], stock_id)
    return stock_id


def build_daily_price_rows(stock_id: str, df: pd.DataFrame) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for record in df.to_dict(orient="records"):
        close_price = to_optional_float(record.get("close_price"))
        if close_price is None or close_price <= 0:
            continue

        rows.append(
            {
                "stock_id": stock_id,
                "price_date": record["price_date"].isoformat()
                if isinstance(record["price_date"], date)
                else str(record["price_date"]),
                "open_price": to_optional_float(record.get("open_price")),
                "high_price": to_optional_float(record.get("high_price")),
                "low_price": to_optional_float(record.get("low_price")),
                "close_price": close_price,
                "volume": to_optional_int(record.get("volume")),
                "rsi_14": to_optional_float(record.get("rsi_14")),
                "bb_upper": to_optional_float(record.get("bb_upper")),
                "bb_middle": to_optional_float(record.get("bb_middle")),
                "bb_lower": to_optional_float(record.get("bb_lower")),
                "atr_14": to_optional_float(record.get("atr_14")),
            }
        )
    return rows


def upsert_daily_prices(
    client: Client, stock_symbol: str, rows: list[dict[str, Any]]
) -> None:
    if not rows:
        logger.warning("No daily price rows to upsert for %s", stock_symbol)
        return

    client.table("daily_prices").upsert(
        rows,
        on_conflict="stock_id,price_date",
    ).execute()
    logger.info(
        "Daily prices upserted for %s: %d row(s), latest %s",
        stock_symbol,
        len(rows),
        rows[-1]["price_date"],
    )


def process_stock(client: Client, stock: dict[str, str]) -> None:
    symbol = stock["symbol"]
    yf_ticker = stock["yf_ticker"]

    stock_id = upsert_stock(client, stock)
    df = fetch_price_history(yf_ticker)
    rows = build_daily_price_rows(stock_id, df)
    upsert_daily_prices(client, symbol, rows)


def main() -> None:
    client = get_supabase_client()
    logger.info("Starting fetch for %d symbol(s)", len(WATCHLIST))

    failures: list[str] = []
    for stock in WATCHLIST:
        try:
            process_stock(client, stock)
        except Exception:
            logger.exception("Failed to process %s", stock["symbol"])
            failures.append(stock["symbol"])

    if failures:
        logger.error("Completed with failures: %s", ", ".join(failures))
        sys.exit(1)

    logger.info("All symbols processed successfully")


if __name__ == "__main__":
    main()
