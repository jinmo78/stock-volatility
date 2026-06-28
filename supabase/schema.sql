-- =============================================================================
-- 주식 변동성 분석 — Supabase 초기 스키마
-- Supabase Dashboard → SQL Editor → New query 에 붙여넣고 Run
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 공통: updated_at 자동 갱신
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 1. stocks — 종목 정보
-- ---------------------------------------------------------------------------
CREATE TABLE public.stocks (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol        TEXT        NOT NULL,
  name          TEXT        NOT NULL,
  market        TEXT,                       -- 예: KOSPI, KOSDAQ, NYSE, NASDAQ
  sector        TEXT,
  currency      TEXT        NOT NULL DEFAULT 'KRW',
  is_active     BOOLEAN     NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT stocks_symbol_unique UNIQUE (symbol),
  CONSTRAINT stocks_symbol_not_empty CHECK (char_length(trim(symbol)) > 0),
  CONSTRAINT stocks_name_not_empty CHECK (char_length(trim(name)) > 0)
);

COMMENT ON TABLE  public.stocks IS '분석 대상 종목 마스터';
COMMENT ON COLUMN public.stocks.symbol IS '티커/종목코드 (예: 005930, AAPL)';
COMMENT ON COLUMN public.stocks.market IS '상장 시장';
COMMENT ON COLUMN public.stocks.is_active IS 'false면 신규 데이터 수집·시그널 생성 대상에서 제외';

CREATE INDEX idx_stocks_market ON public.stocks (market);
CREATE INDEX idx_stocks_is_active ON public.stocks (is_active) WHERE is_active = true;

CREATE TRIGGER trg_stocks_updated_at
  BEFORE UPDATE ON public.stocks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. daily_prices — 일별 주가 및 기술적 지표
-- ---------------------------------------------------------------------------
CREATE TABLE public.daily_prices (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_id      UUID        NOT NULL REFERENCES public.stocks (id) ON DELETE CASCADE,
  price_date    DATE        NOT NULL,

  -- OHLCV
  open_price    NUMERIC(18, 4),
  high_price    NUMERIC(18, 4),
  low_price     NUMERIC(18, 4),
  close_price   NUMERIC(18, 4) NOT NULL,
  volume        BIGINT,

  -- 기술적 지표 (14일 기준)
  rsi_14        NUMERIC(8, 4),              -- 0 ~ 100
  bb_upper      NUMERIC(18, 4),             -- 볼린저 밴드 상단 (SMA20 + 2σ)
  bb_middle     NUMERIC(18, 4),             -- 볼린저 밴드 중심선 (SMA20)
  bb_lower      NUMERIC(18, 4),             -- 볼린저 밴드 하단 (SMA20 - 2σ)
  atr_14        NUMERIC(18, 4),             -- Average True Range (14)

  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT daily_prices_stock_date_unique UNIQUE (stock_id, price_date),
  CONSTRAINT daily_prices_close_positive CHECK (close_price > 0),
  CONSTRAINT daily_prices_rsi_range CHECK (
    rsi_14 IS NULL OR (rsi_14 >= 0 AND rsi_14 <= 100)
  ),
  CONSTRAINT daily_prices_bb_order CHECK (
    bb_upper IS NULL
    OR bb_middle IS NULL
    OR bb_lower IS NULL
    OR (bb_upper >= bb_middle AND bb_middle >= bb_lower)
  ),
  CONSTRAINT daily_prices_atr_non_negative CHECK (
    atr_14 IS NULL OR atr_14 >= 0
  )
);

COMMENT ON TABLE  public.daily_prices IS '종목별 일별 시세 및 변동성·모멘텀 지표';
COMMENT ON COLUMN public.daily_prices.rsi_14 IS 'Relative Strength Index, 14일';
COMMENT ON COLUMN public.daily_prices.bb_upper IS '볼린저 밴드 상한선';
COMMENT ON COLUMN public.daily_prices.bb_middle IS '볼린저 밴드 중심선 (이동평균)';
COMMENT ON COLUMN public.daily_prices.bb_lower IS '볼린저 밴드 하한선';
COMMENT ON COLUMN public.daily_prices.atr_14 IS 'Average True Range, 14일';

CREATE INDEX idx_daily_prices_stock_id ON public.daily_prices (stock_id);
CREATE INDEX idx_daily_prices_price_date ON public.daily_prices (price_date DESC);
CREATE INDEX idx_daily_prices_stock_date ON public.daily_prices (stock_id, price_date DESC);

