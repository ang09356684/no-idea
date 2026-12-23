"use client";

import { useSearchParams } from "next/navigation";
import { useState, useEffect, useEffectEvent, Suspense } from "react";
import ItineraryCard from "@/components/ItineraryCard";
import { useFavorites } from "@/lib/favorites";
import { usePocketList } from "@/lib/usePocketList";
import { districtDisplay } from "@/lib/districts";
import { TYPE_LABELS } from "@/lib/placeTypes";
import type { Itinerary, PlaceType } from "@/types";
import Link from "next/link";

// 篩選標籤顯示：不限 / 城市(city-wide) / 行政區（複合鍵去縣市前綴）
function districtLabel(district: string): string {
  if (district === "不限") return "不限";
  if (district.endsWith("-all")) return district.replace("-all", "");
  return districtDisplay(district);
}

// 口袋名單最多等這麼久，逾時就先用共用資料產生，不讓 Firestore 連不上時卡住整頁
const POCKET_WAIT_MS = 2500;

type Result = { key: string; itineraries: Itinerary[]; failed: boolean };

function ResultContent() {
  const searchParams = useSearchParams();
  const { isFavorite, toggle } = useFavorites();
  // 把使用者自己的口袋名單（Firestore）帶進產生請求，與共用 catalog 合併
  const { places: pocketList, loading: pocketLoading } = usePocketList();
  const [waitedOut, setWaitedOut] = useState(false);

  const district = searchParams.get("district") ?? "不限";
  const typeParam = searchParams.get("type") ?? "all";
  const types = typeParam.split(",").filter(Boolean);
  const setting = searchParams.get("setting") ?? "both";

  // 換條件時從頭來過；「再給我一組」與「重試」則改變 exclude / attempt
  const queryKey = JSON.stringify([district, typeParam, setting]);
  const [shuffled, setShuffled] = useState<{ queryKey: string; exclude: string[]; attempt: number }>(
    { queryKey, exclude: [], attempt: 0 }
  );
  const { exclude, attempt } =
    shuffled.queryKey === queryKey ? shuffled : { exclude: [], attempt: 0 };

  // 結果帶著它所屬請求的 key；key 對不上就是還在載入，不需要另外的 loading 狀態
  const requestKey = JSON.stringify([queryKey, exclude, attempt]);
  const [result, setResult] = useState<Result | null>(null);
  const loading = result?.key !== requestKey;
  const itineraries = loading ? [] : result.itineraries;

  useEffect(() => {
    const timer = setTimeout(() => setWaitedOut(true), POCKET_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  // 讀取當下最新的條件與口袋名單，但不因口袋名單變動而重送
  const generate = useEffectEvent(async (signal: AbortSignal): Promise<Itinerary[]> => {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ district, type: types, setting, exclude, pocketList }),
      signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()).itineraries;
  });

  // 等口袋名單就緒才送出，且每組條件只送一次；條件改變時取消前一個請求，
  // 避免較慢的舊回應蓋掉新的。
  const ready = !pocketLoading || waitedOut;
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const finish = (itineraries: Itinerary[], failed: boolean) => {
      if (!controller.signal.aborted) setResult({ key: requestKey, itineraries, failed });
    };
    generate(controller.signal).then(
      (itineraries) => finish(itineraries, false),
      () => finish([], true)
    );
    return () => controller.abort();
  }, [ready, requestKey]);

  const handleShuffle = () => {
    const currentIds = itineraries.flatMap((it) => it.places.map((p) => p.id));
    setShuffled({ queryKey, exclude: [...exclude, ...currentIds], attempt });
  };

  const handleRetry = () => setShuffled({ queryKey, exclude, attempt: attempt + 1 });

  return (
    <main className="flex flex-1 flex-col items-center px-4 py-8">
      <div className="w-full max-w-lg">
        <Link
          href="/"
          className="mb-4 inline-block text-sm text-gray-400 hover:text-gray-600"
        >
          &larr; 重新選擇
        </Link>

        <div className="mb-6 flex flex-wrap gap-2 text-sm text-gray-500 dark:text-gray-400">
          <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-3 py-1">
            {districtLabel(district)}
          </span>
          {types.map((t) => (
            <span key={t} className="rounded-full bg-gray-100 dark:bg-gray-800 px-3 py-1">
              {t === "all" ? "不限" : TYPE_LABELS[t as PlaceType] ?? t}
            </span>
          ))}
          <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-3 py-1">
            {setting === "indoor"
              ? "室內"
              : setting === "outdoor"
                ? "室外"
                : "都可以"}
          </span>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-48 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800"
              />
            ))}
          </div>
        ) : result.failed ? (
          <div className="py-16 text-center text-gray-400">
            <p className="text-lg">載入失敗</p>
            <p className="mt-2 text-sm">請確認網路連線後再試一次</p>
            <button
              onClick={handleRetry}
              className="mt-4 inline-block rounded-full bg-gray-900 px-6 py-2 text-white"
            >
              重試
            </button>
          </div>
        ) : itineraries.length === 0 ? (
          <div className="py-16 text-center text-gray-400">
            <p className="text-lg">找不到符合條件的行程</p>
            <p className="mt-2 text-sm">
              試試放寬地點或類型
            </p>
            <Link
              href="/"
              className="mt-4 inline-block rounded-full bg-gray-900 px-6 py-2 text-white"
            >
              返回首頁
            </Link>
          </div>
        ) : (
          <div className="space-y-6 pb-24">
            {itineraries.map((it, i) => (
              <ItineraryCard
                key={it.id}
                itinerary={it}
                index={i}
                isFavorite={isFavorite}
                onToggleFavorite={toggle}
              />
            ))}
          </div>
        )}
      </div>

      {!loading && itineraries.length > 0 && (
        <button
          onClick={handleShuffle}
          className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full px-8 py-3 text-lg font-semibold shadow-lg transition-opacity hover:opacity-90"
          style={{
            backgroundColor: "var(--theme-accent)",
            color: "var(--theme-on-accent)",
          }}
        >
          🎲 再給我一組
        </button>
      )}
    </main>
  );
}

export default function ResultPage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center">
          <div className="h-48 w-full max-w-lg animate-pulse rounded-2xl bg-gray-100" />
        </main>
      }
    >
      <ResultContent />
    </Suspense>
  );
}
