import { NextResponse } from "next/server";
import { readActivePlaces } from "@/lib/data";
import { parseCheckFavoritesRequest } from "@/lib/validate";

export async function POST(request: Request) {
  const ids = parseCheckFavoritesRequest(await request.json().catch(() => null));
  if (!ids) return NextResponse.json({ error: "invalid-request" }, { status: 400 });

  const activeIds = new Set(readActivePlaces().map((p) => p.id));
  const results = Object.fromEntries(ids.map((id) => [id, activeIds.has(id)]));
  return NextResponse.json({ results });
}
