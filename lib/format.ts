export function formatPrice(value: number | null | undefined, currency = "KRW") {
  if (value == null) return "—";
  const locale = currency === "KRW" ? "ko-KR" : "en-US";
  const fractionDigits = currency === "KRW" ? 0 : 2;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}

export function formatNumber(value: number | null | undefined, digits = 2) {
  if (value == null) return "—";
  return value.toFixed(digits);
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

export function rsiStatus(rsi: number | null | undefined) {
  if (rsi == null) return { label: "N/A", tone: "neutral" as const };
  if (rsi >= 70) return { label: "과매수", tone: "sell" as const };
  if (rsi <= 30) return { label: "과매도", tone: "buy" as const };
  return { label: "중립", tone: "neutral" as const };
}

export function bbPosition(
  close: number | null | undefined,
  upper: number | null | undefined,
  lower: number | null | undefined,
) {
  if (close == null || upper == null || lower == null) {
    return { label: "N/A", tone: "neutral" as const };
  }
  if (close >= upper) return { label: "상단 돌파", tone: "sell" as const };
  if (close <= lower) return { label: "하단 이탈", tone: "buy" as const };
  return { label: "밴드 내", tone: "neutral" as const };
}
