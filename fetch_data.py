"""
장 마감 후 yfinance로 일봉을 수집하고 RSI·볼린저 밴드·ATR을 계산해 Supabase에 upsert합니다.
동일 지표로 trading_signals(매수/매도/관찰/중립)도 자동 생성합니다.

환경 변수:
  SUPABASE_URL  — Supabase 프로젝트 URL
  SUPABASE_KEY  — service_role 키 (RLS 우회, 쓰기 권한 필요)
"""

from __future__ import annotations

import logging
import os
import socket
import sys
from datetime import date
from typing import Any, Literal
from urllib.parse import urlparse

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

# trading_signals 생성 임계값
RSI_OVERSOLD = 30
RSI_WEAK = 40
RSI_STRONG = 60
RSI_OVERBOUGHT = 70
BB_NEAR_BAND_RATIO = 0.15
SIGNAL_MIN_STRENGTH = 50
WATCH_MIN_STRENGTH = 30
ATR_SPIKE_RATIO = 1.2

SignalType = Literal["buy", "sell", "hold", "watch"]


def assert_supabase_host_resolves(url: str) -> None:
    host = urlparse(url.strip()).hostname
    if not host:
        logger.error("SUPABASE_URL이 올바른 주소가 아닙니다.")
        sys.exit(1)
    try:
        socket.getaddrinfo(host, 443)
    except OSError:
        logger.error(
            "Supabase 호스트 DNS 조회 실패: %s — "
            "프로젝트가 일시중지/삭제됐거나 URL이 잘못됐습니다. "
            "Dashboard에서 Restore 후 GitHub Secrets(SUPABASE_URL)를 확인하세요.",
            host,
        )
        sys.exit(1)


def get_supabase_client() -> Client:
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_KEY")
    if not url or not key:
        logger.error("SUPABASE_URL, SUPABASE_KEY 환경 변수가 필요합니다.")
        sys.exit(1)
    assert_supabase_host_resolves(url)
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


def _is_valid_indicator_row(record: dict[str, Any]) -> bool:
    required = ("rsi_14", "close_price", "bb_upper", "bb_middle", "bb_lower", "atr_14")
    return not any(pd.isna(record.get(key)) for key in required)


def _bb_position(close: float, lower: float, upper: float) -> float:
    width = upper - lower
    if width <= 0:
        return 0.5
    return (close - lower) / width


