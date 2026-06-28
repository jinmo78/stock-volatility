import Link from "next/link";

export default function StockNotFound() {
  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-semibold text-zinc-50">종목을 찾을 수 없습니다</h1>
      <p className="text-sm text-zinc-500">
        요청한 종목 코드가 등록되어 있지 않거나 데이터가 없습니다.
      </p>
      <Link
        href="/"
        className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 transition hover:border-zinc-500"
      >
        대시보드로 돌아가기
      </Link>
    </div>
  );
}
