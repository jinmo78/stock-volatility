# Stock Volatility Analyzer

Next.js (App Router, TypeScript) + Supabase + Vercel 무료 티어 기반 주식 변동성 분석 웹사이트.

## Supabase 스키마 적용

1. [Supabase Dashboard](https://supabase.com/dashboard) → 프로젝트 선택
2. **SQL Editor** → **New query**
3. [`supabase/schema.sql`](./supabase/schema.sql) 전체를 붙여넣고 **Run**

### 테이블 요약

| 테이블 | 설명 |
|--------|------|
| `stocks` | 종목 마스터 (symbol, name, market, sector 등) |
| `daily_prices` | 일별 OHLCV + RSI(14), 볼린저 밴드, ATR(14) |
| `trading_signals` | 일별 추천 시그널 (buy / sell / hold / watch) |

### 설계 메모

- `daily_prices`: 종목·날짜당 1행 (`UNIQUE(stock_id, price_date)`)
- `trading_signals`: 종목·날짜당 1개 시그널 (`UNIQUE(stock_id, signal_date)`)
- RLS: `anon` / `authenticated` 역할에 **읽기(SELECT)만** 허용 — 데이터 적재는 `service_role` 키로 서버/배치에서 수행
- 지표 컬럼은 초기 수집 구간(최소 14거래일 미만)에서는 `NULL` 허용

## 데이터 수집 (Python + GitHub Actions)

### 로컬 실행

```powershell
cd C:\jinmo\project\stock-volatility
pip install -r requirements.txt

# 환경 변수는 터미널에서 직접 설정 (service_role 키 사용)
$env:SUPABASE_URL = "https://xxxx.supabase.co"
$env:SUPABASE_KEY = "your-service-role-key"
python fetch_data.py
```

### GitHub Actions 시크릿

저장소 **Settings → Secrets and variables → Actions** 에 등록:

| Secret | 값 |
|--------|-----|
| `SUPABASE_URL` | Supabase 프로젝트 URL |
| `SUPABASE_KEY` | **service_role** 키 (anon 키 아님 — RLS 쓰기 우회) |

### 스케줄

- `.github/workflows/cron.yml`
- **평일 18:00 KST** (= UTC 09:00) 자동 실행
- 수동 실행: Actions 탭 → **Daily Stock Data Fetch** → **Run workflow**

### 종목 변경

`fetch_data.py` 상단 `WATCHLIST` 배열을 수정합니다. 한국 종목은 yfinance 티커에 `.KS`(KOSPI) 또는 `.KQ`(KOSDAQ) 접미사가 필요합니다.

## 다음 단계

- [ ] Next.js 프로젝트 초기화
- [ ] Supabase 클라이언트 연동
- [ ] Vercel 배포