def _score_signal(
    record: dict[str, Any],
    atr_baseline: float | None,
) -> dict[str, Any]:
    rsi = float(record["rsi_14"])
    close = float(record["close_price"])
    bb_upper = float(record["bb_upper"])
    bb_middle = float(record["bb_middle"])
    bb_lower = float(record["bb_lower"])
    atr = float(record["atr_14"])

    buy_score = 0.0
    sell_score = 0.0
    buy_reasons: list[str] = []
    sell_reasons: list[str] = []

    if rsi <= RSI_OVERSOLD:
        buy_score += 40
        buy_reasons.append(f"RSI {rsi:.1f} 과매도")
    elif rsi <= RSI_WEAK:
        buy_score += 15
        buy_reasons.append(f"RSI {rsi:.1f} 약세 구간")
    elif rsi >= RSI_OVERBOUGHT:
        sell_score += 40
        sell_reasons.append(f"RSI {rsi:.1f} 과매수")
    elif rsi >= RSI_STRONG:
        sell_score += 15
        sell_reasons.append(f"RSI {rsi:.1f} 강세 구간")

    if close <= bb_lower:
        buy_score += 35
        buy_reasons.append("볼린저 밴드 하단 이탈")
    elif close >= bb_upper:
        sell_score += 35
        sell_reasons.append("볼린저 밴드 상단 돌파")
    else:
        position = _bb_position(close, bb_lower, bb_upper)
        if position <= BB_NEAR_BAND_RATIO:
            buy_score += 20
            buy_reasons.append("밴드 하단 근접")
        elif position >= 1 - BB_NEAR_BAND_RATIO:
            sell_score += 20
            sell_reasons.append("밴드 상단 근접")

    volatility_spike = (
        atr_baseline is not None
        and atr_baseline > 0
        and atr >= atr_baseline * ATR_SPIKE_RATIO
    )

    if buy_score > sell_score and buy_score >= SIGNAL_MIN_STRENGTH:
        signal_type: SignalType = "buy"
        strength = min(buy_score, 100)
        title = "저점 매수 관심 — 과매도·하단 밴드 신호"
        description = " · ".join(buy_reasons)
    elif sell_score > buy_score and sell_score >= SIGNAL_MIN_STRENGTH:
        signal_type = "sell"
        strength = min(sell_score, 100)
        title = "고점 매도 관심 — 과매수·상단 밴드 신호"
        description = " · ".join(sell_reasons)
    elif volatility_spike and max(buy_score, sell_score) >= WATCH_MIN_STRENGTH:
        signal_type = "watch"
        strength = min(max(buy_score, sell_score) + 10, 100)
        title = "변동성 확대 — 돌파·이탈 관찰"
        description = (
            f"ATR {atr:.2f} (기준 {atr_baseline:.2f} 대비 확대) · "
            + " · ".join(buy_reasons + sell_reasons)
        )
    else:
        signal_type = "hold"
        strength = max(min(max(buy_score, sell_score), 60), 10)
        title = "중립 — 밴드 내 횡보"
        if buy_reasons or sell_reasons:
            description = " · ".join(buy_reasons + sell_reasons)
        else:
            description = (
                f"RSI {rsi:.1f}, 종가 {close:.2f} (밴드 중심 {bb_middle:.2f})"
            )

    return {
        "signal_type": signal_type,
        "strength": round(strength, 2),
        "title": title,
        "description": description,
        "rsi_14": round(rsi, 4),
        "bb_upper": round(bb_upper, 4),
        "bb_middle": round(bb_middle, 4),
        "bb_lower": round(bb_lower, 4),
        "atr_14": round(atr, 4),
        "close_price": round(close, 4),
    }


def build_trading_signal_rows(
    stock_id: str, df: pd.DataFrame
) -> list[dict[str, Any]]:
    if df.empty:
        return []

    atr_series = df["atr_14"].dropna()
    atr_baseline = float(atr_series.mean()) if not atr_series.empty else None

    rows: list[dict[str, Any]] = []
    for record in df.to_dict(orient="records"):
        if not _is_valid_indicator_row(record):
            continue

        signal = _score_signal(record, atr_baseline)
        price_date = record["price_date"]
        rows.append(
            {
                "stock_id": stock_id,
                "signal_date": price_date.isoformat()
                if isinstance(price_date, date)
                else str(price_date),
                **signal,
            }
        )

    return rows


def upsert_trading_signals(
    client: Client, stock_symbol: str, rows: list[dict[str, Any]]
) -> None:
    if not rows:
        logger.warning("No trading signal rows to upsert for %s", stock_symbol)
        return

    client.table("trading_signals").upsert(
        rows,
        on_conflict="stock_id,signal_date",
    ).execute()
    latest = rows[-1]
    logger.info(
        "Trading signals upserted for %s: %d row(s), latest %s → %s (%.0f%%)",
        stock_symbol,
        len(rows),
        latest["signal_date"],
        latest["signal_type"],
        latest["strength"],
    )


def process_stock(client: Client, stock: dict[str, str]) -> None:
    symbol = stock["symbol"]
    yf_ticker = stock["yf_ticker"]

    stock_id = upsert_stock(client, stock)
    df = fetch_price_history(yf_ticker)
    price_rows = build_daily_price_rows(stock_id, df)
    upsert_daily_prices(client, symbol, price_rows)
    signal_rows = build_trading_signal_rows(stock_id, df)
    upsert_trading_signals(client, symbol, signal_rows)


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