-- ---------------------------------------------------------------------------
-- 3. trading_signals — 추천 시그널
-- ---------------------------------------------------------------------------
CREATE TYPE public.signal_type AS ENUM (
  'buy',
  'sell',
  'hold',
  'watch'
);

CREATE TABLE public.trading_signals (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_id      UUID        NOT NULL REFERENCES public.stocks (id) ON DELETE CASCADE,
  signal_date   DATE        NOT NULL,
  signal_type   public.signal_type NOT NULL,

  strength      NUMERIC(5, 2),              -- 0 ~ 100, 신뢰도·강도
  title         TEXT        NOT NULL,
  description   TEXT,

  -- 시그널 생성 시점의 지표 스냅샷 (선택)
  rsi_14        NUMERIC(8, 4),
  bb_upper      NUMERIC(18, 4),
  bb_middle     NUMERIC(18, 4),
  bb_lower      NUMERIC(18, 4),
  atr_14        NUMERIC(18, 4),
  close_price   NUMERIC(18, 4),

  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT trading_signals_stock_date_unique UNIQUE (stock_id, signal_date),
  CONSTRAINT trading_signals_strength_range CHECK (
    strength IS NULL OR (strength >= 0 AND strength <= 100)
  ),
  CONSTRAINT trading_signals_title_not_empty CHECK (char_length(trim(title)) > 0)
);

COMMENT ON TABLE  public.trading_signals IS '변동성·지표 기반 일별 추천 시그널';
COMMENT ON COLUMN public.trading_signals.strength IS '시그널 강도/신뢰도 (0~100)';
COMMENT ON COLUMN public.trading_signals.description IS '시그널 근거 요약 (예: RSI 과매도 + 하단 밴드 터치)';

CREATE INDEX idx_trading_signals_stock_id ON public.trading_signals (stock_id);
CREATE INDEX idx_trading_signals_signal_date ON public.trading_signals (signal_date DESC);
CREATE INDEX idx_trading_signals_type ON public.trading_signals (signal_type);
CREATE INDEX idx_trading_signals_stock_date ON public.trading_signals (stock_id, signal_date DESC);

CREATE TRIGGER trg_trading_signals_updated_at
  BEFORE UPDATE ON public.trading_signals
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Row Level Security (RLS) — 공개 읽기 전용 대시보드용
--    서비스 롤(service_role)은 RLS를 우회하므로 배치·관리 작업에 사용
-- ---------------------------------------------------------------------------
ALTER TABLE public.stocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trading_signals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "stocks_public_read"
  ON public.stocks
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "daily_prices_public_read"
  ON public.daily_prices
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "trading_signals_public_read"
  ON public.trading_signals
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- ---------------------------------------------------------------------------
-- 5. (선택) 샘플 데이터 — 동작 확인용, 필요 없으면 이 블록은 실행하지 마세요
-- ---------------------------------------------------------------------------
/*
INSERT INTO public.stocks (symbol, name, market, sector, currency)
VALUES
  ('005930', '삼성전자', 'KOSPI', '반도체', 'KRW'),
  ('AAPL', 'Apple Inc.', 'NASDAQ', 'Technology', 'USD');

INSERT INTO public.daily_prices (
  stock_id, price_date, open_price, high_price, low_price, close_price, volume,
  rsi_14, bb_upper, bb_middle, bb_lower, atr_14
)
SELECT
  s.id,
  CURRENT_DATE - 1,
  72000, 73500, 71500, 72800, 12500000,
  42.5, 74500, 71000, 67500, 1850
FROM public.stocks s
WHERE s.symbol = '005930';

INSERT INTO public.trading_signals (
  stock_id, signal_date, signal_type, strength, title, description,
  rsi_14, bb_upper, bb_middle, bb_lower, atr_14, close_price
)
SELECT
  s.id,
  CURRENT_DATE - 1,
  'watch',
  65.0,
  'RSI 중립 구간 — 변동성 확대 관찰',
  'RSI 42.5, 볼린저 밴드 중심선 근처. ATR 상승 시 돌파 여부 확인.',
  42.5, 74500, 71000, 67500, 1850, 72800
FROM public.stocks s
WHERE s.symbol = '005930';
*/
