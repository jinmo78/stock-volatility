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

## Next.js 대시보드

### 로컬 실행

```powershell
cd C:\jinmo\project\stock-volatility
npm install
```

`.env.local` 파일을 **직접** 생성하고 Publishable key를 넣습니다 (`.env.example` 참고):

```
NEXT_PUBLIC_SUPABASE_URL=https://hybhnqsqdiytqxyfdyra.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-key
```

```powershell
npm run dev
```

http://localhost:3000 에서 대시보드 확인

### 화면 구성

- **상단**: `trading_signals` 기반 고점 매도 / 저점 매수 추천 카드
- **하단**: 연도·종목 필터 + `daily_prices` 일별 지표 테이블 (RSI, 볼린저 밴드, ATR)
- **상세**: `/stock/[code]` — 60일 캔들·볼린저 밴드·RSI 차트

---

## 🚀 배포 진행 순서

### 1단계 — Supabase

1. [Supabase](https://supabase.com/dashboard) 가입 → 프로젝트 생성 (`stock-volatility`)
2. **SQL Editor** → [`supabase/schema.sql`](./supabase/schema.sql) 실행
3. **Settings → API** 에서 아래 값 확인:
   - **Project URL** → `https://xxxx.supabase.co`
   - **Publishable key** → Next.js·Vercel용 (읽기)
   - **Secret key** → Python·GitHub Actions용 (쓰기)

### 2단계 — GitHub

1. 저장소 생성: https://github.com/jinmo78/stock-volatility
2. 코드 push (`fetch_data.py`, Next.js, `.github/workflows/cron.yml` 등)
3. **Settings → Secrets and variables → Actions** 등록:

| Secret | 값 | 용도 |
|--------|-----|------|
| `SUPABASE_URL` | Project URL | 크론 배치 |
| `SUPABASE_KEY` | **Secret key** | 크론 배치 (DB upsert) |

4. **Actions** → **Daily Stock Data Fetch** → **Run workflow** 로 첫 수집 테스트

### 3단계 — Vercel

1. [Vercel](https://vercel.com) 로그인 → **Add New Project**
2. GitHub `jinmo78/stock-volatility` 저장소 **Import**
3. **Environment Variables** 등록:

| 변수 | 값 | 용도 |
|------|-----|------|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | 대시보드·차트 읽기 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Publishable key** | 대시보드·차트 읽기 |

4. **Deploy** 클릭 → 배포 완료

배포 URL 예: `https://stock-volatility.vercel.app`

### 배포 후 확인 체크리스트

- [ ] GitHub Actions 워크플로 **success** (데이터 수집)
- [ ] Supabase **Table Editor**에 `stocks`, `daily_prices`, `trading_signals` 데이터 존재
- [ ] Vercel 사이트에서 대시보드·종목 상세 차트 정상 표시
- [ ] 평일 18:00 KST 크론 자동 실행 (또는 Actions에서 수동 실행)

### 키 구분 요약

```
Publishable key  →  Vercel / .env.local  (NEXT_PUBLIC_*)
Secret key       →  GitHub Secrets       (SUPABASE_KEY)
```

> 비밀 키는 코드·커밋·채팅에 올리지 마세요. `.env.local`은 Git에 포함되지 않습니다.